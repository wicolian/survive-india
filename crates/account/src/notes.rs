//! What a player says felt wrong. It needs no account, and it does not say who wrote it.

use crate::db::Db;
use crate::desk::{read, Answer, Ask, Desk, Outcome, Reason, Refusal, HOUR};
use crate::sql;
use serde::Deserialize;
use serde_json::json;

/// For one address and for the whole site, in one hour.
const NOTES: (i64, i64) = (10, 300);
const LONGEST: usize = 600;

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum About {
    /// "It heard me wrong"
    Heard,
    /// "A line sounds wrong"
    Line,
    /// "It broke or got stuck"
    Broken,
    Other,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Note {
    about: About,
    scene: Option<String>,
    ui: String,
    #[serde(default)]
    speaks: bool,
    #[serde(default)]
    words: String,
}

impl<D: Db> Desk<D> {
    pub(crate) async fn add_note(&self, ask: &Ask) -> Outcome {
        let n: Note = read(ask)?;
        let words = n.words.trim();
        let name = |s: &str| (1..=60).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
        if words.chars().count() > LONGEST || !name(&n.ui) || !n.scene.as_deref().is_none_or(name) {
            return Err(Refusal::with(Reason::Input, "about, ui, and words of 600 letters at most"));
        }
        // "Something else" alone says nothing.
        if words.is_empty() && matches!(n.about, About::Other) {
            return Err(Refusal::with(Reason::Input, "words"));
        }
        let about = match n.about {
            About::Heard => "heard",
            About::Line => "line",
            About::Broken => "broken",
            About::Other => "other",
        };
        self.limit("note", &ask.address, NOTES, HOUR, ask.now).await?;
        let mut batch = self.sweep(ask.now);
        batch.push(sql!(
            "INSERT INTO notes (at, about, scene, ui, speaks, words) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            ask.now,
            about,
            n.scene.as_deref(),
            n.ui.as_str(),
            n.speaks,
            words
        ));
        self.db.run(batch).await?;
        Ok(Answer::json(json!({ "kept": true })))
    }
}
