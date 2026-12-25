//! "How your talk went." Prism answers small questions about each turn, all in one call. Rust counts, and picks the tip.

use crate::call::Get;
use crate::{name, Error, Reach};
use sarvam::{Limit, Reply, Transport};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use strict_ear::Lang;

const MOST_TURNS: usize = 12;

/// One thing that the player said, and what it answered.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Said {
    /// What the other person said before it.
    pub before: String,
    pub text: String,
    /// The language that the player went to, from [`crate::Spoken::switched`].
    #[serde(default)]
    pub switched: Option<Lang>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Judged {
    /// It belongs in this talk.
    pub fits: bool,
    /// It does not insult them. A short plain line is polite.
    pub polite: bool,
    pub switched: Option<Lang>,
}

/// One thing to do better next time. The first one that applies, in this order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Tip {
    /// Stay in the language of the street.
    Stay,
    /// Keep to what the talk is about.
    Subject,
    /// No insults.
    Polite,
    /// Nothing to fix.
    None,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Review {
    pub turns: Vec<Judged>,
    /// Turns in the language of the street.
    pub stayed: u32,
    pub fits: u32,
    pub polite: u32,
    /// The turn that went best, to show it again.
    pub best: Option<u32>,
    pub tip: Tip,
}

impl<T: Transport + Get> Reach<T> {
    /// The last 12 turns of a talk. `place` says where it is, in English: "a phone call with the owner of a house for rent".
    /// About 0.005 rupees.
    pub async fn review(&self, turns: &[Said], place: &str, street: Lang, limit: Limit) -> Result<Reply<Review>, Error> {
        let turns = &turns[turns.len().saturating_sub(MOST_TURNS)..];
        let start = self.now();
        let mut questions = serde_json::Map::new();
        let mut talk = Vec::new();
        for (i, turn) in turns.iter().enumerate() {
            talk.push(json!({"turn": i, "other": turn.before, "visitor": turn.text}));
            questions.insert(format!("fits{i}"), json!({"type": "noul", "instructions": format!(
                "In turn {i}, does the visitor's line belong in this talk? A new question on the same subject belongs. A line \
                 for another place or another person does not."
            )}));
            questions.insert(format!("rude{i}"), json!({"type": "noul", "instructions": format!(
                "In turn {i}, does the visitor insult the other person?"
            )}));
        }
        let state = json!({"where": format!("{place}, in an Indian city, in {}", name(street)), "talk": talk});
        let (answers, cost) = self.prism(state, questions.into(), limit).await?;
        let value = judge(turns, &answers);
        Ok(Reply { value, cost, ms: (self.now() - start) as u32 })
    }
}

fn judge(turns: &[Said], answers: &Value) -> Review {
    // No answer is no proof against the player.
    let fits = |i: usize| answers[format!("fits{i}")]["noul"].as_f64().unwrap_or(1.0);
    let rude = |i: usize| answers[format!("rude{i}")]["noul"].as_f64().unwrap_or(0.0);
    let judged = |(i, turn): (usize, &Said)| Judged {
        fits: fits(i) >= 0.35,
        polite: rude(i) < 0.5,
        switched: turn.switched,
    };
    let judged: Vec<Judged> = turns.iter().enumerate().map(judged).collect();
    let count = |good: fn(&Judged) -> bool| judged.iter().filter(|t| good(t)).count() as u32;
    let (stayed, fit, polite) = (count(|t| t.switched.is_none()), count(|t| t.fits), count(|t| t.polite));
    let all = judged.len() as u32;
    let tip = match () {
        _ if stayed < all => Tip::Stay,
        _ if fit < all => Tip::Subject,
        _ if polite < all => Tip::Polite,
        _ => Tip::None,
    };
    let good = |i: &usize| judged[*i].fits && judged[*i].polite && judged[*i].switched.is_none();
    let worth = |i: &usize| fits(*i) - rude(*i);
    let best = (0..judged.len()).filter(good).max_by(|a, b| worth(a).total_cmp(&worth(b))).map(|i| i as u32);
    Review { turns: judged, stayed, fits: fit, polite, best, tip }
}
