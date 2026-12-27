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
        self == Self::Home && self.lines().listen.get(&lang).is_some_and(|phrases| {
            phrases.iter().any(|p| crate::Manners::says(heard, p))
        })
    }
}
