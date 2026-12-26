//! Guests, passkeys, sessions, export and delete.

use crate::db::{Db, Row};
use crate::desk::*;
use crate::passkey::{self, b64, unb64, Passkey, Registration, SignIn, ALGORITHMS};
use crate::sql;
use serde::Deserialize;
use serde_json::{json, Value};

/// How long a person has for the prompt of the device.
const CEREMONY: i64 = 5 * 60_000;
const MOST_PASSKEYS: i64 = 10;

#[derive(Deserialize, Default)]
struct Again {
    #[serde(default)]
    again: bool,
}

#[derive(Deserialize, Default)]
struct Everywhere {
    #[serde(default)]
    everywhere: bool,
}

fn nobody() -> Answer {
    Answer::json(json!({ "v": 1, "who": "nobody" }))
}

impl<D: Db> Desk<D> {
    pub(crate) async fn me(&self, ask: &Ask) -> Outcome {
        match self.who(ask).await? {
            Some(here) => Ok(Answer::json(self.about(&here, ask.now).await?)),
            None => Ok(nobody()),
        }
    }

    /// `Me` of the README.
    async fn about(&self, here: &Here, now: i64) -> Outcome<Value> {
        let mut me = json!({ "v": 1, "who": if here.guest { "guest" } else { "account" }, "since": here.since });
        if let Some(name) = &here.name {
            me["name"] = name.as_str().into();
        }
        if !here.guest {
            let rows = self
                .db
                .run(vec![sql!("SELECT id, made_at, used_at, synced FROM passkeys WHERE player = ?1 ORDER BY made_at", &here.player)])
                .await?;
            let one = |r: &Row| json!({ "id": r.str("id"), "addedAt": r.num("made_at"), "usedAt": r.num("used_at"), "synced": r.num("synced") == 1 });
            me["passkeys"] = rows[0].iter().map(one).collect();
            if now < here.fresh_until() {
                me["freshUntil"] = here.fresh_until().into();
            }
        }
        Ok(me)
    }

    /// `Me` after a sign-in: the new cookie is not in the request yet.
    async fn welcome(&self, ask: &Ask, token: &str) -> Outcome {
        let with_cookie = Ask { cookies: Some(session_cookie(token)), ..ask.clone() };
        Ok(self.me(&with_cookie).await?.cookie(session_cookie(token)))
    }

    pub(crate) async fn guest(&self, ask: &Ask) -> Outcome {
        if let Some(here) = self.who(ask).await? {
            return Ok(Answer::json(self.about(&here, ask.now).await?));
        }
        self.limit("guest", &ask.address, (60, 10_000), HOUR, ask.now).await?;
        let (player, token) = (b64(&random::<16>()?), token()?);
        let mut batch = self.sweep(ask.now);
        batch.push(sql!("INSERT INTO players (id, made_at, seen_at) VALUES (?1, ?2, ?2)", &player, ask.now));
        batch.push(sql!("INSERT INTO sessions (hash, player, made_at, seen_at) VALUES (?1, ?2, ?3, ?3)", hash(token.as_bytes()), &player, ask.now));
        self.db.run(batch).await?;
        self.welcome(ask, &token).await
    }

    pub(crate) async fn rename(&self, ask: &Ask) -> Outcome {
        let mut here = self.need(ask).await?;
        let body: Value = read(ask)?;
        here.name = match body.get("name") {
            Some(Value::Null) => None,
            Some(Value::String(name)) => Some(line("name", name, 40)?),
            _ => return Err(Refusal::with(Reason::Input, "send { name }, a text or null")),
        };
        self.db.run(vec![sql!("UPDATE players SET name = ?1 WHERE id = ?2", here.name.clone(), &here.player)]).await?;
        Ok(Answer::json(self.about(&here, ask.now).await?))
    }

    /// Makes a challenge and stores its hash with the browser that asked.
    async fn challenge(&self, ask: &Ask, kind: &str, player: Option<&str>) -> Outcome<(String, String)> {
        self.limit("ceremony", &ask.address, (60, 10_000), HOUR, ask.now).await?;
        let (challenge, asker) = (random::<32>()?, token()?);
        let mut batch = self.sweep(ask.now);
        batch.push(sql!(
            "INSERT INTO challenges (hash, asker, kind, player, ends_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            hash(&challenge), hash(asker.as_bytes()), kind, player, ask.now + CEREMONY
        ));
        self.db.run(batch).await?;
        Ok((b64(&challenge), asker_cookie(&asker)))
    }

