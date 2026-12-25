//! Answers of the ear that are kept, for sample clips only: a page with a fixed sound file asks the same thing for every
//! visitor. The app says so with `fixed=yes`. The voice of a person is never sent with it, and nothing of it is kept.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

/// A week, in milliseconds. A new version of the Worker starts empty, because its ear can answer in another way.
const LIFE_MS: u64 = 7 * 24 * 60 * 60 * 1000;

/// The same clip, the same line, the same languages.
pub fn key(text: &str, lang: &str, ui: &str, audio: &[u8]) -> [u8; 32] {
    let hash = [text.as_bytes(), lang.as_bytes(), ui.as_bytes(), audio]
        .into_iter()
        .fold(Sha256::new(), |h, part| h.chain_update((part.len() as u64).to_le_bytes()).chain_update(part));
    hash.finalize().into()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Kept {
    version: String,
    at_ms: u64,
    /// The same time, as people write it.
    first: String,
    report: Value,
}

impl Kept {
    /// `None` when a listen was lost: such an answer is only good until somebody asks again.
    pub fn new(report: Value, version: &str, at_ms: u64, first: String) -> Option<Kept> {
        (report["lost"] == 0).then(|| Kept { version: version.into(), at_ms, first, report })
    }

    pub fn holds(&self, version: &str, now_ms: u64) -> bool {
        self.version == version && now_ms.saturating_sub(self.at_ms) < LIFE_MS
    }

    /// The report again. It says that it is a kept one, from when it is, and that it cost nothing.
    pub fn again(mut self, ms: u64) -> Value {
        self.report["sarvam"] = json!({ "used": [], "rupees": 0, "ms": ms, "cached": true, "first": self.first });
        self.report
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_kept_answer_is_free_and_says_so_and_a_doubtful_one_is_never_kept() {
        let report = |lost: u32| json!({ "heard": "ಹಲ್ಲಿ", "lost": lost, "sarvam": { "rupees": 0.11 } });
        assert!(Kept::new(report(1), "v1", 0, String::new()).is_none(), "a lost listen");

        let kept = Kept::new(report(0), "v1", 1_000, "2026-12-25T17:00:00.000Z".into()).unwrap();
        assert!(kept.holds("v1", 1_000 + LIFE_MS - 1));
        assert!(!kept.holds("v1", 1_000 + LIFE_MS), "too old");
        assert!(!kept.holds("v2", 1_000), "the ear of another version");

        let again = kept.again(3);
        assert_eq!(again["heard"], "ಹಲ್ಲಿ");
        assert_eq!(again["sarvam"], json!({ "used": [], "rupees": 0, "ms": 3, "cached": true, "first": "2026-12-25T17:00:00.000Z" }));

        assert_ne!(key("ab", "kn-IN", "en-IN", b"c"), key("a", "kn-IN", "en-IN", b"bc"), "the parts do not run together");
    }
}
