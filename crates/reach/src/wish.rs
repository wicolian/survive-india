//! "How do I say this?" The player talks in their own language, with every "um". Dictate gives one clean line in the
//! language of the street.

use crate::call::{form, Get};
use crate::{code, lang_of, name, script, writes, Error, Reach};
use futures_util::future::join;
use sarvam::{Cost, Limit, Reply, Transport};
use serde::{Deserialize, Serialize};
use serde_json::json;
use strict_ear::{roman, Lang};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Phrase {
    /// What the player said, in the language that they said it in.
    pub heard: String,
    pub spoken: Option<Lang>,
    /// The line to say. The strict ear can check it.
    pub text: String,
    pub roman: String,
    /// The line, translated back by another model. When it is not what the player wanted, they see it here.
    pub meaning: String,
    /// Prism finds that the line says what the player said.
    pub sure: bool,
}

impl<T: Transport + Get> Reach<T> {
    /// `wav` is a whole WAV file of `seconds`, 30 at most. `player` is the language for the meaning.
    pub async fn how_do_i_say(&self, wav: &[u8], seconds: f32, lang: Lang, player: Lang, limit: Limit) -> Result<Reply<Phrase>, Error> {
        #[derive(Deserialize)]
        struct Raw {
            text: String,
            transcript: Option<String>,
            language_code: Option<String>,
        }
        let start = self.now();
        let until = start + limit.ms as u64;
        let l = name(lang);
        let rules = format!(
            "The speaker is new in an Indian city and wants to say this to a person on the street. Write the words to say to that \
             person, as one short sentence in spoken everyday {l}, in {l} script, polite, 2 to 8 words. \"Tell the driver to \
             stop\" becomes \"please stop\". Leave out \"how do I say\". Write every number as {l} words, never as digits."
        );
        let style = json!({"rules": rules}).to_string();
        let (kind, body) =
            form(&[("language_code", "auto"), ("mode", "transcribe"), ("style", &style)], ("clip.wav", "audio/wav", wav));
        // 0.50 rupees a minute.
        let price = Cost { micros: (seconds.max(1.0).ceil() as u64 * 500_000).div_ceil(60), calls: 1, seconds: seconds.ceil() as u32, ..Cost::default() };
        let raw: Raw = self.post("/v2/dictate", &kind, &body, until, (sarvam::Product::Dictate, price)).await?;
        let mut cost = self.paid(sarvam::Product::Dictate, price);

        let text = raw.text.split_whitespace().collect::<Vec<_>>().join(" ");
        let heard = raw.transcript.unwrap_or_default();
        if heard.trim().is_empty() {
            return Err(Error::Silent);
        }
        let ours = text.chars().filter_map(script).filter(|s| *s == writes(lang)).count();
        if ours < 2 || text.chars().filter_map(script).any(|s| s != writes(lang)) || text.chars().any(char::is_numeric) {
            return Err(sarvam::Error::Shape(format!("Dictate gave no clean {} line", code(lang))).into());
        }
        let left = || Limit::new(until.saturating_sub(self.now()).max(1) as u32, 1);
        let meaning = async {
            if player == lang { Ok((text.clone(), Cost::default())) } else { self.mayura(&text, lang, player, left()).await }
        };
        let same = json!({"same": {"type": "noul", "instructions":
            "Do `said` and `line` mean the same?"}});
        // The visitor waits for both, so both start now.
        let (meaning, same) = join(meaning, self.prism(json!({"said": heard, "line": text}), same, left())).await;
        let (meaning, c) = meaning?;
        cost += c;
        let sure = match same {
            Ok((answers, c)) => {
                cost += c;
                answers["same"]["noul"].as_f64().unwrap_or(0.0) >= 0.3
            }
            Err(_) => false,
        };
        let value = Phrase { heard, spoken: raw.language_code.and_then(|c| lang_of(&c)), roman: roman(&text, lang), text, meaning, sure };
        Ok(Reply { value, cost, ms: (self.now() - start) as u32 })
    }
}
