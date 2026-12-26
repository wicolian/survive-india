//! What a player did, and the words that slipped.
//!
//! Progress is not stored: it is counted from the plays each time, so it cannot disagree with them.

use crate::day;
use crate::db::{Db, Row, Sql, Val};
use crate::desk::*;
use crate::sql;
use serde::Deserialize;
use serde_json::{json, Value};

const MOST_PLAYS: i64 = 2000;
const MOST_SLIPS: i64 = 500;
/// In one request.
const MOST_AT_ONCE: usize = 20;
const LANGS: [&str; 11] = ["kn-IN", "hi-IN", "ta-IN", "te-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN", "en-IN"];

#[derive(Deserialize)]
struct Play {
    id: String,
    city: String,
    scene: String,
    won: bool,
    paid: Option<i64>,
    fair: Option<i64>,
    outsider: Option<i64>,
    local: Option<i64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Slip {
    lang: String,
    meant: String,
    heard: String,
    kind: Option<String>,
    meant_roman: Option<String>,
    heard_roman: Option<String>,
    meant_meaning: Option<String>,
    heard_meaning: Option<String>,
}

#[derive(Deserialize)]
struct Right {
    lang: String,
    meant: String,
}

#[derive(Deserialize)]
struct Heard {
    #[serde(default)]
    slips: Vec<Slip>,
    #[serde(default)]
    right: Vec<Right>,
}

#[derive(Deserialize)]
struct SlipKey {
    lang: String,
    meant: String,
    heard: String,
}

fn wrong(detail: impl Into<String>) -> Refusal {
    Refusal::with(Reason::Input, detail)
}

/// A name that the app made: an id of a play, a city or a scene.
fn code(field: &str, text: &str, least: usize, most: usize) -> Outcome<()> {
    let good = (least..=most).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    if good { Ok(()) } else { Err(wrong(format!("{field}: {least} to {most} of A-Z a-z 0-9 _ -"))) }
}

fn lang(text: &str) -> Outcome<()> {
    if LANGS.contains(&text) { Ok(()) } else { Err(wrong("lang is a code like kn-IN")) }
}

fn within(field: &str, n: Option<i64>, most: i64) -> Outcome<()> {
    if n.is_none_or(|n| (0..=most).contains(&n)) { Ok(()) } else { Err(wrong(format!("{field}: 0 to {most}"))) }
}

fn maybe(field: &str, text: &Option<String>, most: usize) -> Outcome<Val> {
    text.as_deref().map(|t| line(field, t, most)).transpose().map(Val::from)
}

impl<D: Db> Desk<D> {
    /// Each write has a limit for its address, so nobody can fill the tables.
    async fn write_limit(&self, ask: &Ask) -> Outcome<()> {
        self.limit("write", &ask.address, (1200, 100_000), HOUR, ask.now).await
    }

    pub(crate) async fn progress(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        self.progress_of(&here.player, ask.now).await
    }

    async fn progress_of(&self, player: &str, now: i64) -> Outcome {
        let rows = self
            .db
            .run(vec![
                sql!(
                    "SELECT city, scene, COUNT(*) AS plays, SUM(won) AS wins, MIN(CASE WHEN won THEN paid END) AS best_paid,
                     MAX(local) AS best_local, MAX(at) AS last_at FROM plays WHERE player = ?1 GROUP BY city, scene ORDER BY last_at DESC",
                    player
                ),
                sql!("SELECT DISTINCT day FROM plays WHERE player = ?1 ORDER BY day DESC", player),
            ])
            .await?;
        let scene = |r: &Row| {
            json!({ "city": r.str("city"), "scene": r.str("scene"), "plays": r.num("plays"), "wins": r.num("wins"),
                "bestPaid": r.int("best_paid"), "bestLocal": r.int("best_local"), "lastAt": r.num("last_at") })
        };
        let sum = |name: &str| rows[0].iter().map(|r| r.num(name)).sum::<i64>();
        let days: Vec<i64> = rows[1].iter().map(|r| r.num("day")).collect();
        let today = day::day(now);
        let (alive, best) = day::streak(&days, today);
        Ok(Answer::json(json!({
            "v": 1,
            "last": rows[0].first().map(|r| json!({ "city": r.str("city"), "scene": r.str("scene") })),
            "plays": sum("plays"),
            "wins": sum("wins"),
            "streak": { "days": alive, "best": best, "today": days.first() == Some(&today), "lastDay": days.first().map(|d| day::write(*d)) },
            "scenes": rows[0].iter().map(scene).collect::<Vec<_>>(),
        })))
    }

