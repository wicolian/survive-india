mod common;
use common::street::*;
use serde_json::{json, Value};

const SLIPS: &str = "/v1/account/slips";
const DUE: &str = "/v1/account/slips/due";
const OPEN: &str = "/v1/account/slips/practise";

#[test]
fn midnight_in_india_changes_the_offer_but_three_right_tries_still_finish_it() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", Value::Null);
    let village = json!({"lang":"kn-IN","meant":"ಹಳ್ಳಿ","heard":"ಹಲ್ಲಿ"});
    let milk = json!({"lang":"kn-IN","meant":"ಹಾಲು","heard":"ಹಲ್ಲು"});
    let right = json!({"right":[village]});
    // While the new worker waits for the migration, a guest can still save a word.
    phone.ok("POST", SLIPS, json!({"slips":[milk],"right":[milk]}));
    assert_eq!(phone.get(DUE)["due"], json!([]));
    db.add_practice();
    phone.now += 2 * HOUR + 30 * MINUTE - 1;
    phone.ok("POST", SLIPS, json!({"slips":[village],"right":[village]}));
    assert_eq!(phone.get(DUE)["due"], json!([]));
    phone.now += 1;
    let due = phone.get(DUE);
    assert_eq!(due["due"][0]["meant"], "ಹಾಲು");
    assert_eq!(due["due"][0]["days"], 0);
    assert_eq!(due["due"][1]["days"], 1);
    phone.ok("POST", "/v1/account/slips/later", Value::Null);
    assert_eq!(phone.get(DUE)["due"], json!([]));
    // Account practice still works after dismissal, even if the player backed out.
    for n in 1..=2 {
        assert_eq!(phone.ok("POST", OPEN, village.clone())["sentences"], n);
    }
    phone.now += DAY;
    assert_eq!(phone.get(DUE)["due"].as_array().unwrap().len(), 2);
    phone.ok("POST", SLIPS, right.clone());
    assert_eq!(phone.get(DUE)["due"].as_array().unwrap().len(), 1);
    let words = phone.ok("POST", SLIPS, right);
    assert_eq!(words["slips"][1]["days"], 2);
    assert_eq!(words["slips"][1]["right"], 3);
    phone.now += DAY;
    assert_eq!(phone.get(DUE)["due"].as_array().unwrap().len(), 1);
    let words = phone.ok("POST", SLIPS, json!({"slips":[village]}));
    assert_eq!(words["slips"][0]["days"], 0);
    assert_eq!(phone.get(DUE)["due"].as_array().unwrap().len(), 1);
}

#[test]
fn the_saved_player_keeps_the_guest_word_and_its_next_sentence() {
    let (desk, db) = desk();
    db.add_practice();
    let mut phone = Browser::new(&desk);
    let mut passkey = common::Device::es256(7);
    phone.ok("POST", "/v1/account/guest", Value::Null);
    phone.save(&mut passkey);
    let mut laptop = Browser::new(&desk);
    laptop.ok("POST", "/v1/account/guest", Value::Null);
    let village = json!({"lang":"kn-IN","meant":"ಹಳ್ಳಿ","heard":"ಹಲ್ಲಿ"});
    laptop.ok("POST", SLIPS, json!({"slips":[village],"right":[village]}));
    laptop.ok("POST", OPEN, village.clone());
    phone.now += DAY;
    assert_eq!(phone.get(DUE)["due"], json!([]));
    assert_eq!(laptop.sign_in(&passkey)["merged"], true);
    assert_eq!(phone.get(DUE)["due"][0]["days"], 1);
    assert_eq!(phone.ok("POST", OPEN, village)["sentences"], 2);
}

/// "My lines" on the phone plays the same days in web/src/talk/lines.test.ts, so the two rules cannot drift apart.
#[test]
fn a_word_comes_back_on_the_days_that_the_phone_has_for_a_line() {
    let steps: Vec<Value> = serde_json::from_str(include_str!("again.json")).unwrap();
    let (desk, db) = desk();
    db.add_practice();
    let mut phone = Browser::new(&desk);
    // Hour 0 is a midnight in India, and a new browser is there two and a half hours before one.
    let first = phone.now + 2 * HOUR + 30 * MINUTE;
    phone.ok("POST", "/v1/account/guest", Value::Null);
    let word = json!({"lang":"kn-IN","meant":"ಹಳ್ಳಿ","heard":"ಹಲ್ಲಿ"});
    for step in steps {
        phone.now = first + (step["hour"].as_f64().unwrap() * HOUR as f64) as i64;
        match step["did"].as_str() {
            Some("right") => drop(phone.ok("POST", SLIPS, json!({"right":[word]}))),
            Some(_) => drop(phone.ok("POST", SLIPS, json!({"slips":[word]}))),
            None => {}
        }
        assert_eq!(!phone.get(DUE)["due"].as_array().unwrap().is_empty(), step["due"], "{step}");
    }
}
