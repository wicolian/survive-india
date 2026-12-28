//! How the player spoke in a lesson of Street Stories. The lesson has one listen and no model, so only our lists decide, and
//! the step wins over them: a word of the line, or one that sounds almost like it, is a try and never an insult.
//!
//! The ride has its own rules in `tone.rs` and `play.rs`, and does not use this.

use crate::tone::{holds, words};
use crate::{Library, Tone};
use strict_ear::{compare, Lang};

/// Which film answers. The page never gets the word.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Insult {
    /// The English meaning of a mild word: "donkey".
    Mild(String),
    Strong,
}

impl Insult {
    pub fn key(&self) -> &str {
        match self {
            Insult::Mild(key) => key,
            Insult::Strong => "beep",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LessonTone {
    pub tone: Tone,
    /// Only with [`Tone::Angry`].
    pub insult: Option<Insult>,
    hidden: Vec<String>,
}

impl LessonTone {
    /// The text without the insult: "ನೀನು ****".
    pub fn hide(&self, text: &str) -> String {
        let bad = |t: &str| words(t).iter().any(|w| self.hidden.contains(w));
        text.split_whitespace().map(|t| if bad(t) { "****" } else { t }).collect::<Vec<_>>().join(" ")
    }
}

impl Library {
    /// What `said` shows when the player had to say `line`. `None` for a kind or a plain line.
    pub fn tone_in_lesson(&self, said: &str, line: &str, lang: Lang) -> Option<LessonTone> {
        let (manners, meant) = (self.manners.get(&lang)?, words(line));
        let is_try = |w: &String| meant.iter().map(|m| compare(m, w, lang)).any(|c| c.same() || c.near());
        let rest = |text: &str| words(text).into_iter().filter(|w| !is_try(w)).collect::<Vec<_>>();
        let spoken = rest(said);
        let strong = self.strong.get(&lang).into_iter().flatten().map(|w| words(w)).filter(|w| holds(&spoken, w));
        let mut hidden: Vec<String> = strong.flatten().collect();
        if !hidden.is_empty() {
            hidden.extend(self.mild(&spoken, lang));
            return Some(LessonTone { tone: Tone::Angry, insult: Some(Insult::Strong), hidden });
        }
        // Who says sorry is sorry, also when sorry is the line of this step.
        let plain = |tone| Some(LessonTone { tone, insult: None, hidden: vec![] });
        if manners.sorry.iter().any(|w| crate::Manners::says(said, &w.native)) {
            return plain(Tone::Sorry);
        }
        let clear = self.numbers.get(&lang).map_or_else(|| said.into(), |n| manners.without_numbers(said, n));
        let found = rest(&clear).join(" ");
        let rude = manners.find_rude(&found)?;
        if rude.tone != Tone::Angry {
            return plain(rude.tone);
        }
        let key = rude.word.en.split(',').next().unwrap_or_default().trim().to_lowercase().replace(' ', "-");
        Some(LessonTone { tone: Tone::Angry, insult: Some(Insult::Mild(key)), hidden: self.mild(&words(&found), lang) })
    }

    fn mild(&self, spoken: &[String], lang: Lang) -> Vec<String> {
        let list = self.manners.get(&lang).into_iter().flat_map(|m| m.rude.iter().chain(&m.you.rude));
        list.filter(|w| w.level == Some(2)).map(|w| words(&w.native)).filter(|w| holds(spoken, w)).flatten().collect()
    }
}
