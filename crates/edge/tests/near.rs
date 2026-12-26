//! The pass for the straight way in. It is money: who holds a good one pays from the pot of somebody.

use edge::budget::{Answer, Full, Limits, Seen};
use edge::near::{meant, pass, payer, ticket, PASS_MS};
use edge::pots::{Pots, Share, Shares, JUDGE};
use reach::Seal;
use serde_json::json;

const KEY: &str = "the secret of the server";
const NOW: u64 = 1_800_000_000_000;
/// The same visitor: the front door sees another address than the straight way does.
const FRONT: &str = "aaaa";
const HERE: &str = "bbbb net:cccc";

fn good() -> String {
    pass(KEY, &ticket(KEY, HERE, NOW), FRONT, NOW).expect("a fresh ticket")
}

#[test]
fn a_pass_that_is_forged_or_late_or_for_somebody_else_pays_nothing() {
    let good = good();
    assert_eq!(payer(KEY, &good, HERE, NOW + PASS_MS).as_deref(), Some(FRONT));
    assert_eq!(payer(KEY, &good, HERE, NOW + PASS_MS + 1), None, "late");
    assert_eq!(payer(KEY, &good, "bbbb", NOW), None, "another address");
    assert_eq!(payer("another secret", &good, HERE, NOW), None, "made elsewhere");
    let mut changed = good.clone().into_bytes();
    let last = changed.len() - 3;
    changed[last] = if changed[last] == b'A' { b'B' } else { b'A' };
    assert_eq!(payer(KEY, std::str::from_utf8(&changed).unwrap(), HERE, NOW), None, "changed");

    // What anybody can get from us, or what we sealed for another purpose, is no pass.
    let judge = json!({"who": "judge: aaaa", "here": HERE});
    for other in [ticket(KEY, HERE, NOW), Seal::new(KEY, "phone call").close(&judge, NOW + 1_000), Seal::new(KEY, "near ticket").close(&judge, NOW + 1_000), String::new()] {
        assert_eq!(payer(KEY, &other, HERE, NOW), None);
    }
    assert_eq!(pass(KEY, &good, FRONT, NOW), None, "a pass is no ticket");
    assert_eq!(pass(KEY, &ticket(KEY, HERE, NOW), FRONT, NOW + 61_000), None, "an old ticket");
}

#[test]
fn both_ways_are_paid_from_one_pot() {
    let day = Limits { day: 1_000, address: 60, per_minute: 100, listens: 150 };
    let shares = Shares { public: Share { ever: 1_000, day }, judges: Share { ever: 1_000, day } };
    for front in [FRONT.to_string(), format!("{JUDGE}{FRONT}")] {
        let straight = payer(KEY, &pass(KEY, &ticket(KEY, HERE, NOW), &front, NOW).unwrap(), HERE, NOW).unwrap();
        let mut pots = Pots::default();
        for (who, answer) in [(&front, Answer::Yes), (&straight, Answer::Yes), (&front, Answer::Spent), (&straight, Answer::Spent)] {
            let (pot, share, name) = pots.of(who, &shares);
            assert_eq!(pot.take(name, 30, false, share, NOW), answer);
        }
        let (pot, share, name) = pots.of(&straight, &shares);
        assert_eq!(pot.full(name, 1, share, NOW), Some(Full::You));
        let judge = front != FRONT;
        assert_eq!((pots.public.ever, pots.judges.ever), if judge { (0, 60) } else { (60, 0) });
    }
}

/// The straight way may ask for a voice, and for nothing that belongs to the front door.
#[test]
fn the_tiny_post_opens_no_other_route() {
    assert_eq!(meant("/v1/near", Some("/v1/ear")), "/v1/ear");
    for no in ["/v1/account/me", "/v1/keys", "/api/telegram", "/api/voice", "/v1/ear/", "", "/judge/x"] {
        assert_eq!(meant("/v1/near", Some(no)), "/v1/near");
    }
    assert_eq!(meant("/v1/say", Some("/v1/ear")), "/v1/say");
}

#[test]
fn a_request_that_comes_by_both_ways_is_known_the_second_time() {
    let mut seen = Seen::default();
    assert!(!seen.has("one", NOW));
    seen.note("one", NOW);
    assert!(seen.has("one", NOW + 60_000));
    assert!(!seen.has("two", NOW));
}
