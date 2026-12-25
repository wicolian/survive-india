//! Developer keys: who gets one, and the limits that hold the money.

mod common;

use common::street::*;
use common::*;
use serde_json::{json, Value};

const NONE: Value = Value::Null;
const RUPEE: i64 = 1_000_000;

fn developer(desk: &std::rc::Rc<account::desk::Desk<Sqlite>>, seed: u8) -> Browser {
    let mut b = Browser::new(desk);
    b.ok("POST", "/v1/account/guest", NONE);
    b.save(&mut Device::es256(seed));
    b
}

fn make(b: &mut Browser, cap: f64) -> (String, String) {
    let made = b.ok("POST", "/v1/keys", json!({ "name": "my app", "capRupees": cap }));
    (made["key"]["id"].as_str().unwrap().into(), made["secret"].as_str().unwrap().into())
}

/// The reason of a refusal, or nothing.
fn open(b: &Browser, secret: &str, worst: i64) -> Result<account::Pass, String> {
    now(b.desk.open(secret, worst, b.now)).map_err(|r| r.body()["error"].as_str().unwrap().into())
}

fn refused(b: &Browser, secret: &str, worst: i64) -> String {
    open(b, secret, worst).unwrap_err()
}

#[test]
fn a_key_works_until_it_is_revoked_and_its_secret_is_shown_once() {
    let (desk, _) = desk();
    let mut guest = Browser::new(&desk);
    guest.ok("POST", "/v1/account/guest", NONE);
    assert_eq!(guest.no("POST", "/v1/keys", json!({ "name": "x" })), "passkey_needed");

    let mut dev = developer(&desk, 1);
    let (id, secret) = make(&mut dev, 5.0);
    assert!(secret.starts_with("si_ear_") && secret.len() == 63);
    assert!(!dev.get("/v1/keys").to_string().contains(&secret));
    assert!(open(&dev, &secret, RUPEE).is_ok());

    let mut typo = secret.clone();
    typo.replace_range(20..21, if &secret[20..21] == "0" { "1" } else { "0" });
    for wrong in [typo.as_str(), "", "si_ear_", "si_ear_ಹಳ್ಳಿ", &secret[1..], &secret.to_uppercase()] {
        assert_eq!(refused(&dev, wrong, 1), "key");
    }

    let mut other = developer(&desk, 2);
    assert_eq!(other.no("DELETE", &format!("/v1/keys/{id}"), NONE), "not_found");
    assert!(open(&dev, &secret, RUPEE).is_ok());
    dev.ok("DELETE", &format!("/v1/keys/{id}"), NONE);
    assert_eq!(refused(&dev, &secret, 1), "key");
}

#[test]
fn money_is_taken_before_the_call_and_the_rest_comes_back() {
    let (desk, _) = desk();
    let mut dev = developer(&desk, 1);
    let (id, secret) = make(&mut dev, 5.0);
    // Two calls are still running, so a third one has no room.
    let first = open(&dev, &secret, 2 * RUPEE).unwrap();
    let _second = open(&dev, &secret, 2 * RUPEE).unwrap();
    assert_eq!(refused(&dev, &secret, 2 * RUPEE), "budget");
    now(desk.close(first, 6500, RUPEE / 2)).unwrap();
    assert!(open(&dev, &secret, 2 * RUPEE).is_ok());
    assert_eq!(refused(&dev, &secret, RUPEE), "budget");

    let usage = dev.get("/v1/usage");
    assert_eq!((&usage["spentRupees"], &usage["today"]), (&json!(0.5), &json!("2026-12-25")));
    assert_eq!(usage["days"], json!([{ "day": "2026-12-25", "key": id, "calls": 3, "seconds": 6.5, "rupees": 0.5 }]));

    // 21:30 in India: a new day starts in two and a half hours, and not at midnight in London.
    let wait = now(desk.open(&secret, 2 * RUPEE, dev.now)).unwrap_err().retry_after.unwrap();
    assert_eq!(wait, 2 * 3600 + 1801);
    dev.now += wait * SECOND;
    assert!(open(&dev, &secret, 5 * RUPEE).is_ok());
}

