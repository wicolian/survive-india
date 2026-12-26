mod common;
use account::db::{Db, Val};
use account::desk::Refusal;
use account::rematch::{Rematch, Sound};
use account::sql;
use common::street::*;
use serde_json::{json, Value};

/// The database has only the SHA-256 of a code. crates/edge/rematch.py makes the same hash.
const CODES: [(&str, &str, &str); 3] = [
    ("friend", FRIENDS, "17e6751bad3398fcb78c850b1db453154812c1cb84c3de79e3e1de9383d08c0e"),
    ("judge", JUDGE, "62dfbd34fb0531117d341dea8a4e976b2b1b9d9df74351a11fdb8d8c61c1423d"),
    ("result", RESULT, "ab8819a634c672e92ff273b5287bcee0c832ea8b04b12db326232a4b1649384c"),
];
const FRIENDS: &str = "a code for friends";
const JUDGE: &str = "a code for a judge";
const RESULT: &str = "a code for the result";
/// 26 Dec 2026, 00:00 in India.
const MIDNIGHT: i64 = EVENING + 2 * HOUR + 30 * MINUTE;

fn street() -> (Rematch<Sqlite>, Sqlite) {
    let db = Sqlite::new();
    db.add_rematch();
    for (kind, _, hash) in CODES {
        now(db.run(vec![sql!("INSERT INTO rematch_codes (hash, kind, name, made_at) VALUES (?1, ?2, ?2, 0)", hash, kind)])).unwrap();
    }
    (Rematch::new(db.clone()), db)
}

fn of<T: serde::de::DeserializeOwned>(v: Value) -> T {
    serde_json::from_value(v).unwrap()
}

fn join(r: &Rematch<Sqlite>, code: &str) -> Result<Value, Refusal> {
    now(r.join(of(json!({ "code": code, "adult": true, "keep": true, "public": false, "speaks": false })), EVENING))
}

/// Sends every line of the round that is open. Each recording is the name of the person and the line.
fn round(r: &Rematch<Sqlite>, who: &str, secret: &str, at: i64) -> Value {
    let mut state = now(r.me(secret, at)).unwrap();
    let step = state["step"].clone();
    while state["step"] == step && state["line"].is_object() {
        let line = state["line"]["id"].as_str().unwrap().to_string();
        state = now(r.add(secret, &line, format!("{who} {line}").as_bytes(), at)).unwrap();
    }
    state
}

/// A new person who did the whole first day.
fn today(r: &Rematch<Sqlite>, who: &str) -> String {
    let secret = join(r, FRIENDS).unwrap()["secret"].as_str().unwrap().to_string();
    assert_eq!(round(r, who, &secret, EVENING)["step"], "coach");
    now(r.coached(&secret, of(json!({ "picked": true, "tries": 1, "hits": 1 })), EVENING)).unwrap();
    assert_eq!(round(r, who, &secret, EVENING)["step"], "wait");
    secret
}

fn clips(r: &Rematch<Sqlite>, secret: &str) -> Vec<Value> {
    now(r.me(secret, MIDNIGHT)).unwrap()["clips"].as_array().unwrap().clone()
}

fn status<T>(out: Result<T, Refusal>) -> u16 {
    out.err().map_or(200, |e| e.status())
}

#[test]
fn a_wrong_code_opens_nothing() {
    let (r, _) = street();
    let secret = today(&r, "ana");
    // Also a real code opens only its own door.
    for wrong in ["", "wrong", JUDGE, RESULT, &secret] {
        assert_eq!(status(now(r.invited(wrong))), 404, "{wrong}");
        assert_eq!(status(join(&r, wrong)), 404, "{wrong}");
    }
    for wrong in ["", "wrong", FRIENDS, RESULT, &secret] {
        assert_eq!(status(now(r.judge(wrong))), 404, "{wrong}");
    }
    for wrong in ["", "wrong", FRIENDS, JUDGE, &secret] {
        assert_eq!(status(now(r.result(wrong, EVENING))), 404, "{wrong}");
        assert_eq!(status(now(r.me(wrong, EVENING))), if wrong == secret { 200 } else { 404 }, "{wrong}");
    }
    // Twelve people, and then the link is full.
    let joined = (0..20).filter(|_| join(&r, FRIENDS).is_ok()).count();
    assert_eq!(joined, 11);
}

#[test]
fn a_person_opens_only_their_own_recordings() {
    let (r, _) = street();
    let (ana, bo) = (today(&r, "ana"), today(&r, "bo"));
    round(&r, "ana", &ana, MIDNIGHT);
    round(&r, "bo", &bo, MIDNIGHT);
    let (of_ana, of_bo) = (clips(&r, &ana), clips(&r, &bo));
    assert_eq!((of_ana.len(), of_bo.len()), (9, 9));
    for clip in &of_ana {
        let id = clip["id"].as_str().unwrap();
        let Ok(Sound::Wav(sound)) = now(r.sound(&ana, id)) else { panic!("no sound") };
        assert!(sound.starts_with(b"ana "));
        for other in [&bo, FRIENDS, JUDGE, ""] {
            assert_eq!(status(now(r.sound(other, id))), 404);
        }
    }
}