    pub(crate) async fn add_play(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let p: Play = read(ask)?;
        code("id", &p.id, 8, 64)?;
        code("city", &p.city, 1, 40)?;
        code("scene", &p.scene, 1, 60)?;
        for (field, n) in [("paid", p.paid), ("fair", p.fair), ("outsider", p.outsider)] {
            within(field, n, 100_000)?;
        }
        within("local", p.local, 100)?;
        self.write_limit(ask).await?;
        let rows = self
            .db
            .run(vec![
                sql!(
                    "INSERT INTO plays (player, id, at, day, city, scene, won, paid, fair, outsider, local)
                     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE (SELECT COUNT(*) FROM plays WHERE player = ?1) < ?12
                     ON CONFLICT DO NOTHING",
                    &here.player, &p.id, ask.now, day::day(ask.now), p.city, p.scene, p.won, p.paid, p.fair, p.outsider, p.local, MOST_PLAYS
                ),
                sql!("SELECT 1 AS kept FROM plays WHERE player = ?1 AND id = ?2", &here.player, &p.id),
            ])
            .await?;
        if rows[1].is_empty() {
            return Err(Reason::Full.into());
        }
        self.progress_of(&here.player, ask.now).await
    }

    /// The Worker and D1 can roll out in either order. Never retry a write to detect the schema.
    pub(crate) async fn has_practice(&self) -> Outcome<bool> {
        let rows = self.db.run(vec![sql!("PRAGMA table_info(players)")]).await?;
        Ok(rows[0].iter().any(|r| r.str("name") == "skipped_day"))
    }

    pub(crate) async fn due(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        if !self.has_practice().await? {
            return Ok(Answer::json(json!({"v": 1, "due": []})));
        }
        let rows = self.db.run(vec![sql!(
            "SELECT * FROM slips WHERE player = ?1 AND right_since < 3
             AND MAX(last_at, COALESCE(right_at, last_at)) < ?2
             AND NOT EXISTS (SELECT 1 FROM players WHERE id = ?1 AND skipped_day = ?3)
             ORDER BY MAX(last_at, COALESCE(right_at, last_at)), lang, meant, heard",
            &here.player, day::midnight(ask.now), day::day(ask.now)
        )]).await?;
        Ok(Answer::json(json!({"v": 1, "due": rows[0].iter().map(slip_json).collect::<Vec<_>>(),
            "refreshAfter": day::seconds_left(ask.now)})))
    }

    pub(crate) async fn later(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        self.write_limit(ask).await?;
        if self.has_practice().await? {
            self.db.run(vec![sql!("UPDATE players SET skipped_day = ?2 WHERE id = ?1", &here.player, day::day(ask.now))]).await?;
        }
        Ok(Answer::json(json!({"v": 1})))
    }

    pub(crate) async fn practise(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let word: SlipKey = read(ask)?;
        self.write_limit(ask).await?;
        if !self.has_practice().await? { return Err(Reason::NotFound.into()); }
        let rows = self.db.run(vec![sql!(
            "UPDATE slips SET sentences = sentences + 1
             WHERE player = ?1 AND lang = ?2 AND meant = ?3 AND heard = ?4 AND right_since < 3 RETURNING *",
            &here.player, word.lang, word.meant, word.heard
        )]).await?;
        let row = rows[0].first().ok_or(Reason::NotFound)?;
        Ok(Answer::json(slip_json(row)))
    }

    pub(crate) async fn slips(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let find = |name: &str| ask.query.iter().find(|(n, _)| n == name).map(|(_, v)| v.as_str());
        let only = find("lang");
        only.map(lang).transpose()?;
        let most = match find("limit").map(str::parse::<i64>) {
            None => 50,
            Some(Ok(n)) if (1..=MOST_SLIPS).contains(&n) => n,
            _ => return Err(wrong(format!("limit: 1 to {MOST_SLIPS}"))),
        };
        self.slips_of(&here.player, only, most).await
    }