#[test]
fn new_keys_and_new_accounts_do_not_bring_new_money() {
    // The limits of the test desk: 20 rupees for an account, 30 for all keys together.
    let (desk, _) = desk();
    let mut dev = developer(&desk, 1);
    let (id, secret) = make(&mut dev, 20.0);
    now(desk.close(open(&dev, &secret, 15 * RUPEE).unwrap(), 0, 15 * RUPEE)).unwrap();
    dev.ok("DELETE", &format!("/v1/keys/{id}"), NONE);
    let (_, second) = make(&mut dev, 20.0);
    assert_eq!(refused(&dev, &second, 6 * RUPEE), "budget", "15 are spent, also after the key is gone");
    now(desk.close(open(&dev, &second, 5 * RUPEE).unwrap(), 0, 5 * RUPEE)).unwrap();
    dev.ok("DELETE", "/v1/account", NONE);

    let mut dev = developer(&desk, 2);
    let (_, secret) = make(&mut dev, 20.0);
    assert_eq!(refused(&dev, &secret, 11 * RUPEE), "budget", "20 of the 30 are spent, also after the account is gone");
    assert!(open(&dev, &secret, 10 * RUPEE).is_ok());
}

#[test]
fn the_list_of_keys_has_an_end() {
    let (desk, _) = desk();
    let mut dev = developer(&desk, 1);
    assert_eq!(dev.no("POST", "/v1/keys", json!({ "name": "x", "capRupees": 20.5 })), "input");
    assert_eq!(dev.no("POST", "/v1/keys", json!({ "name": "x", "capRupees": -1 })), "input");
    let (id, _) = make(&mut dev, 1.0);
    for _ in 0..4 {
        make(&mut dev, 1.0);
    }
    assert_eq!(dev.no("POST", "/v1/keys", json!({ "name": "x" })), "full");
    dev.ok("DELETE", &format!("/v1/keys/{id}"), NONE);
    make(&mut dev, 1.0);
}

#[test]
fn one_person_cannot_close_key_making_for_everybody() {
    let (desk, _) = desk();
    let honest = |seed: u8, at: i64| {
        let mut b = Browser::new(&desk);
        b.ip = "198.51.100.9".into();
        b.now = at;
        b.ok("POST", "/v1/account/guest", NONE);
        b.save(&mut Device::es256(seed));
        for i in 0..5 {
            assert_eq!(b.call("POST", "/v1/keys", json!({ "name": "x" })).0, 200, "key {i} of an honest developer");
        }
    };
    // One account asks 2,000 times: that is the number for the whole site.
    let mut one = developer(&desk, 1);
    for _ in 0..2_000 {
        one.call("POST", "/v1/keys", json!({ "name": "x" }));
    }
    honest(200, one.now);

    // One address opens all the accounts that it may, and each one makes and revokes all the keys that it may.
    let all_keys = |b: &mut Browser| {
        for _ in 0..21 {
            let (status, made) = b.call("POST", "/v1/keys", json!({ "name": "x" }));
            if status != 200 {
                break;
            }
            b.ok("DELETE", &format!("/v1/keys/{}", made["key"]["id"].as_str().unwrap()), NONE);
        }
    };
    one.ok("DELETE", "/v1/keys", NONE);
    all_keys(&mut one);
    let mut now = one.now;
    for seed in 2..=100 {
        now += 2 * MINUTE;
        let mut b = Browser::new(&desk);
        b.now = now;
        b.ok("POST", "/v1/account/guest", NONE);
        b.save(&mut Device::es256(seed));
        all_keys(&mut b);
    }
    honest(201, now);
}

#[test]
fn a_key_outlives_the_passkey_and_the_sessions_until_all_keys_are_revoked() {
    let (desk, _) = desk();
    let mut owner = developer(&desk, 1);
    let mut thief_passkey = Device::es256(2);
    owner.save(&mut thief_passkey);
    let mut thief = Browser::new(&desk);
    thief.sign_in(&thief_passkey);
    let (_, stolen) = make(&mut thief, 5.0);
    let (_, second) = make(&mut thief, 5.0);

    owner.ok("DELETE", &format!("/v1/account/passkeys/{}", account::passkey::b64(&thief_passkey.id)), NONE);
    owner.ok("POST", "/v1/account/signout", json!({ "everywhere": true }));
    assert!(open(&owner, &stolen, 1).is_ok(), "a service that runs with a key does not stop without a word");

    let mut other = developer(&desk, 3);
    let (_, theirs) = make(&mut other, 5.0);
    owner.sign_in(&Device { user: thief_passkey.user.clone(), ..Device::es256(1) });
    owner.now += 11 * MINUTE;
    assert_eq!(owner.no("DELETE", "/v1/keys", NONE), "fresh");
    owner.sign_in(&Device { user: thief_passkey.user.clone(), ..Device::es256(1) });
    let left = owner.ok("DELETE", "/v1/keys", NONE);
    assert!(left["keys"].as_array().unwrap().iter().all(|k| k["revokedAt"].is_i64()), "{left}");
    assert_eq!((refused(&owner, &stolen, 1), refused(&owner, &second, 1)), ("key".into(), "key".into()));
    assert!(open(&other, &theirs, 1).is_ok(), "the keys of another person stay");
}
