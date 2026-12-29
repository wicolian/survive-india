//! Links to spoken lines. A link holds the words and the voice, and a signature: nobody can spend our money on a text
//! of their own, and no table of lines is needed.

use crate::private::Private;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use engine::{Moment, Voice};
use sarvam::{Acting, Codec, Cost, Error, Limit, Sarvam, Speak, Transport};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const PATH: &str = "/api/audio/";
const SIGNATURE: usize = 16;

/// How many times a sound may be asked for, and the milliseconds for all of them.
pub const TRIES: u32 = 3;
pub const MAKING_MS: u32 = 8_000;
/// Sarvam's latest TTS model gets one try, and this long for the whole sound. Then the usual voice says the line.
/// Measured live on 29 Dec 2026: five good answers took 372 to 767 ms, and two of seven came too late to be worth the wait.
pub const LATEST_MS: u32 = 1_000;

/// What a person does before they speak. Only the latest model understands it: the usual voice would read the mark aloud.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Feeling {
    Plain,
    Laugh,
    Sigh,
}

impl Feeling {
    fn marked(self, text: &str) -> String {
        match self {
            Feeling::Plain => text.into(),
            Feeling::Laugh => format!("[laugh] {text}"),
            Feeling::Sigh => format!("[sigh] {text}"),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Sound {
    #[serde(rename = "t")]
    pub text: String,
    #[serde(rename = "l")]
    pub lang: String,
    #[serde(rename = "m")]
    pub model: String,
    #[serde(rename = "s")]
    pub speaker: String,
    /// In hundredths, so that the same line always has the same link.
    #[serde(rename = "p")]
    pub pace: u16,
    /// Pitch, loudness and temperature, in hundredths too. Not in the link of a plain voice.
    #[serde(rename = "f", default, skip_serializing_if = "Option::is_none")]
    pub acting: Option<[i16; 3]>,
    /// Made with the clear codec. It is in the link, so a line that was kept before the clear voice came is never taken for
    /// a clear one, here or in a browser. A link from before does not have it, and still gives its old sound.
    #[serde(rename = "c", default, skip_serializing_if = "std::ops::Not::not")]
    pub clear: bool,
    /// Sarvam's latest TTS model may say this line, and with this feeling. It is in the link, so a kept sound of the usual voice is
    /// never mixed up with one of the latest.
    #[serde(rename = "n", default, skip_serializing_if = "Option::is_none")]
    pub latest: Option<Feeling>,
}

impl Sound {
    pub fn new(text: &str, lang: &str, voice: &Voice, slow: bool) -> Sound {
        let pace = if slow { voice.pace * 0.7 } else { voice.pace };
        let pace = (pace.clamp(0.5, 2.0) * 100.0).round() as u16;
        Sound { text: text.into(), lang: lang.into(), model: voice.model.clone(), speaker: voice.speaker.clone(), pace, acting: None, clear: true, latest: None }
    }

    /// The line as this person acts it in that moment.
    pub fn acted(text: &str, lang: &str, voice: &Voice, moment: Moment, slow: bool) -> Sound {
        let Some(a) = voice.acting.get(&moment) else {
            return Sound::new(text, lang, voice, slow);
        };
        let speaker = a.speaker.clone().unwrap_or_else(|| voice.speaker.clone());
        let whole = |x: f32| (x * 100.0).round() as i16;
        let acting = Some([whole(a.pitch), whole(a.loudness), whole(a.temperature)]);
        Sound { acting, ..Sound::new(text, lang, &Voice { speaker, pace: a.pace, ..voice.clone() }, slow) }
    }

    pub fn acting(&self) -> Option<Acting> {
        self.acting.map(|a| a.map(|x| f32::from(x) / 100.0)).map(|[pitch, loudness, temperature]| Acting { pitch, loudness, temperature })
    }

    /// The price of one try. A line for the latest model counts with its mark, whoever says it in the end: never too little.
    pub fn cost(&self) -> Cost {
        let marked = self.latest.map(|feeling| feeling.marked(&self.text));
        Cost::speak(marked.as_deref().unwrap_or(&self.text), &self.model)
    }

    /// The most calls that this sound can take.
    pub fn most_calls(&self) -> u32 {
        TRIES + self.latest.is_some() as u32
    }
}

/// A sound that was made now, or the reason why there is none.
pub struct Made {
    pub bytes: Result<Vec<u8>, Error>,
    /// How many calls may be on the bill.
    pub calls: u64,
    /// The latest model said it.
    pub latest: bool,
    /// Why the latest model did not say it, when it was asked.
    pub missed: Option<Error>,
}

/// Makes the sound. `latest` is the id of Sarvam's latest TTS model; without it the usual voice says every line.
pub async fn make<T: Transport>(sarvam: &Sarvam<T>, sound: &Sound, latest: Option<&str>) -> Made {
    let speak = |text, model, limit| {
        let codec = if sound.clear { Codec::ClearMp3 } else { Codec::Mp3 };
        let ask = Speak { text, lang: &sound.lang, model, speaker: &sound.speaker, pace: sound.pace as f32 / 100.0, codec };
        sarvam.act(ask, sound.acting(), limit)
    };
    let start = sarvam.net.now_ms();
    let (mut calls, mut missed) = (0, None);
    let marked = sound.latest.map(|feeling| feeling.marked(&sound.text));
    if let Some((model, marked)) = latest.zip(marked.as_ref()) {
        let made = speak(marked, model, Limit::new(LATEST_MS, 1)).await;
        calls = sarvam.charged(&made);
        match made {
            Ok(r) if is_mp3(&r.value) => return Made { bytes: Ok(r.value), calls, latest: true, missed },
            Ok(_) => missed = Some(Error::Shape("a voice with no MP3".into())),
            Err(e) => missed = Some(e),
        }
    }
    let left = MAKING_MS.saturating_sub(sarvam.net.now_ms().saturating_sub(start) as u32);
    let made = speak(&sound.text, &sound.model, Limit::new(left, TRIES)).await;
    calls += sarvam.charged(&made);
    Made { bytes: made.map(|r| r.value), calls, latest: false, missed }
}

fn is_mp3(bytes: &[u8]) -> bool {
    bytes.starts_with(b"ID3") || matches!(bytes, [0xff, second, ..] if second & 0xe0 == 0xe0)
}

#[derive(Clone)]
pub struct Signer {
    secret: [u8; 32],
    private: Private,
    /// The speakers that the latest model has. Empty: it is off, and every link is as it always was.
    latest: Vec<String>,
}

impl Signer {
    /// `secret` is any secret of the deployment. Only a hash of it is used.
    pub fn new(secret: &str) -> Signer {
        Signer {
            secret: Sha256::new().chain_update(b"survive-india audio links").chain_update(secret).finalize().into(),
            private: Private::new(secret, b"survive-india listening clip"),
            latest: vec![],
        }
    }

    /// Turns the latest model on for these speakers, with commas between them.
    pub fn with_latest(self, speakers: &str) -> Signer {
        Signer { latest: speakers.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect(), ..self }
    }

    /// The line for the latest model, when it is on and has this speaker. Never for a line that the player has to repeat.
    pub fn latest(&self, sound: Sound, feeling: Feeling) -> Sound {
        let latest = self.latest.contains(&sound.speaker).then_some(feeling);
        Sound { latest, ..sound }
    }

    fn sign(&self, body: &[u8]) -> [u8; SIGNATURE] {
        // Two passes, as in HMAC, so that nobody can add to a signed text.
        let inner = Sha256::new().chain_update([0x36]).chain_update(self.secret).chain_update(body).finalize();
        let outer = Sha256::new().chain_update([0x5c]).chain_update(self.secret).chain_update(inner).finalize();
        outer[..SIGNATURE].try_into().expect("a hash is longer than a signature")
    }

    pub fn url(&self, sound: &Sound) -> String {
        let body = serde_json::to_vec(sound).expect("plain fields");
        let mut all = self.sign(&body).to_vec();
        all.extend_from_slice(&body);
        format!("{PATH}{}", URL_SAFE_NO_PAD.encode(all))
    }

    /// A link for an instruction that can only be heard. The same link serves both playback speeds.
    pub(crate) fn listening(&self, sound: &Sound) -> Option<String> {
        Some(format!("{PATH}listen.{}", self.private.close(sound)?))
    }

    /// The sound behind the last part of a link. `None` when we did not make the link.
    pub fn open(&self, key: &str) -> Option<Sound> {
        if let Some(token) = key.strip_prefix("listen.") {
            return self.private.open(token);
        }
        let all = URL_SAFE_NO_PAD.decode(key).ok()?;
        let (signature, body) = all.split_at_checked(SIGNATURE)?;
        let wrong = signature.iter().zip(self.sign(body)).fold(0, |d, (a, b)| d | (a ^ b));
        (wrong == 0).then(|| serde_json::from_slice(body).ok())?
    }
}
