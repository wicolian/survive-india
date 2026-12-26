use serde::{Deserialize, Serialize};
use std::ops::AddAssign;

/// What a call costs, by the pay-as-you-go price list of 25 Dec 2026. An estimate, never a bill.
///
/// Money is counted in micros: 1 rupee is 1,000,000 micros. One second of speech-to-text is 8,167 of them, so paise
/// would be too coarse.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cost {
    pub micros: u64,
    pub calls: u32,
    /// Characters sent to a voice or to translation.
    pub chars: u32,
    /// Seconds of audio, each call rounded up.
    pub seconds: u32,
    pub tokens: u32,
}

/// 0.49 rupees a minute.
const SECOND: u64 = 490_000_u64.div_ceil(60);
/// 2 rupees for 1,000 characters: Bulbul v4 Flash, voice copy and translation.
const CHAR: u64 = 2_000;
/// 3 rupees for 1,000 characters.
const CHAR_BULBUL_V3: u64 = 3_000;
/// 10 rupees for a million tokens in, 25 for a million out: both sarvam-105b models.
const TOKEN_IN: u64 = 10;
const TOKEN_OUT: u64 = 25;

impl Cost {
    pub fn listen(seconds: f32) -> Cost {
        let seconds = seconds.max(0.0).ceil().max(1.0) as u32;
        Cost { micros: seconds as u64 * SECOND, calls: 1, seconds, ..Cost::default() }
    }

    pub fn speak(text: &str, model: &str) -> Cost {
        Cost::by_char(text, if model == "bulbul:v3" { CHAR_BULBUL_V3 } else { CHAR })
    }

    pub fn copy_voice(text: &str) -> Cost {
        Cost::by_char(text, CHAR)
    }

    pub fn translate(text: &str) -> Cost {
        Cost::by_char(text, CHAR)
    }

    /// Sarvam Prism: 4 rupees for a million tokens in, and nothing for the answer.
    pub fn asked(tokens: u64) -> Cost {
        Cost { micros: tokens * 4, calls: 1, tokens: tokens as u32, ..Cost::default() }
    }

    pub fn chat(tokens_in: u32, tokens_out: u32) -> Cost {
        let micros = tokens_in as u64 * TOKEN_IN + tokens_out as u64 * TOKEN_OUT;
        Cost { micros, calls: 1, tokens: tokens_in + tokens_out, ..Cost::default() }
    }

    fn by_char(text: &str, price: u64) -> Cost {
        let chars = text.chars().count() as u32;
        Cost { micros: chars as u64 * price, calls: 1, chars, ..Cost::default() }
    }

    pub fn rupees(&self) -> f64 {
        self.micros as f64 / 1_000_000.0
    }
}

impl AddAssign for Cost {
    fn add_assign(&mut self, o: Cost) {
        self.micros += o.micros;
        self.calls += o.calls;
        self.chars += o.chars;
        self.seconds += o.seconds;
        self.tokens += o.tokens;
    }
}

impl std::iter::Sum for Cost {
    fn sum<I: Iterator<Item = Cost>>(all: I) -> Cost {
        all.fold(Cost::default(), |mut a, b| {
            a += b;
            a
        })
    }
}

/// Sarvam's products, by the names that Sarvam gives them.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Product {
    Saaras,
    Bulbul,
    #[serde(rename = "Sarvam 105B")]
    Sarvam105B,
    #[serde(rename = "Sarvam Translate")]
    Translate,
    Mayura,
    #[serde(rename = "Sarvam Prism")]
    Prism,
    #[serde(rename = "Document AI")]
    DocumentAi,
    Dictate,
}

/// What was used, product by product, in the order of the first use.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Bill(Vec<(Product, Cost)>);

impl Bill {
    pub fn add(&mut self, product: Product, cost: Cost) {
        match self.0.iter_mut().find(|(p, _)| *p == product) {
            Some((_, all)) => *all += cost,
            None => self.0.push((product, cost)),
        }
    }

    pub fn total(&self) -> Cost {
        self.iter().map(|(_, cost)| cost).sum()
    }

    pub fn iter(&self) -> impl Iterator<Item = (Product, Cost)> + '_ {
        self.0.iter().copied()
    }
}

impl AddAssign<&Bill> for Bill {
    fn add_assign(&mut self, other: &Bill) {
        other.iter().for_each(|(product, cost)| self.add(product, cost));
    }
}
