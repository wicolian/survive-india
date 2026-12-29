//! HOW the player said it. The street hears respect: a driver is "neevu" and not "neenu".
//!
//! The words of `content/tone/<lang>.json` decide first, so the same line always gets the same answer. The chat model may
//! only label a line, and a label counts when it names a word of that line. A loud voice alone proves nothing.

use crate::Numbers;
use serde::{Deserialize, Serialize};
use strict_ear::Lang;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tone {
    Polite,
    #[default]
    Plain,
    /// No respect: the "you" for a child or a close friend.
    Rude,
    /// An insult.
    Angry,
    Sorry,
}

impl Tone {
    /// Hurts the character. It needs proof before it counts.
    pub fn hurts(self) -> bool {
        matches!(self, Tone::Rude | Tone::Angry)
    }

    /// No respect in a loud voice is anger. Loudness is compared with the player's own first line: 1 is the same.
    pub fn with_loudness(self, loud: Option<f32>) -> Tone {
        match self {
            Tone::Rude if loud.is_some_and(|l| l.is_finite() && l >= SHOUT) => Tone::Angry,
            tone => tone,
        }
    }
}

/// Twice the level of the first line is about 6 dB: a raised voice.
const SHOUT: f32 = 2.0;

/// A word or a short phrase of the street.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Word {
    pub native: String,
    pub roman: String,
    pub en: String,
    /// Only for a rude word. 1: no respect. 2: an insult.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level: Option<u8>,
}

#[derive(Clone, Debug, Default, Deserialize)]
pub struct You {
    #[serde(default)]
    pub polite: Vec<Word>,
    #[serde(default)]
    pub rude: Vec<Word>,
}

/// `content/tone/<lang>.json`
#[derive(Clone, Debug, Deserialize)]
pub struct Manners {
    pub lang: Lang,
    pub you: You,
    pub polite: Vec<Word>,
    pub sorry: Vec<Word>,
    pub rude: Vec<Word>,
    /// What the character says when the player was rude and the model has no good line: "Speak with respect".
    #[serde(default)]
    pub scold: Vec<Word>,
}

/// What the lists found in a line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Found<'a> {
    pub tone: Tone,
    pub word: &'a Word,
}

impl Manners {
    /// The tone that the words of a line show. Who says sorry is sorry. After that the worst word wins.
    pub fn find(&self, line: &str) -> Option<Found<'_>> {
        let kind = self.polite.iter().chain(&self.you.polite);
        first(line, self.sorry.iter().map(|w| (Tone::Sorry, w)))
            .or_else(|| self.find_rude(line))
            .or_else(|| first(line, kind.map(|w| (Tone::Polite, w))))
    }

    /// The worst rude word of a line.
    pub fn find_rude(&self, line: &str) -> Option<Found<'_>> {
        let rude = || self.rude.iter().chain(&self.you.rude);
        let insult = |w: &&Word| w.level == Some(2);
        first(line, rude().filter(insult).map(|w| (Tone::Angry, w))).or_else(|| first(line, rude().map(|w| (Tone::Rude, w))))
    }

    /// The line without the rude words that can be a number. Hindi "tera" (your) is almost "terah" (13), and "chor" (thief)
    /// almost "chaar" (4). So a rude "you" next to a price does not count, and no rude word that is one letter from a number.
    pub fn without_numbers(&self, line: &str, numbers: &Numbers) -> String {
        let mut text = line.to_string();
        for a in numbers.find(line).into_iter().rev() {
            text.replace_range(a.start..a.end, " 0 ");
        }
        let words = words(&text);
        let rupee: String = crate::voice::rupees(self.lang).chars().take(3).collect();
        let price = |i: usize| words.get(i).is_some_and(|w| w == "0" || w.starts_with(&rupee));
        let is = |w: &Word, it: &String| self::words(&w.native) == [it.clone()];
        let doubt = |it| self.you.rude.iter().any(|w| is(w, it)) || self.rude.iter().any(|w| is(w, it)) && numbers.near(it);
        let keep = words.iter().enumerate().filter(|(i, w)| !(price(i.wrapping_sub(1)) || price(i + 1)) || !doubt(*w));
        keep.map(|(_, w)| w.as_str()).collect::<Vec<_>>().join(" ")
    }

    /// Does the line hold this word, as a whole word?
    pub fn says(line: &str, word: &str) -> bool {
        holds(&words(line), &words(word))
    }

    /// What to say to a driver in place of this word: the polite "you" for a rude one, or a kind word.
    pub fn better(&self, word: Option<&Word>) -> Option<&Word> {
        let you = word.is_some_and(|w| self.you.rude.contains(w));
        if you { self.you.polite.first() } else { self.polite.first() }.or(self.you.polite.first())
    }

    /// Everything that is wrong with the file. `ours`: the lines that the game gives the player to say. They are never rude.
    pub fn problems(&self, ours: &[&str]) -> Vec<String> {
        let mut bad = Vec::new();
        for (name, list) in [("you.polite", &self.you.polite), ("polite", &self.polite), ("sorry", &self.sorry)] {
            if list.is_empty() {
                bad.push(format!("{name}: at least one"));
            }
        }
        for w in &self.scold {
            if self.find_rude(&w.native).is_some() {
                bad.push(format!("{}: he never insults the player back", w.native));
            }
        }
        let lists = [&self.you.polite, &self.you.rude, &self.polite, &self.sorry, &self.rude, &self.scold];
        for w in lists.into_iter().flatten() {
            if !crate::voice::in_script(&w.native, self.lang) {
                bad.push(format!("{}: not in the script of the language", w.native));
            }
            if w.roman.trim().is_empty() || w.en.trim().is_empty() {
                bad.push(format!("{}: roman or en is missing", w.native));
            }
        }
        for w in self.you.rude.iter().chain(&self.rude) {
            if let Some(line) = ours.iter().find(|l| Manners::says(l, &w.native)) {
                bad.push(format!("{}: our own line \"{line}\" holds this rude word", w.native));
            }
            let kind = self.sorry.iter().chain(&self.polite).chain(&self.you.polite);
            if kind.into_iter().any(|k| words(&k.native) == words(&w.native)) {
                bad.push(format!("{}: it is rude and polite", w.native));
            }
        }
        bad
    }
}

/// The words of a line, without marks and without the invisible joiners that speech-to-text writes or leaves out.
pub(crate) fn words(line: &str) -> Vec<String> {
    let clean = crate::one_form(line).to_lowercase().replace(['\u{200c}', '\u{200d}'], "");
    let cut = clean.split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || "\u{0964}\u{0965}\u{2018}\u{2019}\u{201c}\u{201d}\u{2026}".contains(c));
    cut.filter(|w| !w.is_empty()).map(String::from).collect()
}

fn first<'a>(line: &str, mut list: impl Iterator<Item = (Tone, &'a Word)>) -> Option<Found<'a>> {
    let line = words(line);
    list.find(|(_, w)| holds(&line, &words(&w.native))).map(|(tone, word)| Found { tone, word })
}

pub(crate) fn holds(line: &[String], word: &[String]) -> bool {
    !word.is_empty() && line.windows(word.len()).any(|w| w == word)
}
