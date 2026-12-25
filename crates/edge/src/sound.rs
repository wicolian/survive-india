//! Links to spoken lines. A link holds the words and the voice, and a signature: nobody can spend our money on a text
//! of their own, and no table of lines is needed.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use engine::Voice;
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
    /// Only ride links carry a vendor. Older links and other services stay with Bulbul.
    #[serde(rename = "v", default, skip_serializing_if = "Option::is_none")]
    pub ride: Option<Vendor>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub enum Vendor {
    Bulbul,
    ElevenLabs,
}

impl Sound {
    /// Bulbul's existing keys already name the vendor in "bulbul:v4-flash". Keep those shelves warm.
    /// ElevenLabs v4 Turbo has no speed control. Slow playback uses the same MP3 and a different signed pace.
    pub fn shelf(&self, signer: &Signer) -> [u8; 32] {
        if self.ride == Some(Vendor::ElevenLabs) {
            let mut normal = self.clone();
            normal.pace = 100;
            Sha256::new().chain_update(b"ElevenLabs/").chain_update(serde_json::to_vec(&normal).expect("plain fields")).finalize().into()
        } else {
            let old = Sound { ride: None, ..self.clone() };
            Sha256::digest(&signer.url(&old)[PATH.len()..]).into()
        }
    }

    pub fn for_ride(text: &str, lang: &str, voice: &Voice, slow: bool) -> Sound {
        let vendor = if voice.model == crate::eleven::MODEL { Vendor::ElevenLabs } else { Vendor::Bulbul };
        Sound { ride: Some(vendor), ..Self::new(text, lang, voice, slow) }
    }

    pub fn new(text: &str, lang: &str, voice: &Voice, slow: bool) -> Sound {
        let pace = if slow { voice.pace * 0.7 } else { voice.pace };
        let pace = (pace.clamp(0.5, 2.0) * 100.0).round() as u16;
        Sound { text: text.into(), lang: lang.into(), model: voice.model.clone(), speaker: voice.speaker.clone(), pace, ride: None }
    }
}

#[derive(Clone)]
pub struct Signer {
    secret: [u8; 32],
}

impl Signer {
    /// `secret` is any secret of the deployment. Only a hash of it is used.
    pub fn new(secret: &str) -> Signer {
        Signer { secret: Sha256::new().chain_update(b"survive-india audio links").chain_update(secret).finalize().into() }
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

    /// The sound behind the last part of a link. `None` when we did not make the link.
    pub fn open(&self, key: &str) -> Option<Sound> {
        let all = URL_SAFE_NO_PAD.decode(key).ok()?;
        let (signature, body) = all.split_at_checked(SIGNATURE)?;
        let wrong = signature.iter().zip(self.sign(body)).fold(0, |d, (a, b)| d | (a ^ b));
        (wrong == 0).then(|| serde_json::from_slice(body).ok())?
    }
}