#[test]
fn the_next_day_is_closed_until_midnight_in_india_and_has_new_sentences() {
    let (r, _) = street();
    let secret = join(&r, FRIENDS).unwrap()["secret"].as_str().unwrap().to_string();
    round(&r, "ana", &secret, EVENING);
    now(r.coached(&secret, of(json!({ "picked": null, "tries": 0, "hits": 0 })), EVENING)).unwrap();
    assert_eq!(round(&r, "ana", &secret, EVENING)["opensAt"], MIDNIGHT);
    let early = now(r.me(&secret, MIDNIGHT - 1)).unwrap();
    assert_eq!(early["step"], "wait");
    assert!(early["line"].is_null());
    for line in ["look", "small", "like", "next", "far", "how-far", "whose-stool", "new-stool", "that-stool"] {
        let _ = now(r.add(&secret, line, b"too early", MIDNIGHT - 1));
    }
    assert_eq!(now(r.me(&secret, MIDNIGHT)).unwrap()["step"], "next_day");
    assert_eq!(round(&r, "ana", &secret, MIDNIGHT)["step"], "done");
    let clips = clips(&r, &secret);
    let mut lines: Vec<_> = clips.iter().map(|c| c["roman"].as_str().unwrap()).collect();
    lines.sort();
    lines.dedup();
    assert_eq!(lines.len(), 9, "a sentence came twice");
    let Ok(Sound::Wav(last)) = now(r.sound(&secret, clips[8]["id"].as_str().unwrap())) else { panic!("no sound") };
    assert!(last.starts_with(b"ana "));
}

#[test]
fn a_judge_hears_every_recording_and_never_learns_whose_it_is_or_when() {
    let (r, _) = street();
    let (ana, bo) = (today(&r, "ana"), today(&r, "bo"));
    round(&r, "ana", &ana, MIDNIGHT);
    round(&r, "bo", &bo, MIDNIGHT);
    for clip in now(r.waiting(99, MIDNIGHT)).unwrap() {
        now(r.heard(&clip, &json!({ "words": [{ "verdict": "ok" }, { "verdict": "ok" }, { "verdict": "ok" }] }), 0.1)).unwrap();
    }
    let own: Vec<_> = clips(&r, &ana).into_iter().chain(clips(&r, &bo)).map(|c| c["id"].as_str().unwrap().to_string()).collect();
    let (mut heard, mut state) = (vec![], now(r.judge(JUDGE)).unwrap());
    while let Some(item) = state["item"].as_object() {
        let mut keys: Vec<_> = item.keys().map(String::as_str).collect();
        keys.sort();
        assert_eq!(keys, ["cut", "id", "word"], "a judge gets nothing else");
        let id = item["id"].as_str().unwrap().to_string();
        assert!(!own.contains(&id), "the name of a clip must not lead to the person");
        if let Sound::Wav(sound) = now(r.judge_sound(JUDGE, &id)).unwrap() {
            heard.push(String::from_utf8(sound).unwrap());
        }
        state = now(r.say(JUDGE, of(json!({ "item": id, "says": "meant" })), MIDNIGHT)).unwrap();
        let mut keys: Vec<_> = state.as_object().unwrap().keys().map(String::as_str).collect();
        keys.sort();
        assert_eq!(keys, ["done", "item", "of"]);
    }
    let sent = heard.clone();
    heard.sort();
    heard.dedup();
    assert_eq!(heard.len(), 18, "every recording is asked");
    // Not person by person: Ana's and Bo's come mixed.
    let turns = sent.windows(2).filter(|w| w[0][..2] != w[1][..2]).count();
    assert!(turns > 3, "{sent:?}");
    // And all of it is in the result.
    let result = now(r.result(RESULT, MIDNIGHT)).unwrap();
    for person in result["people"].as_array().unwrap() {
        assert!(person["clips"].as_array().unwrap().iter().all(|c| c["judges"]["judge"][0] == "meant" && c["ear"]["verdict"] == "ok"));
    }
}

#[test]
fn delete_deletes_the_recordings_and_what_was_said_about_them() {
    let (r, db) = street();
    let (ana, bo) = (today(&r, "ana"), today(&r, "bo"));
    let mut state = now(r.judge(JUDGE)).unwrap();
    while let Some(id) = state["item"]["id"].as_str().map(String::from) {
        state = now(r.say(JUDGE, of(json!({ "item": id, "says": "near" })), EVENING)).unwrap();
    }
    let count = |what: &'static str| {
        let rows = now(db.run(vec![account::db::Sql(what, Vec::<Val>::new())])).unwrap();
        rows[0][0].num("n")
    };
    let before = count("SELECT COUNT(DISTINCT clip) AS n FROM rematch_says");
    now(r.delete(&ana)).unwrap();
    assert_eq!(status(now(r.me(&ana, EVENING))), 404);
    assert_eq!(count("SELECT COUNT(*) AS n FROM rematch_people"), 1);
    assert_eq!(count("SELECT COUNT(*) AS n FROM rematch_clips"), 6);
    assert_eq!((before, count("SELECT COUNT(DISTINCT clip) AS n FROM rematch_says")), (12, 6));
    // The other person keeps everything, and the result says that somebody left.
    assert_eq!(now(r.me(&bo, EVENING)).unwrap()["step"], "wait");
    let result = now(r.result(RESULT, EVENING)).unwrap();
    assert_eq!((&result["links"][0]["joined"], &result["links"][0]["deletedAll"]), (&json!(2), &json!(1)));
}

#[test]
fn after_31_january_nothing_opens_and_nothing_stays() {
    let (r, db) = street();
    let ana = today(&r, "ana");
    // 1 February 2027, 00:00 in India.
    let end = MIDNIGHT + 37 * DAY;
    now(r.clean(end - 1)).unwrap();
    assert_eq!(now(r.me(&ana, end - 1)).unwrap()["step"], "next_day");
    assert_eq!(status(now(r.knock("an address", end - 1))), 200);
    assert_eq!(status(now(r.knock("an address", end))), 404);
    now(r.clean(end)).unwrap();
    assert!(!db.dump().iter().any(|row| row.starts_with("rematch_")));
}
