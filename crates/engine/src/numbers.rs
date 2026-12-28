//! How people say a price, and how to find a price in what they said.

use serde::Deserialize;
use std::collections::BTreeMap;
use strict_ear::Lang;

/// `content/numbers/<lang>.json`
#[derive(Clone, Debug, Deserialize)]
pub struct Numbers {
    pub lang: Lang,
    /// "How many rupees?", for a price that was not heard well.
    #[serde(default)]
    pub ask: Option<String>,
    say: BTreeMap<u32, String>,
    /// Other ways that people say a price. They are understood, and never spoken.
    #[serde(default)]
    also: BTreeMap<u32, Vec<String>>,
    /// The price in English, in the script of the language: "ಒನ್ ಫಿಫ್ಟಿ". For the first offer that a player is given to say.
    #[serde(default)]
    english: BTreeMap<u32, String>,
}

impl Numbers {
    pub fn say(&self, amount: u32) -> Option<&str> {
        self.say.get(&amount).map(String::as_str)
    }

    pub fn english(&self, amount: u32) -> Option<&str> {
        self.english.get(&amount).map(String::as_str)
    }

    /// Is this word at most one letter away from a word of a price?
    pub fn near(&self, word: &str) -> bool {
        self.say.values().chain(self.also.values().flatten()).flat_map(|s| s.split_whitespace()).any(|w| one_letter(w, word))
    }

    /// Every amount in a text, in order, with the byte where it starts and ends. It reads digits in any Indian script
    /// ("180", "೧೮೦", "1,500"), the words of the numbers file, and a price in English ("one eighty", "ಒನ್ ಎಯ್ಟಿ").
    pub fn find(&self, text: &str) -> Vec<Amount> {
        let mut out = digits(text);
        let also = self.also.iter().flat_map(|(value, words)| words.iter().map(move |w| (value, w)));
        let mut words: Vec<(&u32, &String)> = self.say.iter().chain(also).collect();
        // Longest first, so "one hundred eighty" is not read as "eighty".
        words.sort_by_key(|(_, w)| std::cmp::Reverse(w.len()));
        for (value, word) in words {
            for (start, _) in text.match_indices(word.as_str()) {
                let end = start + word.len();
                let starts_a_word = !text[..start].chars().next_back().is_some_and(in_a_word);
                // A long number word may carry an ending ("for 180"). A short one may be the start of something else:
                // Hindi "sau" (100) and "sauda" (deal).
                let ends_a_word = !text[end..].chars().next().is_some_and(in_a_word);
                let whole = starts_a_word && (ends_a_word || word.chars().count() >= 5);
                if whole && !out.iter().any(|a| a.start < end && start < a.end) {
                    out.push(Amount { value: *value, start, end });
                }
            }
        }
        for n in strict_ear::english_numbers(text, self.lang) {
            if !out.iter().any(|a| a.start < n.end && n.start < a.end) {
                out.push(Amount { value: n.value, start: n.start, end: n.end });
            }
        }
        out.sort_by_key(|a| a.start);
        out
    }

    /// Every amount in what a player said: `find`, and the ear. It knows more spellings and the prices between the tens. It gives
    /// one price for a line, so it helps when the numbers file found nothing, or only the end of a longer number.
    pub fn said(&self, text: &str) -> Vec<Amount> {
        let mut amounts = self.find(text);
        match (amounts.as_mut_slice(), strict_ear::rupees(text, self.lang)) {
            ([], Some(value)) => amounts.push(Amount { value, start: 0, end: 0 }),
            ([only], Some(value)) if value > only.value => only.value = value,
            _ => {}
        }
        amounts
    }
}

/// The same, or with one letter changed, added or left out.
fn one_letter(a: &str, b: &str) -> bool {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let front = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let back = a[front..].iter().rev().zip(b[front..].iter().rev()).take_while(|(x, y)| x == y).count();
    a.len().max(b.len()) - front - back <= 1
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Amount {
    pub value: u32,
    pub start: usize,
    pub end: usize,
}

/// Letters, and the signs that Indian scripts put on them. The two danda marks end a sentence.
fn in_a_word(c: char) -> bool {
    c.is_alphanumeric() || (matches!(c as u32, 0x0900..=0x0D7F) && !matches!(c, '\u{0964}' | '\u{0965}'))
}

/// The value of a digit in any script of India. Each of their digit blocks starts at xx66 in a block of 0x80.
pub fn digit(c: char) -> Option<u32> {
    let code = c as u32;
    if c.is_ascii_digit() {
        return Some(code - '0' as u32);
    }
    let place = code.checked_sub(0x0900).filter(|p| *p < 0x0480)? % 0x80;
    (0x66..=0x6F).contains(&place).then(|| place - 0x66)
}

fn digits(text: &str) -> Vec<Amount> {
    let mut out: Vec<Amount> = Vec::new();
    let mut open: Option<Amount> = None;
    let mut chars = text.char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        let end = i + c.len_utf8();
        match (digit(c), &mut open) {
            (Some(d), Some(a)) => {
                a.value = a.value.saturating_mul(10).saturating_add(d);
                a.end = end;
            }
            (Some(d), None) => open = Some(Amount { value: d, start: i, end }),
            // "1,500" is one number.
            (None, Some(_)) if c == ',' && chars.peek().is_some_and(|(_, n)| digit(*n).is_some()) => {}
            (None, _) => out.extend(open.take()),
        }
    }
    out.extend(open);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn numbers() -> Numbers {
        serde_json::from_str(r#"{"lang":"kn-IN","say":{"80":"ಎಂಬತ್ತು","100":"ನೂರು","180":"ನೂರ ಎಂಬತ್ತು","200":"ಇನ್ನೂರು"}}"#).unwrap()
    }

    #[test]
    fn finds_every_amount_that_a_person_can_say_or_speech_to_text_can_write() {
        for (text, want) in [
            ("180 ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ", vec![180]),
            ("೧೮೦ ರೂಪಾಯಿ", vec![180]),
            ("ನೂರ ಎಂಬತ್ತು ರೂಪಾಯಿ", vec![180]),
            ("ಎಂಬತ್ತು ಆಗಲ್ಲ, ನೂರು ಕೊಡಿ", vec![80, 100]),
            ("₹1,500 ಬೇಡ, 200", vec![1500, 200]),
            ("ಇನ್ನೂರು", vec![200]),
            ("ಸರಿ ಹೋಗೋಣ", vec![]),
            ("99999999999999", vec![u32::MAX]),
        ] {
            let got: Vec<u32> = numbers().find(text).iter().map(|a| a.value).collect();
            assert_eq!(got, want, "{text}");
        }
    }
}