    /// Finds the open request that an answer belongs to, and closes it in the same step, so it works once.
    /// Gives the challenge and the player that it was made for.
    async fn spend(&self, ask: &Ask, kind: &str, client_data: &str) -> Outcome<(Vec<u8>, Option<String>)> {
        let challenge = passkey::challenge_in(client_data)?;
        let asker = asker(ask).ok_or(Reason::Challenge)?;
        let rows = self
            .db
            .run(vec![sql!(
                "DELETE FROM challenges WHERE hash = ?1 AND asker = ?2 AND kind = ?3 RETURNING player, ends_at",
                hash(&challenge), asker, kind
            )])
            .await?;
        let row = rows[0].first().ok_or(Reason::Challenge)?;
        if row.num("ends_at") <= ask.now {
            return Err(Reason::Expired.into());
        }
        Ok((challenge, row.text("player")))
    }

    async fn passkeys(&self, player: &str) -> Outcome<Vec<Value>> {
        let rows = self.db.run(vec![sql!("SELECT id, transports FROM passkeys WHERE player = ?1", player)]).await?;
        let one = |r: &Row| {
            let transports: Value = serde_json::from_str(&r.str("transports")).unwrap_or(json!([]));
            json!({ "type": "public-key", "id": r.str("id"), "transports": transports })
        };
        Ok(rows[0].iter().map(one).collect())
    }

    pub(crate) async fn create_begin(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_proof(ask.now)?;
        let known = self.passkeys(&here.player).await?;
        if known.len() as i64 >= MOST_PASSKEYS {
            return Err(Reason::Full.into());
        }
        let (challenge, cookie) = self.challenge(ask, "create", Some(&here.player)).await?;
        // The list of passkeys on a phone shows this name. The end of it tells two players apart.
        let name = here.name.clone().unwrap_or_else(|| format!("Player {}", hash(here.player.as_bytes())[..4].to_uppercase()));
        let algorithms: Vec<Value> = ALGORITHMS.iter().map(|a| json!({ "type": "public-key", "alg": a })).collect();
        Ok(Answer::json(json!({ "publicKey": {
            "rp": { "id": self.site.rp_id, "name": "Survive India" },
            "user": { "id": here.player, "name": name, "displayName": name },
            "challenge": challenge,
            "pubKeyCredParams": algorithms,
            "timeout": CEREMONY,
            "excludeCredentials": known,
            "authenticatorSelection": { "residentKey": "required", "requireResidentKey": true, "userVerification": "required" },
            "attestation": "none",
        }}))
        .cookie(cookie))
    }

    pub(crate) async fn create_finish(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_proof(ask.now)?;
        let answer: Registration = read(ask)?;
        let (challenge, player) = self.spend(ask, "create", &answer.response.client_data).await?;
        if player.as_deref() != Some(&here.player) {
            return Err(Reason::Challenge.into());
        }
        let made = passkey::register(&self.site, &challenge, &answer)?;
        if here.guest {
            self.limit("account", &ask.address, (100, 5_000), DAY, ask.now).await?;
        }
        let ways = ["usb", "nfc", "ble", "smart-card", "hybrid", "internal"];
        let transports: Vec<&String> = answer.response.transports.iter().filter(|t| ways.contains(&t.as_str())).take(ways.len()).collect();
        let token = token()?;
        // One step. When the id is known already, or the list is full, the first statement adds nothing, and then the others do nothing.
        let rows = self
            .db
            .run(vec![
                sql!(
                    "INSERT INTO passkeys (id, player, public_key, uses, can_sync, synced, transports, made_at, used_at)
                     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8 WHERE (SELECT COUNT(*) FROM passkeys WHERE player = ?2) < ?9
                     ON CONFLICT DO NOTHING RETURNING id",
                    &made.id, &here.player, b64(&made.key), i64::from(made.count), made.can_sync, made.synced,
                    json!(transports).to_string(), ask.now, MOST_PASSKEYS
                ),
                sql!(
                    "UPDATE players SET saved_at = COALESCE(saved_at, ?1) WHERE id = ?2 AND EXISTS (SELECT 1 FROM passkeys WHERE id = ?3 AND player = ?2)",
                    ask.now, &here.player, &made.id
                ),
                sql!(
                    "INSERT INTO sessions (hash, player, made_at, seen_at, proved_at)
                     SELECT ?1, ?2, ?3, ?3, ?3 WHERE EXISTS (SELECT 1 FROM passkeys WHERE id = ?4 AND player = ?2)",
                    hash(token.as_bytes()), &here.player, ask.now, &made.id
                ),
                sql!("DELETE FROM sessions WHERE hash = ?1 AND EXISTS (SELECT 1 FROM sessions WHERE hash = ?2)", &here.session, hash(token.as_bytes())),
            ])
            .await?;
        if rows[0].is_empty() {
            return Err(Refusal::with(Reason::Passkey, "this passkey is registered already"));
        }
        self.welcome(ask, &token).await
    }

