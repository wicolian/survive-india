//! What people and attackers do, request by request, on the real SQL.

mod common;

use common::street::*;
use common::*;
use serde_json::{json, Value};

const NONE: Value = Value::Null;

fn slip(meant: &str, heard: &str) -> Value {
    json!({ "lang": "kn-IN", "meant": meant, "heard": heard })
}

#[test]
fn a_guest_saves_and_finds_everything_on_another_device() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    assert_eq!(phone.get("/v1/account")["who"], "nobody");
    assert_eq!(phone.ok("POST", "/v1/account/guest", NONE)["who"], "guest");
    phone.play("play-0001", "bengaluru-auto", true, 180);
    phone.ok("POST", "/v1/account/slips", json!({ "slips": [slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")] }));
    let (progress, slips) = (phone.get("/v1/account/progress"), phone.get("/v1/account/slips"));

    let mut passkey = Device::es256(1);
    assert_eq!(phone.save(&mut passkey)["who"], "account");
    assert_eq!(phone.get("/v1/account/progress"), progress);

    let mut laptop = Browser::new(&desk);
    assert_eq!(laptop.sign_in(&passkey)["who"], "account");
    assert_eq!(laptop.get("/v1/account/progress"), progress);
    assert_eq!(laptop.get("/v1/account/slips"), slips);
}

#[test]
fn a_guest_who_signs_in_brings_the_new_plays_along() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.play("play-0001", "bengaluru-auto", true, 180);
    phone.ok("POST", "/v1/account/slips", json!({ "slips": [slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")] }));
    phone.save(&mut passkey);

    let mut laptop = Browser::new(&desk);
    laptop.ok("POST", "/v1/account/guest", NONE);
    laptop.play("play-0002", "bengaluru-auto", true, 150);
    laptop.ok("POST", "/v1/account/slips", json!({ "slips": [slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ"), slip("ಹಾಲು", "ಹಲ್ಲು")] }));
    assert_eq!(laptop.sign_in(&passkey)["merged"], true);

    let progress = phone.get("/v1/account/progress");
    assert_eq!((&progress["wins"], &progress["scenes"][0]["bestPaid"]), (&json!(2), &json!(150)));
    let slips = phone.get("/v1/account/slips");
    let counts: Vec<_> = slips["slips"].as_array().unwrap().iter().map(|s| s["count"].as_i64().unwrap()).collect();
    assert_eq!(counts, [2, 1]);
    assert_eq!(db.dump().iter().filter(|r| r.starts_with("players:")).count(), 1, "the guest is gone");
}

#[test]
fn a_challenge_works_once_in_one_browser_for_five_minutes() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.save(&mut passkey);
    let finish = "/v1/account/signin/finish";
    let ask = |b: &mut Browser| b.begin("signin", NONE)["challenge"].as_str().unwrap().to_string();

    let mut laptop = Browser::new(&desk);
    let caught = passkey.get(&ask(&mut laptop));
    // Another browser, also one with an open request of its own.
    let mut thief = Browser::new(&desk);
    assert_eq!(thief.no("POST", finish, caught.clone()), "challenge");
    ask(&mut thief);
    assert_eq!(thief.no("POST", finish, caught.clone()), "challenge");
    laptop.ok("POST", finish, caught.clone());
    assert_eq!(laptop.no("POST", finish, caught), "challenge", "used twice");

    // A failed answer uses it up too.
    let challenge = ask(&mut laptop);
    let mut wrong = Device::es256(1);
    wrong.user = passkey.user.clone();
    wrong.origin = "https://evil.example".into();
    assert_eq!(laptop.no("POST", finish, wrong.get(&challenge)), "passkey");
    assert_eq!(laptop.no("POST", finish, passkey.get(&challenge)), "challenge");

    let challenge = ask(&mut laptop);
    laptop.now += 5 * MINUTE;
    assert_eq!(laptop.no("POST", finish, passkey.get(&challenge)), "expired");
    let challenge = ask(&mut laptop);
    laptop.now += 5 * MINUTE - SECOND;
    laptop.ok("POST", finish, passkey.get(&challenge));

    // A challenge that we never made, and one that was made for a new passkey.
    assert_eq!(laptop.no("POST", finish, passkey.get(&account::passkey::b64(&[1; 32]))), "challenge");
    let create = laptop.begin("passkeys", NONE);
    assert_eq!(laptop.no("POST", finish, passkey.get(create["challenge"].as_str().unwrap())), "challenge");
}

#[test]
fn a_copied_passkey_is_refused_and_an_unknown_one_too() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    passkey.count = 1;
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.save(&mut passkey);
    passkey.count = 7;
    phone.sign_in(&passkey);
    // The copy was made before, so its counter is behind.
    passkey.count = 5;
    let mut thief = Browser::new(&desk);
    let options = thief.begin("signin", NONE);
    assert_eq!(thief.no("POST", "/v1/account/signin/finish", passkey.get(options["challenge"].as_str().unwrap())), "cloned");
    assert_eq!(thief.get("/v1/account")["who"], "nobody");

    let stranger = Device::es256(9);
    let options = thief.begin("signin", NONE);
    assert_eq!(thief.no("POST", "/v1/account/signin/finish", stranger.get(options["challenge"].as_str().unwrap())), "unknown_passkey");
}

#[test]
fn a_passkey_id_belongs_to_one_player() {
    let (desk, _) = desk();
    let (mut owner, mut thief) = (Browser::new(&desk), Browser::new(&desk));
    let mut passkey = Device::es256(1);
    owner.ok("POST", "/v1/account/guest", NONE);
    owner.save(&mut passkey);
    // Another key under the same id.
    let mut copy = Device::es256(2);
    copy.id = passkey.id.clone();
    thief.ok("POST", "/v1/account/guest", NONE);
    let options = thief.begin("passkeys", NONE);
    assert_eq!(thief.no("POST", "/v1/account/passkeys/finish", copy.create(options["challenge"].as_str().unwrap())), "passkey");
    assert_eq!(thief.get("/v1/account")["who"], "guest");
    assert_eq!(Browser::new(&desk).sign_in(&passkey)["who"], "account", "the owner's key still opens it");
}

#[test]
fn a_session_ends_on_the_server() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    let guest_cookies = phone.cookies.clone();
    phone.save(&mut passkey);
    let mut stolen = Browser::new(&desk);
    stolen.cookies = guest_cookies;
    assert_eq!(stolen.get("/v1/account")["who"], "nobody", "the cookie from before the sign-in");

    stolen.cookies = phone.cookies.clone();
    assert_eq!(stolen.get("/v1/account")["who"], "account");
    phone.ok("POST", "/v1/account/signout", NONE);
    assert_eq!(stolen.get("/v1/account")["who"], "nobody");

    // Two devices, and "everywhere" from one of them.
    let mut laptop = Browser::new(&desk);
    phone.sign_in(&passkey);
    laptop.sign_in(&passkey);
    phone.ok("POST", "/v1/account/signout", json!({ "everywhere": true }));
    assert_eq!(laptop.get("/v1/account")["who"], "nobody");

    // 30 days without a visit, or 180 days in all.
    laptop.sign_in(&passkey);
    let start = laptop.now;
    laptop.now += 29 * DAY;
    assert_eq!(laptop.get("/v1/account")["who"], "account");
    laptop.now += 29 * DAY;
    assert_eq!(laptop.get("/v1/account")["who"], "account", "a visit keeps it");
    laptop.now += 31 * DAY;
    assert_eq!(laptop.get("/v1/account")["who"], "nobody");
    laptop.sign_in(&passkey);
    for _ in 0..8 {
        laptop.now += 20 * DAY;
        assert_eq!(laptop.get("/v1/account")["who"], "account");
    }
    laptop.now += 21 * DAY;
    assert!(laptop.now > start + 180 * DAY);
    assert_eq!(laptop.get("/v1/account")["who"], "nobody");
}

#[test]
fn another_site_cannot_change_anything() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", NONE);
    let changes = [
        ("POST", "/v1/account/guest"),
        ("PATCH", "/v1/account"),
        ("DELETE", "/v1/account"),
        ("POST", "/v1/account/passkeys/begin"),
        ("POST", "/v1/account/passkeys/finish"),
        ("DELETE", "/v1/account/passkeys/x"),
        ("POST", "/v1/account/signin/begin"),
        ("POST", "/v1/account/signin/finish"),
        ("POST", "/v1/account/signout"),
        ("POST", "/v1/account/plays"),
        ("POST", "/v1/account/slips"),
        ("POST", "/v1/account/slips/forget"),
        ("POST", "/v1/keys"),
        ("DELETE", "/v1/keys/x"),
    ];
    for origin in [None, Some("null"), Some("https://other.example"), Some("https://sub.street.example"), Some("http://street.example")] {
        phone.origin = origin.map(String::from);
        for (method, path) in changes {
            assert_eq!(phone.no(method, path, json!({})), "origin", "{method} {path} from {origin:?}");
        }
    }
    assert_eq!(phone.get("/v1/account")["who"], "guest");
}

#[test]
fn a_stolen_session_cannot_take_the_account() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.save(&mut passkey);
    let id = account::passkey::b64(&passkey.id);
    phone.now += 11 * MINUTE;
    let takeover = [
        ("POST", "/v1/account/passkeys/begin".to_string()),
        ("POST", "/v1/account/passkeys/finish".into()),
        ("DELETE", format!("/v1/account/passkeys/{id}")),
        ("POST", "/v1/keys".into()),
        ("DELETE", "/v1/account".into()),
    ];
    for (method, path) in &takeover {
        assert_eq!(phone.no(method, path, json!({ "name": "x" })), "fresh", "{method} {path}");
    }

    // To prove it with the passkey of another account does not count.
    let mut other = Browser::new(&desk);
    let mut theirs = Device::es256(2);
    other.ok("POST", "/v1/account/guest", NONE);
    other.save(&mut theirs);
    let options = phone.begin("signin", json!({ "again": true }));
    assert_eq!(options["allowCredentials"][0]["id"], json!(id));
    assert_eq!(phone.no("POST", "/v1/account/signin/finish", theirs.get(options["challenge"].as_str().unwrap())), "passkey");

    let options = phone.begin("signin", json!({ "again": true }));
    phone.ok("POST", "/v1/account/signin/finish", passkey.get(options["challenge"].as_str().unwrap()));
    phone.ok("POST", "/v1/keys", json!({ "name": "x" }));
}

#[test]
fn a_second_passkey_opens_the_same_account_and_the_last_one_stays() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let (mut first, mut second) = (Device::es256(1), Device::es256(2));
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.play("play-0001", "bengaluru-auto", true, 180);
    phone.save(&mut first);
    assert_eq!(phone.save(&mut second)["passkeys"].as_array().unwrap().len(), 2);
    let link = |d: &Device| format!("/v1/account/passkeys/{}", account::passkey::b64(&d.id));

    let mut stranger = Browser::new(&desk);
    stranger.ok("POST", "/v1/account/guest", NONE);
    stranger.save(&mut Device::es256(3));
    assert_eq!(stranger.no("DELETE", &link(&first), NONE), "not_found");

    let mut lost = Browser::new(&desk);
    lost.sign_in(&first);
    phone.ok("DELETE", &link(&first), NONE);
    assert_eq!(lost.get("/v1/account")["who"], "nobody", "whoever holds the lost device is out");
    assert_eq!(phone.no("DELETE", &link(&second), NONE), "input");
    let mut laptop = Browser::new(&desk);
    let options = laptop.begin("signin", NONE);
    assert_eq!(laptop.no("POST", "/v1/account/signin/finish", first.get(options["challenge"].as_str().unwrap())), "unknown_passkey");
    laptop.sign_in(&second);
    assert_eq!(laptop.get("/v1/account/progress")["plays"], 1);
}

#[test]
fn progress_counts_a_retry_once_and_days_in_india() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    // 28 Feb 2028, 23:59 in India. In London it is 18:29.
    phone.now = 1_835_375_340_000;
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.play("play-0001", "bengaluru-auto", true, 180);
    let again = phone.play("play-0001", "bengaluru-auto", true, 180);
    assert_eq!((&again["plays"], &again["streak"]["lastDay"]), (&json!(1), &json!("2028-02-28")));
    phone.now += 2 * MINUTE;
    phone.play("play-0002", "bengaluru-auto", false, 90);
    phone.now += SECOND;
    let two = phone.play("play-0003", "bengaluru-fruit", true, 40);
    assert_eq!(two["streak"], json!({ "days": 2, "best": 2, "today": true, "lastDay": "2028-02-29" }));
    assert_eq!(two["last"]["scene"], "bengaluru-fruit");
    let auto = two["scenes"].as_array().unwrap().iter().find(|s| s["scene"] == "bengaluru-auto").unwrap();
    assert_eq!((&auto["plays"], &auto["wins"], &auto["bestPaid"]), (&json!(2), &json!(1), &json!(180)), "a lost ride has no price");

    phone.now += DAY;
    let next = phone.get("/v1/account/progress");
    assert_eq!((&next["streak"]["days"], &next["streak"]["today"]), (&json!(2), &json!(false)), "today is not over");
    phone.now += DAY;
    let late = phone.get("/v1/account/progress");
    assert_eq!((&late["streak"]["days"], &late["streak"]["best"]), (&json!(0), &json!(2)));
}

#[test]
fn the_words_to_practise_first_come_first() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", NONE);
    let (village, milk) = (slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ"), slip("ಹಾಲು", "ಹಲ್ಲು"));
    phone.ok("POST", "/v1/account/slips", json!({ "slips": [village, village, milk] }));
    let words = |v: &Value| v["slips"].as_array().unwrap().iter().map(|s| s["meant"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    let right = json!({ "right": [{ "lang": "kn-IN", "meant": "ಹಳ್ಳಿ" }] });
    phone.ok("POST", "/v1/account/slips", right.clone());
    assert_eq!(words(&phone.ok("POST", "/v1/account/slips", right.clone())), ["ಹಳ್ಳಿ", "ಹಾಲು"]);
    assert_eq!(words(&phone.ok("POST", "/v1/account/slips", right)), ["ಹಾಲು", "ಹಳ್ಳಿ"], "right three times: it can wait");
    let slipped = phone.ok("POST", "/v1/account/slips", json!({ "slips": [village] }));
    assert_eq!((&slipped["slips"][0]["count"], &slipped["slips"][0]["right"]), (&json!(3), &json!(0)), "a new slip brings it back");
    assert_eq!(words(&phone.ok("POST", "/v1/account/slips/forget", village)), ["ಹಾಲು"]);
    assert_eq!(words(&phone.get("/v1/account/slips?lang=ta-IN")), [""; 0]);
}

#[test]
fn strange_input_is_refused_and_not_stored() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", NONE);
    let play = |change: Value| {
        let mut p = json!({ "id": "play-0001", "city": "bengaluru", "scene": "auto", "won": true });
        p.as_object_mut().unwrap().extend(change.as_object().unwrap().clone());
        ("POST", "/v1/account/plays", p)
    };
    let long = "x".repeat(65);
    let cases = [
        ("PATCH", "/v1/account", json!({ "name": "" })),
        ("PATCH", "/v1/account", json!({ "name": "x".repeat(41) })),
        ("PATCH", "/v1/account", json!({ "name": "a\u{202e}b" })),
        ("PATCH", "/v1/account", json!({})),
        play(json!({ "id": "short" })),
        play(json!({ "city": "<b>" })),
        play(json!({ "paid": -1 })),
        play(json!({ "local": 101 })),
        ("POST", "/v1/account/slips", json!({ "slips": [slip("a", "a")] })),
        ("POST", "/v1/account/slips", json!({ "slips": [slip("a", &long)] })),
        ("POST", "/v1/account/slips", json!({ "slips": [{ "lang": "xx", "meant": "a", "heard": "b" }] })),
        ("POST", "/v1/account/slips", json!({ "slips": vec![slip("a", "b"); 21] })),
        ("POST", "/v1/account/plays", json!([])),
        ("POST", "/v1/account/passkeys/finish", json!({ "id": "x" })),
    ];
    let before = db.dump();
    for (method, path, body) in cases {
        assert_eq!(phone.no(method, path, body.clone()), "input", "{path} {body}");
    }
    assert_eq!(db.dump(), before);
}

#[test]
fn an_address_that_asks_too_often_waits() {
    let (desk, _) = desk();
    let guest = |ip: &str, at: i64| {
        let mut b = Browser::new(&desk);
        b.ip = ip.into();
        b.now += at;
        b.call("POST", "/v1/account/guest", NONE)
    };
    // One home has many IPv6 addresses.
    for i in 0..60 {
        assert_eq!(guest(&format!("2001:db8:1:2::{i:x}"), 0).0, 200);
    }
    let (status, body) = guest("2001:db8:1:2:ffff::1", 0);
    assert_eq!((status, &body["error"]), (429, &json!("limit")));
    assert_eq!(guest("2001:db8:1:3::1", 0).0, 200, "the neighbour can still play");
    let wait = body["retryAfter"].as_i64().unwrap() * SECOND;
    assert!(wait <= HOUR + SECOND);
    assert_eq!(guest("2001:db8:1:2::1", wait).0, 200);
}

#[test]
fn a_guest_who_never_comes_back_is_removed() {
    let (desk, db) = desk();
    let mut old = Browser::new(&desk);
    old.ok("POST", "/v1/account/guest", NONE);
    old.play("play-0001", "bengaluru-auto", true, 180);
    let mut saved = Browser::new(&desk);
    saved.ok("POST", "/v1/account/guest", NONE);
    saved.save(&mut Device::es256(1));
    let mut later = Browser::new(&desk);
    later.now += 31 * DAY;
    later.ok("POST", "/v1/account/guest", NONE);
    let count = |table: &str| db.dump().iter().filter(|r| r.starts_with(table)).count();
    assert_eq!((count("players:"), count("plays:")), (2, 0), "the account and the new guest stay");
}

#[test]
fn delete_leaves_nothing_and_export_shows_everything() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.ok("PATCH", "/v1/account", json!({ "name": "Asha" }));
    phone.play("play-0001", "bengaluru-auto", true, 180);
    phone.ok("POST", "/v1/account/slips", json!({ "slips": [slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")] }));
    phone.save(&mut passkey);
    let secret = phone.ok("POST", "/v1/keys", json!({ "name": "my school" }))["secret"].as_str().unwrap().to_string();
    let pass = now(desk.open(&secret, 1_000_000, phone.now)).unwrap();
    now(desk.close(pass, 4200, 40_000)).unwrap();

    let export = phone.get("/v1/account/export");
    assert_eq!((&export["player"]["name"], &export["plays"][0]["paid"]), (&json!("Asha"), &json!(180)));
    assert_eq!((&export["slips"][0]["meant"], &export["keys"][0]["name"]), (&json!("ಹಳ್ಳಿ"), &json!("my school")));
    assert_eq!((&export["passkeys"][0]["id"], &export["usage"][0]["seconds"]), (&json!(account::passkey::b64(&passkey.id)), &json!(4.2)));

    phone.begin("passkeys", NONE);
    phone.ok("DELETE", "/v1/account", NONE);
    let left: Vec<_> = db.dump().into_iter().filter(|r| !r.starts_with("limits:")).collect();
    assert_eq!(left.len(), 1, "{left:?}");
    assert!(left[0].starts_with("key_totals:"), "only the day's cost, with no name");
    assert_eq!(phone.get("/v1/account")["who"], "nobody");
    assert!(now(desk.open(&secret, 1, phone.now)).is_err());
}

#[test]
fn a_copy_of_the_database_opens_nothing() {
    let (desk, db) = desk();
    let mut phone = Browser::new(&desk);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.save(&mut Device::es256(1));
    let secret = phone.ok("POST", "/v1/keys", json!({ "name": "x" }))["secret"].as_str().unwrap().to_string();
    let challenge = phone.begin("signin", NONE)["challenge"].as_str().unwrap().to_string();
    let dump = db.dump().join("\n");
    assert_eq!(phone.cookies.len(), 2);
    for value in phone.cookies.values().chain([&secret, &challenge, &phone.ip]) {
        assert!(!dump.contains(value.as_str()), "{value} is in the database");
    }
}

#[test]
fn one_network_cannot_close_the_door_for_everybody() {
    // An IPv6 network of a customer (/48) has 65,536 homes (/64). The site takes 10,000 tries in an hour.
    for path in ["/v1/account/guest", "/v1/account/signin/begin"] {
        let (desk, _) = desk();
        let from = |ip: &str| {
            let mut b = Browser::new(&desk);
            b.ip = ip.into();
            b.call("POST", path, NONE).0
        };
        for _ in 0..1_000 {
            from("2001:db8:1:ffff::1");
        }
        assert_eq!(from("2001:db8:1:fffe::1"), 200, "{path}: the refused tries of one home do not count for its network");
        for home in 0..167 {
            for _ in 0..60 {
                from(&format!("2001:db8:1:{home:x}::1"));
            }
        }
        for ip in ["2001:db8:2::1", "198.51.100.9"] {
            assert_eq!(from(ip), 200, "{path} from {ip}");
        }
    }
}

#[test]
fn an_old_session_cannot_carry_the_data_away() {
    let (desk, _) = desk();
    let mut phone = Browser::new(&desk);
    let mut passkey = Device::es256(1);
    phone.ok("POST", "/v1/account/guest", NONE);
    phone.now += 11 * MINUTE;
    assert_eq!(phone.get("/v1/account/export")["player"]["guest"], true, "a guest has nothing to prove");
    phone.save(&mut passkey);
    phone.now += 11 * MINUTE;
    assert_eq!(phone.no("GET", "/v1/account/export", NONE), "fresh");
    let options = phone.begin("signin", json!({ "again": true }));
    phone.ok("POST", "/v1/account/signin/finish", passkey.get(options["challenge"].as_str().unwrap()));
    assert_eq!(phone.get("/v1/account/export")["player"]["guest"], false);
}
