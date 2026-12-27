//! A replay remembers the last four days of this scene. Only the server picks today's story.
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Day {
    Rain,
    First,
    Cricket,
    Queue,
    Home,
}

impl Day {
    pub const ALL: [Self; 5] = [
        Self::Rain,
        Self::First,
        Self::Cricket,
        Self::Queue,
        Self::Home,
    ];

    /// Empty history means the first replay. Missing or malformed history means an ordinary ride.
    pub fn choose(ride: &str, recent: &[Self]) -> Option<Self> {
        if recent.len() >= Self::ALL.len()
            || recent
                .iter()
                .enumerate()
                .any(|(i, d)| recent[..i].contains(d))
        {
            return None;
        }
        let salt: usize = ride.bytes().map(usize::from).sum();
        Self::ALL
            .into_iter()
            .filter(|d| !recent.contains(d))
            .nth(salt % (Self::ALL.len() - recent.len()))
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Rain => "rain",
            Self::First => "first",
            Self::Cricket => "cricket",
            Self::Queue => "queue",
            Self::Home => "home",
        }
    }

    pub fn fact(self, shop: bool) -> &'static str {
        match self {
            Self::Rain => "It is raining and you are asking more today.",
            Self::First => "This is your first customer today and you want a good start.",
            Self::Cricket => "India won last night's cricket match and you are in a great mood.",
            Self::Queue => {
                "A long queue at the petrol pump tired you out and you appreciate a kind word."
            }
            Self::Home if shop => "This is your last sale before you go home nearby.",
            Self::Home => {
                "This is your last ride and the requested destination is on your way home."
            }
        }
    }
}

/// Each scene uses its own speaker and the words of its language. The same row
/// in the player's language gives the meaning, including for the two sellers.
#[derive(Deserialize)]
pub struct DayLines {
    pub opening: crate::Words,
    pub hint: crate::Words,
    pub trains: std::collections::HashMap<strict_ear::Lang, Vec<strict_ear::SlipKind>>,
    #[serde(default)]
    pub listen: std::collections::HashMap<strict_ear::Lang, Vec<String>>,
}

impl Day {
    pub fn lines(self) -> &'static DayLines {
        use std::{collections::BTreeMap, sync::LazyLock};
        static LINES: LazyLock<BTreeMap<Day, DayLines>> = LazyLock::new(|| {
            serde_json::from_str(include_str!("../../../content/days.json")).expect("day lines")
        });
        &LINES[&self]
    }

    pub fn home_request(self, lang: strict_ear::Lang, heard: &str) -> bool {
        self == Self::Home
            && self
                .lines()
                .listen
                .get(&lang)
                .is_some_and(|phrases| phrases.iter().any(|p| crate::Manners::says(heard, p)))
    }
}

/// The words of a line of ours, each one as it stands there.
pub fn spoken_words(line: &str) -> impl Iterator<Item = &str> {
    line.split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || c == '।').filter(|w| !w.is_empty())
}

impl crate::Library {
    /// A returned word can go into a spoken question. Keep only exact words of
    /// this scene, including the two ways a player may have read a price.
    pub fn replay_words(
        &self,
        scene: &crate::Scene,
        lang: &str,
        words: Vec<String>,
    ) -> Vec<String> {
        use std::collections::HashSet;
        if words.is_empty() {
            return vec![];
        }
        let mut known = HashSet::new();
        let mut add = |line: &str| {
            known.extend(spoken_words(line).filter(|w| !w.is_ascii()).map(str::to_owned));
        };
        for hint in &scene.hints {
            add(&hint.text);
            if let Some(text) = &hint.mixed {
                add(text);
            }
        }
        if let Some(numbers) = self.numbers(scene.lang) {
            for price in (10..=scene.money.outsider).step_by(10) {
                if let Some(text) = numbers.say(price) {
                    add(text);
                }
                if let Some(text) = numbers.english(price) {
                    add(text);
                }
            }
        }
        if let Some(sorry) = self.manners.get(&scene.lang).and_then(|m| m.sorry.first()) {
            add(&sorry.native);
        }
        for d in Day::ALL {
            if let Some(line) = d.lines().hint.get(lang) {
                add(line);
            }
        }
        words
            .into_iter()
            .take(12)
            .filter(|w| known.remove(w))
            .collect()
    }
}

/// A word like "goodbye" cannot lead the new conversation by itself.
pub fn replay_question(lang: &str, ui: &str, words: &str, roman: &str) -> (String, String) {
    use std::sync::LazyLock;
    static QUESTION: LazyLock<crate::Words> = LazyLock::new(|| {
        serde_json::from_str(include_str!("../../../content/replay.json")).expect("return question")
    });
    (
        QUESTION[lang].replace("{words}", words),
        crate::pick(&QUESTION, ui).replace("{words}", roman),
    )
}
