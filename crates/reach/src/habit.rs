//! Which language did the player speak? A newcomer slips into Hindi or English by habit. The ear that listens for Kannada
//! writes Hindi in Kannada letters and says nothing, so this listen has no language set.

use crate::call::{form, Get};
use crate::{lang_of, name, Error, Reach};
use sarvam::{Cost, Limit, Reply, Transport, EARS};
use serde::{Deserialize, Serialize};
use strict_ear::Lang;

/// Below this Saaras is guessing, and a guess is not told to the player.
const SURE: f64 = 0.9;
/// "Hello?" and "okay, okay" are said in every language.
const FEWEST_WORDS: usize = 3;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Spoken {
    pub text: String,
    /// `None` when it is a language that this crate does not know.
    pub lang: Option<Lang>,
    /// 0 to 1: how sure Saaras is of the language.
    pub sure: f64,
}

impl Spoken {
    /// The language that the player went to, when it is not the language of the street and we are sure.
    pub fn switched(&self, street: Lang) -> Option<Lang> {
        let long = self.text.split_whitespace().count() >= FEWEST_WORDS;
        self.lang.filter(|l| *l != street && long && self.sure >= SURE)
    }
}

/// A line for the prompt of a character, so that they notice it. The character words it, kindly.
pub fn notice(to: Lang, street: Lang) -> String {
    let (to, street) = (name(to), name(street));
    format!(
        "The other person just spoke {to}, not {street}. You understood. Answer in {street}. Notice it in a warm, teasing way, \
         and ask them to say it in {street}."
    )
}

impl<T: Transport + Get> Reach<T> {
    /// `wav` is a whole WAV file of `seconds`, 30 at most.
    pub async fn which_language(&self, wav: &[u8], seconds: f32, limit: Limit) -> Result<Reply<Spoken>, Error> {
        #[derive(Deserialize)]
        struct Raw {
            transcript: String,
            language_code: Option<String>,
            #[serde(default)]
            language_probability: Option<f64>,
        }
        let start = self.now();
        let fields = [("model", EARS), ("mode", "transcribe"), ("language_code", "unknown")];
        let (kind, body) = form(&fields, ("clip.wav", "audio/wav", wav));
        let price = (sarvam::Product::Saaras, Cost::listen(seconds));
        let raw: Raw = self.post("/speech-to-text", &kind, &body, start + limit.ms as u64, price).await?;
        let value =
            Spoken { text: raw.transcript.trim().into(), lang: raw.language_code.and_then(|c| lang_of(&c)), sure: raw.language_probability.unwrap_or(0.0) };
        Ok(Reply { value, cost: self.paid(price.0, price.1), ms: (self.now() - start) as u32 })
    }
}
