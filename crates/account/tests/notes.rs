//! "Did something feel wrong?": what a player tells us, and what we must not keep with it.

mod common;

use common::street::*;
use serde_json::{json, Value};

const PATH: &str = "/v1/account/note";

fn note() -> Value {
    json!({ "about": "heard", "scene": "bengaluru-auto", "ui": "en-IN", "speaks": true, "words": " It heard ಹಲ್ಲಿ. " })
}

fn kept(db: &Sqlite) -> Vec<String> {
    db.dump().into_iter().filter(|row| row.starts_with("notes:")).collect()
}

#[test]
fn a_note_does_not_say_who_wrote_it_and_goes_after_90_days() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", Value::Null);
    phone.ok("POST", PATH, note());
    // This is the whole row: no player, no address.
    let row = format!(r#"notes: Integer(1), Integer({EVENING}), Text("heard"), Text("bengaluru-auto"), Text("en-IN"), Integer(1), Text({:?})"#, "It heard ಹಲ್ಲಿ.");
    assert_eq!(kept(&db), [row]);

    let mut later = Browser::new(&desk);
    later.now += 90 * DAY;
    later.ok("POST", "/v1/account/guest", Value::Null);
    assert_eq!(kept(&db).len(), 1);
    let mut last = Browser::new(&desk);
    last.now += 90 * DAY + SECOND;
    last.ok("POST", "/v1/account/guest", Value::Null);
    assert_eq!(kept(&db).len(), 0);
}

#[test]
fn a_note_that_says_nothing_or_too_much_is_not_kept() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    let with = |field: &str, value: Value| {
        let mut n = note();
        n[field] = value;
        n
    };
    let mut empty = with("about", json!("other"));
    empty["words"] = json!("  ");
    for bad in [
        empty,
        with("about", json!("money")),
        with("words", json!("ಹ".repeat(601))),
        with("scene", json!("<b>auto</b>")),
        with("ui", json!("")),
        with("email", json!("me@example.com")),
    ] {
        assert_eq!(phone.no("POST", PATH, bad.clone()), "input", "{bad}");
    }
    assert_eq!(kept(&db).len(), 0);
    // Without a ride and without words: the choice says enough.
    phone.ok("POST", PATH, json!({ "about": "broken", "ui": "ta-IN" }));
    phone.ok("POST", PATH, with("words", json!("ಹ".repeat(600))));
    assert_eq!(kept(&db).len(), 2);
}

#[test]
fn one_address_cannot_fill_the_table() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    for _ in 0..10 {
        phone.ok("POST", PATH, note());
    }
    assert_eq!(phone.no("POST", PATH, note()), "limit");
    assert_eq!(kept(&db).len(), 10);
    let mut friend = Browser::new(&desk);
    friend.ip = "198.51.100.4".into();
    friend.ok("POST", PATH, note());
}
