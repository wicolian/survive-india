//! The scene file. `content/SCHEMA.md` describes it for people.

use crate::Numbers;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use strict_ear::{Lang, SlipKind};

/// Text for each language of the player. `en-IN` is always there.
pub type Words = BTreeMap<String, String>;

/// The text in the player's language, or in English.
pub fn pick<'a>(words: &'a Words, ui: &str) -> &'a str {
    words.get(ui).or_else(|| words.get(EN)).map_or("", String::as_str)
}

pub const EN: &str = "en-IN";

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scene {
    pub id: String,
    pub city: String,
    pub lang: Lang,
    pub kind: Kind,
    pub strings: BTreeMap<String, Strings>,
    pub npc: Npc,
    pub money: Prices,
    pub want: WantedThing,
    pub hints: Vec<Hint>,
    pub lines: BTreeMap<Move, Vec<Spoken>>,
    #[serde(default)]
    pub traps: Vec<Trap>,
    #[serde(default)]
    pub keyterms: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Bargain,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Strings {
    pub title: String,
    pub place: String,
    pub goal: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Npc {
    pub id: String,
    pub name: String,
    pub role: Words,
    pub voice: Voice,
    pub persona: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Voice {
    pub model: String,
    pub speaker: String,
    pub pace: f32,
    /// How this person acts in a moment. A moment that is not here has the plain voice.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub acting: BTreeMap<Moment, Delivery>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Moment {
    /// The talk of the street.
    Talk,
    /// They heard another word: "A lizard?!"
    Shock,
    /// The player was rude.
    Angry,
    /// A line for the player to repeat. It must stay clear.
    Line,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Delivery {
    /// Another voice for this moment.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub speaker: Option<String>,
    pub pace: f32,
    pub pitch: f32,
    pub loudness: f32,
    pub temperature: f32,
    /// For a line to repeat: a short rest after the word that is easy to get wrong.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub rest: bool,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Prices {
    pub outsider: u32,
    pub fair: u32,
    pub floor: u32,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WantedThing {
    pub meaning: Words,
    pub words: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    Greet,
    Want,
    Bargain,
    Won,
    Lost,
}

/// What a hint line does.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Says {
    Greet,
    Want,
    Offer,
    Yes,
    No,
    Leave,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Hint {
    pub id: String,
    pub stage: Stage,
    pub says: Says,
    pub level: u8,
    pub text: String,
    /// The same offer with the price in English, as people mix it in the city. Only on an offer of level 1: the player says
    /// this one first, and the later offers have the number of the language.
    #[serde(default)]
    pub mixed: Option<String>,
    pub meaning: Words,
    #[serde(default)]
    pub trains: Vec<SlipKind>,
}

/// What the character does.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Move {
    Greet,
    AskWant,
    WrongWant,
    Quote,
    Counter,
    Hold,
    TooLow,
    CallBack,
    Agree,
    Unclear,
    Nudge,
    NpcLeaves,
    Bye,
    /// He understood the bid, and it was not in the language of the street: he jokes about that and holds his price. A scene can
    /// do without a line for it.
    Tease,
    /// Reacts to a trap word. The line is in the trap, not in `lines`.
    Misheard,
}

impl Move {
    /// The moves that a scene file must hold lines for.
    pub const WRITTEN: [Move; 13] = [
        Move::Greet, Move::AskWant, Move::WrongWant, Move::Quote, Move::Counter, Move::Hold, Move::TooLow,
        Move::CallBack, Move::Agree, Move::Unclear, Move::Nudge, Move::NpcLeaves, Move::Bye,
    ];

    pub fn has_price(self) -> bool {
        matches!(self, Move::Quote | Move::Counter | Move::Hold | Move::TooLow | Move::CallBack | Move::Agree | Move::Tease)
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Spoken {
    pub text: String,
    pub meaning: Words,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Trap {
    pub meant: String,
    pub heard: String,
    pub meaning: Words,
    pub prop: String,
    pub line: Spoken,
}

pub const PRICE: &str = "{price}";
pub const OFFER: &str = "{offer}";
/// A spoken line, in characters.
pub const LONGEST_LINE: usize = 90;

impl Scene {
    /// Everything that is wrong with the file, each with its place. Empty means good.
    pub fn problems(&self, numbers: &Numbers) -> Vec<String> {
        let mut bad: Vec<String> = Vec::new();
        let mut need = |ok: bool, what: String| {
            if !ok {
                bad.push(what);
            }
        };
        let english = |w: &Words| w.get(EN).is_some_and(|t| !t.trim().is_empty());

        need(self.id.starts_with(&format!("{}-", self.city)), "id: must be <city>-<scene>".into());
        need(self.strings.contains_key(EN), "strings: en-IN is missing".into());
        need(english(&self.npc.role), "npc.role: en-IN is missing".into());
        need((0.5..=2.0).contains(&self.npc.voice.pace), "npc.voice.pace: 0.5 to 2".into());
        for (moment, a) in &self.npc.voice.acting {
            let fits = (0.5..=2.0).contains(&a.pace) && (-0.5..=0.5).contains(&a.pitch) && (0.1..=2.5).contains(&a.loudness) && (0.01..=1.0).contains(&a.temperature);
            need(fits, format!("npc.voice.acting.{moment:?}: Bulbul takes pace 0.5 to 2, pitch -0.5 to 0.5, loudness 0.1 to 2.5, temperature 0.01 to 1"));
        }
        need(english(&self.want.meaning), "want.meaning: en-IN is missing".into());
        need(!self.want.words.is_empty(), "want.words: at least one".into());
        need(self.keyterms.len() <= 20, "keyterms: 20 at most".into());

        let m = self.money;
        need(m.floor > 0 && m.floor <= m.fair && m.fair < m.outsider, "money: floor <= fair < outsider".into());
        need([m.floor, m.fair, m.outsider].iter().all(|p| p % 10 == 0), "money: multiples of 10".into());
        for price in (10..=m.outsider).step_by(10) {
            need(numbers.say(price).is_some(), format!("numbers: {price} is missing"));
        }

        for (i, h) in self.hints.iter().enumerate() {
            let at = format!("hints[{i}] {}", h.id);
            need(self.hints.iter().filter(|o| o.id == h.id).count() == 1, format!("{at}: this id is used twice"));
            let fits = match h.says {
                Says::Greet => h.stage == Stage::Greet,
                Says::Want => h.stage == Stage::Want,
                _ => h.stage == Stage::Bargain,
            };
            need(fits, format!("{at}: \"says\" does not fit the stage"));
            need((1..=3).contains(&h.level), format!("{at}: level is 1, 2 or 3"));
            need(english(&h.meaning), format!("{at}: meaning en-IN is missing"));
            let slot = h.says == Says::Offer;
            need(h.text.contains(OFFER) == slot, format!("{at}: {OFFER} belongs in the text of an offer, and only there"));
            for (ui, t) in &h.meaning {
                need(t.contains(OFFER) == slot, format!("{at}: {OFFER} in meaning {ui}"));
            }
            self.spoken_problems(&at, &h.text, OFFER, &mut need);
            if let Some(mixed) = &h.mixed {
                let at = format!("{at} mixed");
                need(slot && h.level == 1 && mixed.contains(OFFER), format!("{at}: only for an offer of level 1, with {OFFER}"));
                self.spoken_problems(&at, mixed, OFFER, &mut need);
                for price in (10..=m.outsider).step_by(10) {
                    need(numbers.english(price).is_some(), format!("{at}: numbers: {price} is missing in english"));
                }
            }
        }
        let count = |says, n| (self.hints.iter().filter(|h| h.says == says).count() >= n, says, n);
        for (ok, says, n) in [
            count(Says::Greet, 3), count(Says::Want, 3), count(Says::Offer, 3), count(Says::Yes, 2),
            count(Says::No, 1), count(Says::Leave, 1),
        ] {
            need(ok, format!("hints: at least {n} with says {says:?}").to_lowercase());
        }

        for mv in Move::WRITTEN.into_iter().chain([Move::Tease]) {
            let lines = self.lines.get(&mv).map_or(&[][..], Vec::as_slice);
            need(lines.len() >= 2 || mv == Move::Tease, format!("lines.{mv:?}: two or more"));
            for (i, l) in lines.iter().enumerate() {
                let at = format!("lines.{mv:?}[{i}]");
                need(english(&l.meaning), format!("{at}: meaning en-IN is missing"));
                need(l.text.contains(PRICE) == mv.has_price(), format!("{at}: {PRICE} is needed for this move, or not allowed"));
                for (ui, t) in &l.meaning {
                    need(t.contains(PRICE) == mv.has_price(), format!("{at}: {PRICE} in meaning {ui}"));
                }
                self.spoken_problems(&at, &l.text, PRICE, &mut need);
            }
        }
        for (i, t) in self.traps.iter().enumerate() {
            let at = format!("traps[{i}] {}", t.meant);
            need(self.hints.iter().any(|h| h.text.contains(&t.meant)), format!("{at}: no hint holds this word"));
            need(!strict_ear::compare(&t.meant, &t.heard, self.lang).same(), format!("{at}: heard sounds the same as meant"));
            need(english(&t.meaning) && english(&t.line.meaning), format!("{at}: en-IN is missing"));
            let key = !t.prop.is_empty() && t.prop.bytes().all(|b| b.is_ascii_lowercase() || b == b'_');
            need(key, format!("{at}: prop is one lower case English word"));
            self.spoken_problems(&at, &t.line.text, "", &mut need);
        }
        bad
    }

    fn spoken_problems(&self, at: &str, text: &str, slot: &str, need: &mut impl FnMut(bool, String)) {
        need(text.chars().count() <= LONGEST_LINE, format!("{at}: longer than {LONGEST_LINE} characters"));
        let rest = if slot.is_empty() { text.to_string() } else { text.replacen(slot, "", 1) };
        need(!rest.contains(['{', '}']), format!("{at}: an unknown or a second placeholder"));
        need(!rest.chars().any(char::is_numeric), format!("{at}: a number is written in the text"));
        need(crate::voice::in_script(&rest, self.lang), format!("{at}: not in the script of the language"));
    }
}
