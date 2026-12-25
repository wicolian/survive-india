//! Developer keys for `POST /v1/ear`, what they used, and the limits that hold the money.

use crate::day;
use crate::db::{Db, Row, Sql};
use crate::desk::*;
use crate::sql;
use serde::Deserialize;
use serde_json::{json, Value};

const PREFIX: &str = "si_ear_";
/// Keys that work. A revoked key does not count.
const MOST_KEYS: i64 = 5;
/// Keys made in one day: by one account, from one address, and by everybody.
const DAILY_KEYS: (i64, i64, i64) = (20, 100, 2_000);
const DEFAULT_CAP: i64 = 10_000_000;
/// Millionths of a rupee.
const RUPEE: f64 = 1_000_000.0;
/// A revoked key stays in the list this long, so that its use can still be read.
const KEEP_REVOKED: i64 = 31 * DAY;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewKey {
    name: String,
    cap_rupees: Option<f64>,
}

/// The right to make one call. Close it when the call is over, or the money stays taken until midnight.
#[derive(Clone, Debug)]
#[must_use]
pub struct Pass {
    /// The id of the key. It is not a secret.
    pub key: String,
    day: i64,
    held: i64,
}

/// A checksum, so that a typing mistake is refused without the database. It protects nothing.
fn check_of(random: &str) -> String {
    hash(format!("{PREFIX}{random}").as_bytes())[..8].to_string()
}

fn well_formed(secret: &str) -> bool {
    secret.strip_prefix(PREFIX).filter(|s| s.len() == 56 && s.is_ascii()).is_some_and(|s| check_of(&s[..48]) == s[48..])
}

impl<D: Db> Desk<D> {
    pub(crate) async fn keys(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        self.keys_of(&here.player).await
    }

    async fn keys_of(&self, player: &str) -> Outcome {
        let rows = self.db.run(vec![all_keys(player)]).await?;
        Ok(Answer::json(json!({ "keys": rows[0].iter().map(key_json).collect::<Vec<_>>() })))
    }

