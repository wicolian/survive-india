//! May the model's wording of a move be spoken?

use crate::{Move, Numbers, PRICE};
use strict_ear::Lang;

/// The Unicode block of the language's script.
fn block(lang: Lang) -> std::ops::RangeInclusive<u32> {
    match lang {
        Lang::Hi | Lang::Mr => 0x0900..=0x097F,
        Lang::Bn => 0x0980..=0x09FF,
        Lang::Pa => 0x0A00..=0x0A7F,
        Lang::Gu => 0x0A80..=0x0AFF,
        Lang::Od => 0x0B00..=0x0B7F,
        Lang::Ta => 0x0B80..=0x0BFF,
        Lang::Te => 0x0C00..=0x0C7F,
        Lang::Kn => 0x0C80..=0x0CFF,
        Lang::Ml => 0x0D00..=0x0D7F,
        Lang::En => 0x0041..=0x007A,
        // For the ear only: Sarvam has no voice for it. No letter fits, so no line of a scene and no line of the model is spoken.
        #[allow(unreachable_patterns)] // Reached when the ear knows more than these eleven.
        _ => std::ops::RangeInclusive::new(1, 0),
    }
}

/// Every letter is of the language's own script.
pub fn in_script(text: &str, lang: Lang) -> bool {
    let block = block(lang);
    let mut letters = text.chars().filter(|c| c.is_alphabetic()).peekable();
    letters.peek().is_some() && letters.all(|c| block.contains(&(c as u32)))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refused {
    Length,
    Script,
    /// A number that the engine did not give, or the engine's number is missing.
    Number,
    Marks,
    /// The character never insults the player.
    Insult,
    /// The customer's own line, given back as if it were the character's.
    Echo,
}

/// "rupees", as it is said after a number.
pub(crate) fn rupees(lang: Lang) -> &'static str {
    match lang {
        Lang::Kn => "ರೂಪಾಯಿ",
        Lang::Hi | Lang::Mr => "रुपये",
        Lang::Ta => "ரூபாய்",
        Lang::Te => "రూపాయలు",
        Lang::Ml => "രൂപ",
        Lang::Bn => "টাকা",
        Lang::Gu => "રૂપિયા",
        Lang::Pa => "ਰੁਪਏ",
        Lang::Od => "ଟଙ୍କା",
        _ => "rupees",
    }
}

/// The model often talks well and forgets the price. Then the price is said after its line, and shown after its meaning.
/// A line with a number of its own stays as it is, and [`check`] refuses it.
pub fn with_price(text: &str, meaning: &str, mv: Move, lang: Lang, numbers: &Numbers) -> (String, String) {
    let add = |words: &str, end: &str, price: String| {
        let forgot = mv.has_price() && !words.contains(PRICE) && numbers.find(words).is_empty() && !words.chars().any(char::is_numeric);
        if !forgot || words.is_empty() {
            return words.to_string();
        }
        let stop = if words.ends_with(['.', '।', '?', '!']) { "" } else { end };
        format!("{words}{stop} {price}{end}")
    };
    let end = if matches!(lang, Lang::Hi | Lang::Bn | Lang::Pa | Lang::Od) { "।" } else { "." };
    (add(text, end, format!("{PRICE} {}", rupees(lang))), add(meaning, ".", format!("₹{PRICE}")))
}

/// Checks a line that the model wrote for a move. The model writes `{price}` where the price goes, so any other number,
/// in digits or in words, is its own invention.
pub fn check(text: &str, mv: Move, lang: Lang, numbers: &Numbers) -> Result<(), Refused> {
    let size = text.chars().count();
    if !(2..=LONGEST).contains(&size) {
        return Err(Refused::Length);
    }
    if text.matches(PRICE).count() != mv.has_price() as usize {
        return Err(Refused::Number);
    }
    let rest = text.replace(PRICE, " ");
    if !numbers.find(&rest).is_empty() || rest.chars().any(char::is_numeric) {
        return Err(Refused::Number);
    }
    // No markup, no stage directions, no links, no second line.
    if rest.chars().any(|c| "{}[]()<>*_#`/\\@|=\"\n\r".contains(c)) {
        return Err(Refused::Marks);
    }
    if !in_script(&rest, lang) { Err(Refused::Script) } else { Ok(()) }
}

/// Does the model name a price by itself, in the words of this language or in English? It wrote "sixteen zero rupees" for
/// 160 on 25 Dec, in the meaning, where only digits were looked for.
///
/// Outside English a number counts only in front of a word for rupees: many everyday words sound like a number (Punjabi
/// "dasso" is "tell me", and "das" is 10).
pub fn names_a_price(text: &str, lang: Lang) -> bool {
    let text = text.replace(PRICE, " | ");
    let named = |t: &str| strict_ear::rupees(t, lang).is_some();
    if lang == Lang::En {
        return named(&text);
    }
    let start: String = rupees(lang).chars().take(3).collect();
    let words: Vec<&str> = text.split_whitespace().collect();
    (1..words.len()).any(|i| words[i].starts_with(&start) && named(words[i.saturating_sub(3)..i].join(" ").rsplit('|').next().unwrap_or_default()))
}

/// Is this the customer's own line, given back? "Our village bus is at Majestic, let us go quickly" is no answer of a driver.
/// To repeat a few words, or to ask back ("You want to go to Majestic?"), is how people talk, and stays allowed.
pub fn echoes(line: &str, said: &str) -> bool {
    let words = |text: &str| -> Vec<String> {
        let text = text.replace(['\u{200c}', '\u{200d}'], "");
        text.split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || c == '।').filter(|w| !w.is_empty()).map(str::to_lowercase).collect()
    };
    let told: String = line.split_inclusive(['?', '!', '.', '।']).filter(|part| !part.ends_with('?')).collect();
    let (line, said) = (words(&told), words(said));
    let same = said.iter().filter(|w| line.contains(w)).count();
    // Three words can be a greeting, and a greeting comes back.
    (same >= 4 && same * 5 >= said.len() * 3) || (same >= 3 && line.iter().all(|w| said.contains(w) || w.contains("price")))
}

/// The model may talk a little longer than a fixed line.
const LONGEST: usize = 120;

/// Checks the meaning that came with the line. It is shown, not spoken.
pub fn check_meaning(text: &str, mv: Move) -> Result<(), Refused> {
    let rest = text.replace(PRICE, " ");
    match () {
        _ if !(2..=200).contains(&text.chars().count()) => Err(Refused::Length),
        _ if text.matches(PRICE).count() != mv.has_price() as usize => Err(Refused::Number),
        _ if rest.chars().any(char::is_numeric) => Err(Refused::Number),
        _ if rest.chars().any(|c| "{}[]<>*_#`\\@|=\n\r".contains(c)) => Err(Refused::Marks),
        _ => Ok(()),
    }
}