    /// The words to practise first come first: not yet said right three times, then the most slips.
    async fn slips_of(&self, player: &str, only: Option<&str>, most: i64) -> Outcome {
        let rows = self
            .db
            .run(vec![sql!(
                "SELECT * FROM slips WHERE player = ?1 AND (?2 IS NULL OR lang = ?2)
                 ORDER BY right_since >= 3, times DESC, last_at DESC, meant, heard LIMIT ?3",
                player, only, most
            )])
            .await?;
        Ok(Answer::json(json!({ "v": 1, "slips": rows[0].iter().map(slip_json).collect::<Vec<_>>() })))
    }

    pub(crate) async fn add_slips(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let heard: Heard = read(ask)?;
        if heard.slips.len() > MOST_AT_ONCE || heard.right.len() > MOST_AT_ONCE {
            return Err(wrong(format!("at most {MOST_AT_ONCE} slips and {MOST_AT_ONCE} right words in one request")));
        }
        let practice = self.has_practice().await?;
        let mut batch = vec![];
        for s in &heard.slips {
            lang(&s.lang)?;
            let (meant, heard) = (line("meant", &s.meant, 64)?, line("heard", &s.heard, 64)?);
            if meant == heard {
                return Err(wrong("meant and heard are the same word, so this is no slip"));
            }
            if let Some(kind) = &s.kind {
                code("kind", kind, 1, 24)?;
            }
            batch.push(sql!(
                "INSERT INTO slips (player, lang, meant, heard, kind, meant_roman, heard_roman, meant_meaning, heard_meaning, times, right_since, last_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 1, 0, ?10)
                 ON CONFLICT DO UPDATE SET times = times + 1, right_since = 0, last_at = excluded.last_at, kind = COALESCE(excluded.kind, kind),
                 meant_roman = COALESCE(excluded.meant_roman, meant_roman), heard_roman = COALESCE(excluded.heard_roman, heard_roman),
                 meant_meaning = COALESCE(excluded.meant_meaning, meant_meaning), heard_meaning = COALESCE(excluded.heard_meaning, heard_meaning)",
                &here.player, &s.lang, meant, heard, s.kind.clone(),
                maybe("meantRoman", &s.meant_roman, 96)?, maybe("heardRoman", &s.heard_roman, 96)?,
                maybe("meantMeaning", &s.meant_meaning, 120)?, maybe("heardMeaning", &s.heard_meaning, 120)?, ask.now
            ));
            if practice {
                batch.push(sql!(
                    "UPDATE slips SET right_at = NULL, right_days = 0 WHERE player = ?1 AND lang = ?2 AND meant = ?3 AND heard = ?4",
                    &here.player, &s.lang, s.meant.trim(), s.heard.trim()
                ));
            }
        }
        // After the slips: in a drill a word slips first and is right later.
        for r in &heard.right {
            lang(&r.lang)?;
            let meant = line("meant", &r.meant, 64)?;
            batch.push(if practice {
                sql!(
                    "UPDATE slips SET right_since = right_since + 1,
                     right_days = right_days + (right_at IS NULL OR right_at < ?4), right_at = MAX(COALESCE(right_at, ?5), ?5)
                     WHERE player = ?1 AND lang = ?2 AND meant = ?3",
                    &here.player, &r.lang, meant, day::midnight(ask.now), ask.now
                )
            } else {
                sql!("UPDATE slips SET right_since = right_since + 1 WHERE player = ?1 AND lang = ?2 AND meant = ?3",
                    &here.player, &r.lang, meant)
            });
        }
        // Over the limit, the words that were not heard for the longest time go.
        batch.push(sql!(
            "DELETE FROM slips WHERE player = ?1 AND (lang, meant, heard) IN
             (SELECT lang, meant, heard FROM slips WHERE player = ?1 ORDER BY last_at DESC LIMIT -1 OFFSET ?2)",
            &here.player, MOST_SLIPS
        ));
        self.write_limit(ask).await?;
        self.db.run(batch).await?;
        self.slips_of(&here.player, None, if ask.query.iter().any(|(k, v)| k == "all" && v == "1") { MOST_SLIPS } else { 50 }).await
    }