    pub(crate) async fn remove_passkey(&self, ask: &Ask, id: &str) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_account()?;
        here.needs_proof(ask.now)?;
        let rows = self
            .db
            .run(vec![
                sql!("SELECT id FROM passkeys WHERE player = ?1", &here.player),
                sql!("DELETE FROM passkeys WHERE id = ?1 AND player = ?2 AND (SELECT COUNT(*) FROM passkeys WHERE player = ?2) > 1", id, &here.player),
                // A lost phone is the usual reason, so whoever is signed in elsewhere is out too.
                sql!(
                    "DELETE FROM sessions WHERE player = ?1 AND hash <> ?2 AND NOT EXISTS (SELECT 1 FROM passkeys WHERE id = ?3 AND player = ?1)",
                    &here.player, &here.session, id
                ),
            ])
            .await?;
        if !rows[0].iter().any(|r| r.str("id") == id) {
            return Err(Reason::NotFound.into());
        }
        if rows[0].len() == 1 {
            return Err(Refusal::with(Reason::Input, "the last passkey stays, or nobody could open this account"));
        }
        Ok(Answer::json(self.about(&here, ask.now).await?))
    }

    pub(crate) async fn sign_in_begin(&self, ask: &Ask) -> Outcome {
        let Again { again } = read_or_default(ask)?;
        let (player, allowed) = if again {
            let here = self.need(ask).await?;
            here.needs_account()?;
            let allowed = self.passkeys(&here.player).await?;
            (Some(here.player), allowed)
        } else {
            // An empty list: the device shows the passkeys that it has for us.
            (None, vec![])
        };
        let (challenge, cookie) = self.challenge(ask, "get", player.as_deref()).await?;
        Ok(Answer::json(json!({ "publicKey": {
            "challenge": challenge,
            "timeout": CEREMONY,
            "rpId": self.site.rp_id,
            "allowCredentials": allowed,
            "userVerification": "required",
        }}))
        .cookie(cookie))
    }

    pub(crate) async fn sign_in_finish(&self, ask: &Ask) -> Outcome {
        self.limit("signin", &ask.address, (60, 10_000), HOUR, ask.now).await?;
        let answer: SignIn = read(ask)?;
        let (challenge, only) = self.spend(ask, "get", &answer.response.client_data).await?;
        let rows = self
            .db
            .run(vec![sql!("SELECT player, public_key, uses, can_sync, synced FROM passkeys WHERE id = ?1", &answer.id)])
            .await?;
        let row = rows[0].first().ok_or(Reason::UnknownPasskey)?;
        let player = row.str("player");
        if only.is_some_and(|p| p != player) {
            return Err(Refusal::with(Reason::Passkey, "this passkey belongs to another account"));
        }
        let known = Passkey {
            id: answer.id.clone(),
            key: unb64(&row.str("public_key"))?,
            count: row.num("uses") as u32,
            can_sync: row.num("can_sync") == 1,
            synced: row.num("synced") == 1,
        };
        let now_known = passkey::sign_in(&self.site, &challenge, &known, &unb64(&player)?, &answer)?;
        // The old counter is a condition, so of two answers at the same moment only one can pass.
        let rows = self
            .db
            .run(vec![sql!(
                "UPDATE passkeys SET uses = ?1, synced = ?2, used_at = ?3 WHERE id = ?4 AND uses = ?5 RETURNING id",
                i64::from(now_known.count), now_known.synced, ask.now, &known.id, i64::from(known.count)
            )])
            .await?;
        if rows[0].is_empty() {
            return Err(Reason::Cloned.into());
        }

        let before = self.who(ask).await?;
        let token = token()?;
        let mut batch = vec![sql!(
            "INSERT INTO sessions (hash, player, made_at, seen_at, proved_at) VALUES (?1, ?2, ?3, ?3, ?3)",
            hash(token.as_bytes()), &player, ask.now
        )];
        let mut merged = false;
        match before {
            // A person who played as a guest on this device first: that play is theirs too.
            Some(Here { player: guest, guest: true, .. }) => {
                let rows = self
                    .db
                    .run(vec![sql!("SELECT EXISTS (SELECT 1 FROM plays WHERE player = ?1) OR EXISTS (SELECT 1 FROM slips WHERE player = ?1) AS any", &guest)])
                    .await?;
                merged = rows[0].first().is_some_and(|r| r.num("any") == 1);
                batch.extend(crate::progress::merge(&guest, &player, self.has_practice().await?));
                batch.push(sql!("DELETE FROM players WHERE id = ?1 AND saved_at IS NULL", guest));
            }
            Some(here) => batch.push(sql!("DELETE FROM sessions WHERE hash = ?1", here.session)),
            None => {}
        }
        self.db.run(batch).await?;
        let mut me = self.welcome(ask, &token).await?;
        if merged {
            me.body["merged"] = true.into();
        }
        Ok(me)
    }

    pub(crate) async fn sign_out(&self, ask: &Ask) -> Outcome {
        let Everywhere { everywhere } = read_or_default(ask)?;
        if let Some(here) = self.who(ask).await? {
            let end = if here.guest {
                // Without its cookie nobody can reach a guest again, so nothing is left behind.
                sql!("DELETE FROM players WHERE id = ?1 AND saved_at IS NULL", here.player)
            } else if everywhere {
                sql!("DELETE FROM sessions WHERE player = ?1", here.player)
            } else {
                sql!("DELETE FROM sessions WHERE hash = ?1", here.session)
            };
            self.db.run(vec![end]).await?;
        }
        Ok(nobody().cookie(no_session_cookie()))
    }

    pub(crate) async fn delete(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_proof(ask.now)?;
        self.db
            .run(vec![
                crate::keys::keep_total(&here.player, ask.now),
                // Every other table follows: ON DELETE CASCADE.
                sql!("DELETE FROM players WHERE id = ?1", here.player),
            ])
            .await?;
        Ok(nobody().cookie(no_session_cookie()))
    }

    pub(crate) async fn export(&self, ask: &Ask) -> Outcome {
        let here = self.need(ask).await?;
        here.needs_proof(ask.now)?;
        let rows = self
            .db
            .run(vec![
                sql!("SELECT id, public_key, uses, synced, transports, made_at, used_at FROM passkeys WHERE player = ?1", &here.player),
                sql!("SELECT made_at, seen_at, proved_at FROM sessions WHERE player = ?1", &here.player),
                sql!("SELECT id, at, day, city, scene, won, paid, fair, outsider, local FROM plays WHERE player = ?1 ORDER BY at", &here.player),
                crate::progress::all_slips(&here.player),
                crate::keys::all_keys(&here.player),
                crate::keys::days_since(&here.player, 0),
                sql!("SELECT * FROM players WHERE id = ?1", &here.player),
            ])
            .await?;
        let passkey = |r: &Row| {
            json!({ "id": r.str("id"), "publicKey": r.str("public_key"), "counter": r.num("uses"), "synced": r.num("synced") == 1,
                "transports": serde_json::from_str::<Value>(&r.str("transports")).unwrap_or_default(), "addedAt": r.num("made_at"), "usedAt": r.num("used_at") })
        };
        let session = |r: &Row| json!({ "startedAt": r.num("made_at"), "seenAt": r.num("seen_at"), "passkeyUsedAt": r.int("proved_at") });
        let play = |r: &Row| {
            json!({ "id": r.str("id"), "at": r.num("at"), "day": crate::day::write(r.num("day")), "city": r.str("city"), "scene": r.str("scene"),
                "won": r.num("won") == 1, "paid": r.int("paid"), "fair": r.int("fair"), "outsider": r.int("outsider"), "local": r.int("local") })
        };
        let mut answer = Answer::json(json!({
            "v": 1,
            "about": "Everything that Survive India holds about this player. Times are milliseconds since 1970. No sound is kept.",
            "exportedAt": ask.now,
            "player": { "id": here.player, "name": here.name, "since": here.since, "guest": here.guest },
            "passkeys": rows[0].iter().map(passkey).collect::<Vec<_>>(),
            "sessions": rows[1].iter().map(session).collect::<Vec<_>>(),
            "plays": rows[2].iter().map(play).collect::<Vec<_>>(),
            "slips": rows[3].iter().map(crate::progress::slip_json).collect::<Vec<_>>(),
            "keys": rows[4].iter().map(crate::keys::key_json).collect::<Vec<_>>(),
            "usage": rows[5].iter().map(crate::keys::day_json).collect::<Vec<_>>(),
        }));
        if let Some(day) = rows[6].first().and_then(|r| r.int("skipped_day")) {
            answer.body["skippedDay"] = crate::day::write(day).into();
        }
        answer.file = Some("survive-india-my-data.json");
        Ok(answer)
    }
}
