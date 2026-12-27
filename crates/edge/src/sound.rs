//! Links to spoken lines. A link holds the words and the voice, and a signature: nobody can spend our money on a text
//! of their own, and no table of lines is needed.

use crate::private::Private;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use engine::{Moment, Voice};
use sarvam::Acting;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

pub const PATH: &str = "/api/audio/";
const SIGNATURE: usize = 16;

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
}

impl Sound {
    pub fn new(text: &str, lang: &str, voice: &Voice, slow: bool) -> Sound {
        let pace = if slow { voice.pace * 0.7 } else { voice.pace };
        let pace = (pace.clamp(0.5, 2.0) * 100.0).round() as u16;
        Sound { text: text.into(), lang: lang.into(), model: voice.model.clone(), speaker: voice.speaker.clone(), pace, acting: None, clear: true }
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
}

#[derive(Clone)]
pub struct Signer {
    secret: [u8; 32],
    private: Private,
}

impl Signer {
    /// `secret` is any secret of the deployment. Only a hash of it is used.
    pub fn new(secret: &str) -> Signer {
        Signer {
            secret: Sha256::new().chain_update(b"survive-india audio links").chain_update(secret).finalize().into(),
            private: Private::new(secret, b"survive-india listening clip"),
        }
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
