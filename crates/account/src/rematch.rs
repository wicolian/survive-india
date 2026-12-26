//! The rematch: does a beginner still have a sound the next day, in a sentence that is new to them? See docs/rematch.md.
//!
//! A friend with the link records three lines, practises one word, records three other lines, and comes back on the next day in
//! India for three more. People who speak Kannada listen blind. This file has the rules and the SQL; it knows nothing of
//! Cloudflare and nothing of Sarvam. Never write a code, a secret or a recording to a log.

use crate::day;
use crate::db::{Db, Row, Val};
use crate::desk::{hash, random, hex, token, Counts, Outcome, Reason, Refusal, DAY};
use crate::sql;
use base64::prelude::{Engine, BASE64_STANDARD};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::sync::OnceLock;

/// One code works for this many people. A person who deleted everything still counts.
const MOST_PEOPLE: i64 = 12;
/// 8 seconds of 16 kHz WAV, and a little room for the last block of the microphone.
pub const LONGEST: f32 = 8.5;
pub const LARGEST: usize = 44 + (LONGEST * 32_000.0) as usize;
/// The requests of one address, and of everybody, in one minute.
const A_MINUTE: (i64, i64) = (120, 600);
/// 1 February 2027, 00:00 in India. From here on nothing opens, and the daily clean-up deletes everything.
pub const ENDS: i64 = 1_801_420_200_000;
/// A clip that the ear did not answer for waits this long.
const EAR_WAITS: i64 = 5 * 60_000;
const EAR_TRIES: i64 = 12;
const ROUNDS: [&str; 3] = ["before", "after", "next_day"];

#[derive(Deserialize)]
struct Word {
    own: String,
    near: String,
}

#[derive(Deserialize)]
struct Line {
    word: String,
    /// Where the word is in the line.
    at: usize,
    text: String,
    roman: String,
    en: String,
    audio: String,
}

/// A computer voice that a judge hears between the people.
#[derive(Deserialize)]
struct Sample {
    id: String,
    word: String,
    truth: String,
    audio: String,
    cut: Option<[f64; 2]>,
}

#[derive(Deserialize)]
struct Lines {
    words: HashMap<String, Word>,
    sets: Vec<Vec<String>>,
    lines: HashMap<String, Line>,
    samples: Vec<Sample>,
}

fn lines() -> &'static Lines {
    static LINES: OnceLock<Lines> = OnceLock::new();
    LINES.get_or_init(|| serde_json::from_str(include_str!("../../../content/rematch/lines.json")).expect("content/rematch/lines.json"))
}