    pub(crate) async fn forget_slip(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let f: SlipKey = read(ask)?;
        self.db
            .run(vec![sql!("DELETE FROM slips WHERE player = ?1 AND lang = ?2 AND meant = ?3 AND heard = ?4", &here.player, f.lang, f.meant.trim(), f.heard.trim())])
            .await?;
        self.slips_of(&here.player, None, 50).await
    }
}

/// Moves everything that a guest did into an account.
pub(crate) fn merge(guest: &str, account: &str, practice: bool) -> Vec<Sql> {
    vec![
        sql!("UPDATE OR IGNORE plays SET player = ?2 WHERE player = ?1 AND (SELECT COUNT(*) FROM plays WHERE player = ?2) < ?3", guest, account, MOST_PLAYS),
        if practice {
            sql!(
                "INSERT INTO slips (player, lang, meant, heard, kind, meant_roman, heard_roman, meant_meaning, heard_meaning,
                                   times, right_since, last_at, right_at, right_days, sentences)
                 SELECT ?2, lang, meant, heard, kind, meant_roman, heard_roman, meant_meaning, heard_meaning,
                        times, right_since, last_at, right_at, right_days, sentences
                 FROM slips WHERE player = ?1 AND (SELECT COUNT(*) FROM slips WHERE player = ?2) < ?3
                 ON CONFLICT DO UPDATE SET times = times + excluded.times,
                 right_since = CASE WHEN excluded.last_at > last_at THEN excluded.right_since ELSE right_since END,
                 right_at = CASE WHEN excluded.last_at > last_at THEN excluded.right_at ELSE right_at END,
                 right_days = CASE WHEN excluded.last_at > last_at THEN excluded.right_days ELSE right_days END,
                 sentences = MAX(sentences, excluded.sentences), last_at = MAX(last_at, excluded.last_at)",
                guest, account, MOST_SLIPS
            )
        } else { sql!(
            "INSERT INTO slips (player, lang, meant, heard, kind, meant_roman, heard_roman, meant_meaning, heard_meaning, times, right_since, last_at)
             SELECT ?2, lang, meant, heard, kind, meant_roman, heard_roman, meant_meaning, heard_meaning, times, right_since, last_at
             FROM slips WHERE player = ?1 AND (SELECT COUNT(*) FROM slips WHERE player = ?2) < ?3
             ON CONFLICT DO UPDATE SET times = times + excluded.times,
             right_since = CASE WHEN excluded.last_at > last_at THEN excluded.right_since ELSE right_since END, last_at = MAX(last_at, excluded.last_at)",
            guest, account, MOST_SLIPS
        ) },
        sql!("UPDATE players SET name = COALESCE(name, (SELECT name FROM players WHERE id = ?1)) WHERE id = ?2", guest, account),
    ]
}

pub(crate) fn all_slips(player: &str) -> Sql {
    sql!("SELECT * FROM slips WHERE player = ?1 ORDER BY last_at", player)
}

/// `SlipWord` of the README.
pub(crate) fn slip_json(r: &Row) -> Value {
    let mut slip = json!({ "lang": r.str("lang"), "meant": r.str("meant"), "heard": r.str("heard"),
        "count": r.num("times"), "right": r.num("right_since"), "lastAt": r.num("last_at") });
    if let Some(days) = r.int("right_days") {
        slip["days"] = days.into();
        slip["rightAt"] = r.int("right_at").into();
        slip["sentences"] = r.num("sentences").into();
    }
    for (field, column) in [
        ("kind", "kind"),
        ("meantRoman", "meant_roman"),
        ("heardRoman", "heard_roman"),
        ("meantMeaning", "meant_meaning"),
        ("heardMeaning", "heard_meaning"),
    ] {
        if let Some(text) = r.text(column) {
            slip[field] = text.into();
        }
    }
    slip
}