    pub(crate) async fn make_key(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_account()?;
        here.needs_proof(ask.now)?;
        let new: NewKey = read(ask)?;
        let name = line("name", &new.name, 40)?;
        let cap = match new.cap_rupees {
            None => DEFAULT_CAP.min(self.caps.account),
            Some(r) => {
                let most = self.caps.account as f64 / RUPEE;
                if !(0.01..=most).contains(&r) {
                    return Err(Refusal::with(Reason::Input, format!("capRupees: 0.01 to {most}")));
                }
                (r * RUPEE).round() as i64
            }
        };
        let (mine, address, all) = DAILY_KEYS;
        let mut whose = vec![(here.player.as_str(), mine)];
        whose.extend(ask.address.steps(address));
        let counts = Counts::new("key", &whose, all, DAY, ask.now);
        let random = hex(&random::<24>()?);
        let secret = format!("{PREFIX}{random}{}", check_of(&random));
        let id = hex(&crate::desk::random::<8>()?);
        let rows = self
            .db
            .run(vec![
                sql!("DELETE FROM api_keys WHERE player = ?1 AND revoked_at < ?2", &here.player, ask.now - KEEP_REVOKED),
                sql!("SELECT COUNT(*) AS live FROM api_keys WHERE player = ?1 AND revoked_at IS NULL", &here.player),
                sql!(
                    "INSERT INTO api_keys (id, player, hash, name, hint, cap, made_at)
                     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM api_keys WHERE player = ?2 AND revoked_at IS NULL) < ?8
                     AND NOT EXISTS (SELECT 1 FROM json_each(?9) j JOIN limits l ON l.name = j.key WHERE l.hits >= j.value) RETURNING *",
                    &id, &here.player, hash(secret.as_bytes()), name, &secret[..PREFIX.len() + 6], cap, ask.now, MOST_KEYS, counts.all()
                ),
                // Only a key that was made counts, so nobody can use up the day of others with calls that are refused.
                counts.count_key(&id),
            ])
            .await?;
        let Some(made) = rows[2].first() else {
            let full = rows[1].first().is_some_and(|r| r.num("live") >= MOST_KEYS);
            return Err(if full { Reason::Full.into() } else { counts.refusal(ask.now) });
        };
        Ok(Answer::json(json!({ "key": key_json(made), "secret": secret })))
    }

    pub(crate) async fn revoke_key(&self, ask: &Ask, id: &str) -> Outcome {
        let here = self.need(ask).await?;
        let rows = self
            .db
            .run(vec![sql!("UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?1) WHERE id = ?2 AND player = ?3 RETURNING id", ask.now, id, &here.player)])
            .await?;
        if rows[0].is_empty() {
            return Err(Reason::NotFound.into());
        }
        self.keys_of(&here.player).await
    }

    /// For a person who lost a device: a key works on its own, so no sign-out and no removed passkey stops it.
    /// It stops running services, so it needs a fresh sign-in.
    pub(crate) async fn revoke_all_keys(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_account()?;
        here.needs_proof(ask.now)?;
        self.db.run(vec![sql!("UPDATE api_keys SET revoked_at = ?1 WHERE player = ?2 AND revoked_at IS NULL", ask.now, &here.player)]).await?;
        self.keys_of(&here.player).await
    }

    pub(crate) async fn usage(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        let days = match ask.query.iter().find(|(n, _)| n == "days").map(|(_, v)| v.parse::<i64>()) {
            None => 30,
            Some(Ok(n)) if (1..=30).contains(&n) => n,
            _ => return Err(Refusal::with(Reason::Input, "days: 1 to 30")),
        };
        let today = day::day(ask.now);
        let rows = self.db.run(vec![days_since(&here.player, today - days + 1)]).await?;
        let spent: i64 = rows[0].iter().filter(|r| r.num("day") == today).map(|r| r.num("spent")).sum();
        Ok(Answer::json(json!({
            "today": day::write(today),
            "spentRupees": spent as f64 / RUPEE,
            "accountCapRupees": self.caps.account as f64 / RUPEE,
            "days": rows[0].iter().map(day_json).collect::<Vec<_>>(),
        })))
    }

    /// The gate of `POST /v1/ear` for a call with a key. `worst` is the most that this call can cost, in micros.
    ///
    /// The three limits are looked at and the money is taken in one SQL statement, so calls at the same moment cannot
    /// pass a limit together.
    pub async fn open(&self, secret: &str, worst: i64, now: i64) -> Outcome<Pass> {
        if !well_formed(secret) {
            return Err(Reason::Key.into());
        }
        let (key, today, worst) = (hash(secret.as_bytes()), day::day(now), worst.max(0));
        let rows = self
            .db
            .run(vec![
                sql!("SELECT id FROM api_keys WHERE hash = ?1 AND revoked_at IS NULL", &key),
                sql!(
                    "INSERT INTO key_days (api_key, day, player) SELECT id, ?2, player FROM api_keys WHERE hash = ?1 AND revoked_at IS NULL
                     ON CONFLICT DO NOTHING",
                    &key, today
                ),
                sql!(
                    "UPDATE key_days SET held = held + ?3, calls = calls + 1
                     WHERE day = ?2 AND api_key = (SELECT id FROM api_keys WHERE hash = ?1 AND revoked_at IS NULL)
                     AND spent + held + ?3 <= (SELECT cap FROM api_keys WHERE hash = ?1)
                     AND ?3 + (SELECT SUM(d.spent + d.held) FROM key_days d WHERE d.day = ?2 AND d.player = key_days.player) <= ?4
                     AND ?3 + (SELECT SUM(d.spent + d.held) FROM key_days d WHERE d.day = ?2)
                            + (SELECT COALESCE(SUM(micros), 0) FROM key_totals WHERE day = ?2) <= ?5
                     RETURNING api_key",
                    &key, today, worst, self.caps.account, self.caps.all_keys
                ),
                sql!("UPDATE api_keys SET used_at = ?2 WHERE hash = ?1 AND revoked_at IS NULL", &key, now),
            ])
            .await?;
        let Some(known) = rows[0].first() else { return Err(Reason::Key.into()) };
        if rows[2].is_empty() {
            return Err(Refusal {
                reason: Reason::Budget,
                detail: Some("the limit of this key, of its account, or of all keys together. A new day starts at midnight in India.".into()),
                retry_after: Some(day::seconds_left(now)),
            });
        }
        Ok(Pass { key: known.str("id"), day: today, held: worst })
    }

    /// After the call: gives back what was taken and writes down what it cost. Call it also when the call failed.
    pub async fn close(&self, pass: Pass, audio_ms: i64, micros: i64) -> Outcome<()> {
        self.db
            .run(vec![sql!(
                "UPDATE key_days SET held = MAX(0, held - ?3), spent = spent + ?4, audio_ms = audio_ms + ?5 WHERE api_key = ?1 AND day = ?2",
                pass.key, pass.day, pass.held, micros.max(0), audio_ms.max(0)
            )])
            .await?;
        Ok(())
    }
}

/// Before an account is deleted: its spending of today and yesterday stays in the total, with no name.
pub(crate) fn keep_total(player: &str, now: i64) -> Sql {
    sql!(
        "INSERT INTO key_totals (day, micros) SELECT day, SUM(spent + held) FROM key_days WHERE player = ?1 AND day >= ?2 GROUP BY day
         ON CONFLICT DO UPDATE SET micros = micros + excluded.micros",
        player, day::day(now) - 1
    )
}

pub(crate) fn all_keys(player: &str) -> Sql {
    sql!("SELECT id, name, hint, cap, made_at, used_at, revoked_at FROM api_keys WHERE player = ?1 ORDER BY revoked_at IS NOT NULL, made_at DESC", player)
}

pub(crate) fn days_since(player: &str, day: i64) -> Sql {
    sql!("SELECT day, api_key, calls, audio_ms, spent FROM key_days WHERE player = ?1 AND day >= ?2 ORDER BY day DESC, api_key", player, day)
}

/// `Key` of the README. The hash of the key stays inside.
pub(crate) fn key_json(r: &Row) -> Value {
    json!({ "id": r.str("id"), "name": r.str("name"), "hint": r.str("hint"), "capRupees": r.num("cap") as f64 / RUPEE,
        "madeAt": r.num("made_at"), "usedAt": r.int("used_at"), "revokedAt": r.int("revoked_at") })
}

pub(crate) fn day_json(r: &Row) -> Value {
    json!({ "day": day::write(r.num("day")), "key": r.str("api_key"), "calls": r.num("calls"),
        "seconds": r.num("audio_ms") as f64 / 1000.0, "rupees": r.num("spent") as f64 / RUPEE })
}