/// The lines of a round. The sets go round from person to person, so that no round has the easy lines for everybody.
fn set(place: i64, round: i64) -> &'static [String] {
    let sets = &lines().sets;
    &sets[(place + round).rem_euclid(sets.len() as i64) as usize]
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Join {
    code: String,
    adult: bool,
    keep: bool,
    public: bool,
    speaks: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Coached {
    picked: Option<bool>,
    tries: u32,
    hits: u32,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Says {
    Meant,
    Near,
    Neither,
    Unsure,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Said {
    item: String,
    says: Says,
}

/// What a request for a sound gets.
#[derive(Debug, PartialEq)]
pub enum Sound {
    Wav(Vec<u8>),
    /// A file of the site.
    File(&'static str),
}

/// A clip that the ear has not heard yet.
pub struct Waiting {
    pub id: String,
    pub text: &'static str,
    at: usize,
    pub wav: Vec<u8>,
}

struct Person {
    id: String,
    place: i64,
    public: bool,
    coached: bool,
    /// When each clip came, round by round.
    clips: [Vec<i64>; 3],
}

/// Where a person is.
#[derive(Clone, Copy, PartialEq)]
enum Step {
    Say(usize),
    Coach,
    /// Until this time.
    Wait(i64),
    Done,
}

impl Person {
    fn step(&self, now: i64) -> Step {
        let full = |round: usize| self.clips[round].len() >= set(self.place, round as i64).len();
        if !full(0) {
            return Step::Say(0);
        }
        if !self.coached {
            return Step::Coach;
        }
        if !full(1) {
            return Step::Say(1);
        }
        if full(2) {
            return Step::Done;
        }
        let last = self.clips[1].iter().copied().max().unwrap_or(now);
        let opens = day::midnight(last) + DAY;
        if now < opens { Step::Wait(opens) } else { Step::Say(2) }
    }

    fn next(&self, now: i64) -> Option<(usize, usize, &'static str)> {
        let Step::Say(round) = self.step(now) else { return None };
        let n = self.clips[round].len();
        Some((round, n, set(self.place, round as i64)[n].as_str()))
    }
}

/// One thing that a judge hears.
struct Item {
    name: String,
    clip: Option<String>,
    sample: Option<&'static Sample>,
    word: &'static str,
    cut: Option<Value>,
}

fn missing() -> Refusal {
    Reason::NotFound.into()
}

fn input(why: &str) -> Refusal {
    Refusal::with(Reason::Input, why)
}

pub struct Rematch<D> {
    db: D,
}

impl<D: Db> Rematch<D> {
    pub fn new(db: D) -> Rematch<D> {
        Rematch { db }
    }

    /// Before everything else. `address` is a hash.
    pub async fn knock(&self, address: &str, now: i64) -> Outcome<()> {
        if now >= ENDS {
            return Err(missing());
        }
        let counts = Counts::new("rematch", &[(address, A_MINUTE.0)], A_MINUTE.1, 60_000, now);
        let mut batch = counts.count();
        let steps = batch.len();
        batch.push(sql!("DELETE FROM limits WHERE ends_at < ?1", now));
        let rows = self.db.run(batch).await?;
        if counts.passed(&rows[..steps]) { Ok(()) } else { Err(counts.refusal(now)) }
    }

    async fn code(&self, code: &str, kind: &str) -> Outcome<Row> {
        let rows = self.db.run(vec![sql!("SELECT hash, name, joined, gone FROM rematch_codes WHERE hash = ?1 AND kind = ?2", hash(code.as_bytes()), kind)]).await?;
        rows.into_iter().flatten().next().ok_or_else(missing)
    }

    /// Does the invitation work, and is there a place?
    pub async fn invited(&self, code: &str) -> Outcome<Value> {
        let row = self.code(code, "friend").await?;
        if row.num("joined") >= MOST_PEOPLE { Err(Reason::Full.into()) } else { Ok(json!({ "ok": true })) }
    }

    /// A clear yes makes a person, and gives the secret that opens only their own things. It is not kept here.
    pub async fn join(&self, yes: Join, now: i64) -> Outcome<Value> {
        if !yes.adult || !yes.keep {
            return Err(input("adult and keep must be true"));
        }
        self.invited(&yes.code).await?;
        let (secret, id, code) = (token()?, hex(&random::<8>()?), hash(yes.code.as_bytes()));
        let rows = self
            .db
            .run(vec![
                sql!(
                    "INSERT INTO rematch_people (id, hash, code, place, speaks, public, made_at)
                     SELECT ?1, ?2, hash, joined, ?3, ?4, ?5 FROM rematch_codes WHERE hash = ?6 AND kind = 'friend' AND joined < ?7 RETURNING id",
                    &id, hash(secret.as_bytes()), yes.speaks, yes.public, now, &code, MOST_PEOPLE
                ),
                sql!("UPDATE rematch_codes SET joined = joined + 1 WHERE hash = ?1 AND EXISTS (SELECT 1 FROM rematch_people WHERE id = ?2)", &code, &id),
            ])
            .await?;
        if rows[0].is_empty() {
            return Err(Reason::Full.into());
        }
        let mut state = self.me(&secret, now).await?;
        state["secret"] = secret.into();
        Ok(state)
    }

    async fn person(&self, secret: &str) -> Outcome<Person> {
        let key = hash(secret.as_bytes());
        let rows = self
            .db
            .run(vec![
                sql!("SELECT id, place, public, coached_at FROM rematch_people WHERE hash = ?1", &key),
                sql!("SELECT c.round, c.at FROM rematch_clips c JOIN rematch_people p ON p.id = c.person WHERE p.hash = ?1", &key),
            ])
            .await?;
        let row = rows[0].first().ok_or_else(missing)?;
        let mut clips = [vec![], vec![], vec![]];
        for c in &rows[1] {
            clips[c.num("round") as usize].push(c.num("at"));
        }
        Ok(Person { id: row.str("id"), place: row.num("place"), public: row.num("public") == 1, coached: row.int("coached_at").is_some(), clips })
    }

    /// Where this person is, and the next line. What the ear thinks comes only when all three rounds are there.
    pub async fn me(&self, secret: &str, now: i64) -> Outcome<Value> {
        let person = self.person(secret).await?;
        self.state(&person, now).await
    }

    async fn state(&self, person: &Person, now: i64) -> Outcome<Value> {
        let mut out = json!({ "public": person.public, "until": ENDS });
        out["step"] = match person.step(now) {
            Step::Say(round) => ROUNDS[round].into(),
            Step::Coach => "coach".into(),
            Step::Wait(opens) => {
                out["opensAt"] = opens.into();
                "wait".into()
            }
            Step::Done => {
                out["clips"] = self.moments(person).await?;
                "done".into()
            }
        };
        if let Some((round, n, id)) = person.next(now) {
            let l = &lines().lines[id];
            out["n"] = n.into();
            out["of"] = set(person.place, round as i64).len().into();
            out["line"] = json!({ "id": id, "roman": l.roman, "en": l.en, "audio": l.audio });
        }
        Ok(out)
    }

    /// The person's own recordings, for the last screen.
    async fn moments(&self, person: &Person) -> Outcome<Value> {
        let rows = self.db.run(vec![sql!("SELECT id, round, line, ear FROM rematch_clips WHERE person = ?1 ORDER BY round, n", &person.id)]).await?;
        let one = |r: &Row| {
            let l = &lines().lines[&r.str("line")];
            json!({ "id": r.str("id"), "round": ROUNDS[r.num("round") as usize], "word": l.word, "roman": l.roman, "en": l.en, "ear": ear(r) })
        };
        Ok(rows[0].iter().map(one).collect())
    }

    /// Keeps a recording of the line that is asked now. The same line sent again, because the answer got lost, changes nothing.
    pub async fn add(&self, secret: &str, line: &str, wav: &[u8], now: i64) -> Outcome<Value> {
        if wav.len() > LARGEST {
            return Err(input("the recording is too long"));
        }
        let mut person = self.person(secret).await?;
        let Some((round, n, id)) = person.next(now).filter(|(_, _, id)| *id == line) else {
            let known = (0..3).any(|r| set(person.place, r).iter().take(person.clips[r as usize].len()).any(|l| l == line));
            return if known { self.state(&person, now).await } else { Err(input("this line is not asked now")) };
        };
        self.db
            .run(vec![sql!(
                // The person can be deleted while this runs.
                "INSERT INTO rematch_clips (id, person, round, n, line, at, sound) SELECT ?1, id, ?2, ?3, ?4, ?5, ?6 FROM rematch_people WHERE id = ?7
                 ON CONFLICT (person, round, n) DO NOTHING",
                hex(&random::<8>()?), round as i64, n as i64, id, now, BASE64_STANDARD.encode(wav), &person.id
            )])
            .await?;
        person.clips[round].push(now);
        self.state(&person, now).await
    }

    /// The coaching is over, also when it was left early.
    pub async fn coached(&self, secret: &str, c: Coached, now: i64) -> Outcome<Value> {
        let mut person = self.person(secret).await?;
        if person.step(now) == Step::Coach {
            let picked = c.picked.map(i64::from);
            let (tries, hits) = (i64::from(c.tries.min(99)), i64::from(c.hits.min(99)));
            self.db.run(vec![sql!("UPDATE rematch_people SET coached_at = ?1, picked = ?2, tries = ?3, hits = ?4 WHERE id = ?5", now, picked, tries, hits, &person.id)]).await?;
            person.coached = true;
        }
        self.state(&person, now).await
    }

    /// One of the person's own recordings.
    pub async fn sound(&self, secret: &str, clip: &str) -> Outcome<Sound> {
        let rows = self
            .db
            .run(vec![sql!("SELECT c.sound FROM rematch_clips c JOIN rematch_people p ON p.id = c.person WHERE c.id = ?1 AND p.hash = ?2", clip, hash(secret.as_bytes()))])
            .await?;
        wav(rows[0].first()).map(Sound::Wav)
    }

    /// Deletes the person, the recordings, what the ear said and what the judges said. Only a count stays.
    pub async fn delete(&self, secret: &str) -> Outcome<Value> {
        let key = hash(secret.as_bytes());
        let rows = self
            .db
            .run(vec![
                sql!("UPDATE rematch_codes SET gone = gone + 1 WHERE hash = (SELECT code FROM rematch_people WHERE hash = ?1)", &key),
                sql!("DELETE FROM rematch_people WHERE hash = ?1 RETURNING id", &key),
            ])
            .await?;
        if rows[1].is_empty() { Err(missing()) } else { Ok(json!({ "deleted": true })) }
    }

    /// Clips that wait for the ear. Each one is given out once, and again only when no answer came for some minutes.
    pub async fn waiting(&self, most: i64, now: i64) -> Outcome<Vec<Waiting>> {
        let rows = self
            .db
            .run(vec![sql!(
                "UPDATE rematch_clips SET ear_tries = ear_tries + 1, ear_at = ?1 WHERE id IN
                   (SELECT id FROM rematch_clips WHERE ear IS NULL AND ear_tries < ?2 AND (ear_at IS NULL OR ear_at < ?3) ORDER BY ear_at IS NOT NULL, at LIMIT ?4)
                 RETURNING id, line, sound",
                now, EAR_TRIES, now - EAR_WAITS, most
            )])
            .await?;
        rows[0]
            .iter()
            .map(|r| {
                let l = &lines().lines[&r.str("line")];
                Ok(Waiting { id: r.str("id"), text: &l.text, at: l.at, wav: wav(Some(r))? })
            })
            .collect()
    }

    /// Keeps what the ear says about the word of the clip. `report` is the answer of /v1/ear.
    pub async fn heard(&self, clip: &Waiting, report: &Value, rupees: f64) -> Outcome<()> {
        let word = &report["words"][clip.at];
        let ear = json!({
            "verdict": word["verdict"].as_str().unwrap_or("none"), "proof": word["proof"], "heard": word["heard"], "roman": word["heardRoman"], "line": report["heard"],
            "start": word["start"], "end": word["end"], "rupees": rupees,
        });
        self.note(&clip.id, &ear).await
    }

    /// The ear cannot use this recording, now or later.
    pub async fn no_use(&self, clip: &Waiting) -> Outcome<()> {
        self.note(&clip.id, &json!({ "verdict": "none" })).await
    }

    /// The money of the day is used up, or too many people ask. That was no try.
    pub async fn not_now(&self, clip: &Waiting) -> Outcome<()> {
        self.db.run(vec![sql!("UPDATE rematch_clips SET ear_tries = ear_tries - 1 WHERE id = ?1", &clip.id)]).await?;
        Ok(())
    }

    async fn note(&self, clip: &str, ear: &Value) -> Outcome<()> {
        self.db.run(vec![sql!("UPDATE rematch_clips SET ear = ?1 WHERE id = ?2", ear.to_string(), clip)]).await?;
        Ok(())
    }

    /// Everything for this judge, in the order of this judge. The names are hashes, so they say nothing about the clip.
    async fn items(&self, judge: &str) -> Outcome<Vec<Item>> {
        let rows = self.db.run(vec![sql!("SELECT id, line, ear FROM rematch_clips")]).await?;
        let mut all: Vec<(String, Item)> = vec![];
        let mut add = |id: &str, item: &dyn Fn(String) -> Item| {
            let order = hash(format!("{judge} order {id}").as_bytes());
            // About one in five comes a second time, in the second half.
            let twice = u8::from_str_radix(&order[2..4], 16).unwrap_or(255) < 51;
            for pass in 0..=i32::from(twice) {
                let place = if pass == 0 { order.clone() } else { late(&hash(format!("{judge} again {id}").as_bytes())) };
                all.push((place, item(hash(format!("{judge} item {pass} {id}").as_bytes())[..24].to_string())));
            }
        };
        for r in &rows[0] {
            let (id, l) = (r.str("id"), &lines().lines[&r.str("line")]);
            let ear = ear(r);
            let cut = ear["end"].as_f64().zip(ear["start"].as_f64()).filter(|(end, start)| end > start).map(|(end, start)| json!([start, end]));
            add(&id, &|name| Item { name, clip: Some(id.clone()), sample: None, word: &l.word, cut: cut.clone() });
        }
        for s in &lines().samples {
            add(&s.id, &|name| Item { name, clip: None, sample: Some(s), word: &s.word, cut: s.cut.map(|c| json!(c)) });
        }
        all.sort_by(|a, b| a.0.cmp(&b.0));
        Ok(all.into_iter().map(|(_, item)| item).collect())
    }

    /// The next clip for a judge: no person, no day, no score, and nothing about the ear.
    pub async fn judge(&self, code: &str) -> Outcome<Value> {
        let judge = self.code(code, "judge").await?.str("hash");
        let items = self.items(&judge).await?;
        let rows = self.db.run(vec![sql!("SELECT item FROM rematch_says WHERE judge = ?1", &judge)]).await?;
        let said: Vec<String> = rows[0].iter().map(|r| r.str("item")).collect();
        let next = items.iter().find(|i| !said.contains(&i.name));
        let done = items.iter().filter(|i| said.contains(&i.name)).count();
        Ok(json!({ "done": done, "of": items.len(), "item": next.map(|i| json!({ "id": i.name, "word": i.word, "cut": i.cut })) }))
    }

    pub async fn judge_sound(&self, code: &str, item: &str) -> Outcome<Sound> {
        let judge = self.code(code, "judge").await?.str("hash");
        let item = self.items(&judge).await?.into_iter().find(|i| i.name == item).ok_or_else(missing)?;
        match (item.clip, item.sample) {
            (Some(id), _) => wav(self.db.run(vec![sql!("SELECT sound FROM rematch_clips WHERE id = ?1", id)]).await?[0].first()).map(Sound::Wav),
            (_, Some(sample)) => Ok(Sound::File(&sample.audio)),
            _ => Err(missing()),
        }
    }

    /// An answer. The same clip again takes the place of the first answer: a thumb slips.
    pub async fn say(&self, code: &str, said: Said, now: i64) -> Outcome<Value> {
        let judge = self.code(code, "judge").await?.str("hash");
        let item = self.items(&judge).await?.into_iter().find(|i| i.name == said.item).ok_or_else(missing)?;
        let says = json!(said.says);
        self.db
            .run(vec![sql!(
                "INSERT INTO rematch_says (judge, item, clip, sample, says, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT (judge, item) DO UPDATE SET says = excluded.says, at = excluded.at",
                &judge, &item.name, item.clip, item.sample.map(|s| s.id.as_str()), says.as_str().unwrap_or_default(), now
            )])
            .await?;
        self.judge(code).await
    }

    /// Everything for us, with the ear and each judge apart. People have a number and nothing else. Nobody is left out: also a
    /// person who stopped in the middle is in the list, and `gone` counts those who deleted everything.
    pub async fn result(&self, code: &str, now: i64) -> Outcome<Value> {
        self.code(code, "result").await?;
        let rows = self
            .db
            .run(vec![
                sql!("SELECT hash, name, joined, gone FROM rematch_codes WHERE kind = 'friend' ORDER BY made_at"),
                sql!("SELECT id, place, speaks, public, made_at, picked, tries, hits, coached_at FROM rematch_people ORDER BY made_at, id"),
                sql!("SELECT id, person, round, line, at, ear FROM rematch_clips ORDER BY round, n"),
                sql!("SELECT c.name, s.item, s.clip, s.sample, s.says FROM rematch_says s JOIN rematch_codes c ON c.hash = s.judge ORDER BY c.name, s.at"),
            ])
            .await?;
        let mut judged: BTreeMap<String, BTreeMap<String, Vec<String>>> = BTreeMap::new();
        for r in &rows[3] {
            let what = r.text("clip").or_else(|| r.text("sample")).unwrap_or_default();
            judged.entry(what).or_default().entry(r.str("name")).or_default().push(r.str("says"));
        }
        let person = |(i, p): (usize, &Row)| {
            let mine: Vec<&Row> = rows[2].iter().filter(|c| c.str("person") == p.str("id")).collect();
            let clip = |c: &&Row| {
                let l = &lines().lines[&c.str("line")];
                json!({ "round": ROUNDS[c.num("round") as usize], "line": c.str("line"), "text": l.text, "word": l.word, "at": c.num("at"), "ear": ear(c), "judges": judged.get(&c.str("id")) })
            };
            let last = |round: i64| mine.iter().filter(|c| c.num("round") == round).map(|c| c.num("at")).max();
            let first = |round: i64| mine.iter().filter(|c| c.num("round") == round).map(|c| c.num("at")).min();
            json!({
                "person": i + 1, "speaksOneWithTheHardL": p.num("speaks") == 1, "public": p.num("public") == 1, "joinedAt": p.num("made_at"),
                "coaching": { "done": p.int("coached_at").is_some(), "pickedRight": p.int("picked").map(|n| n == 1), "tries": p.int("tries"), "heardRight": p.int("hits") },
                "cameBack": first(2).is_some(), "hoursBetween": last(1).zip(first(2)).map(|(a, b)| ((b - a) as f64 / 360_000.0).round() / 10.0),
                "clips": mine.iter().map(clip).collect::<Vec<_>>(),
            })
        };
        let words: BTreeMap<&String, Value> = lines().words.iter().map(|(id, w)| (id, json!({ "meant": w.own, "near": w.near }))).collect();
        Ok(json!({
            "madeAt": now, "words": words,
            "links": rows[0].iter().map(|c| json!({ "name": c.str("name"), "joined": c.num("joined"), "deletedAll": c.num("gone") })).collect::<Vec<_>>(),
            "people": rows[1].iter().enumerate().map(person).collect::<Vec<_>>(),
            "samples": lines().samples.iter().map(|s| json!({ "sample": s.id, "truth": s.truth, "judges": judged.get(&s.id) })).collect::<Vec<_>>(),
        }))
    }

    /// Every day: after the last day nothing of the test stays.
    pub async fn clean(&self, now: i64) -> Outcome<()> {
        if now >= ENDS {
            // The rest hangs on the codes and goes with them.
            self.db.run(vec![sql!("DELETE FROM rematch_says"), sql!("DELETE FROM rematch_clips"), sql!("DELETE FROM rematch_people"), sql!("DELETE FROM rematch_codes")]).await?;
        }
        Ok(())
    }
}

/// The same hash, moved to the second half of the order.
fn late(order: &str) -> String {
    format!("{:x}{}", 8 | u8::from_str_radix(&order[..1], 16).unwrap_or(0), &order[1..])
}

/// `null` when the ear has not heard it yet.
fn ear(row: &Row) -> Value {
    row.text("ear").and_then(|e| serde_json::from_str(&e).ok()).unwrap_or(Value::Null)
}

fn wav(row: Option<&Row>) -> Outcome<Vec<u8>> {
    let Some(Val::Text(sound)) = row.and_then(|r| r.0.get("sound")) else { return Err(missing()) };
    BASE64_STANDARD.decode(sound).map_err(|e| Refusal::with(Reason::Server, format!("a recording is broken: {e}")))
}
