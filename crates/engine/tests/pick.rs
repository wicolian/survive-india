//! The recorded ride of the site (/play/?watch=1): the viewer says the village or the lizard to the driver. The fares on
//! that page are in web/src/watch/pick.json, and they are the ones of these rules.

use engine::*;
use serde_json::{json, Value};
use strict_ear::*;

const WORD: &str = "ಹಳ್ಳಿ";

fn report(words: &[(&str, Option<Proof>)]) -> Report {
    let words: Vec<WordReport> = words
        .iter()
        .map(|(meant, slip)| WordReport {
            meant: meant.to_string(),
            heard: if slip.is_some() { "ಹಲ್ಲಿ" } else { meant }.into(),
            verdict: if slip.is_some() { Verdict::Slip } else { Verdict::Ok },
            start: 0.0,
            end: 0.0,
            slip: slip.map(|_| Slip { kind: SlipKind::Retroflex, at: vec![1], rival: true }),
            aksharas: vec![],
            proof: *slip,
        })
        .collect();
    serde_json::from_value(json!({"lang": Lang::Kn, "meant": "", "heard": "", "score": 0, "words": words})).unwrap()
}

/// The fares after these picks: at the last pick, after three lines of the learner, and paid.
fn ride(picks: &[bool]) -> Value {
    let lib = Library::built_in();
    let scene = lib.scenes.iter().find(|s| s.id == "bengaluru-auto").unwrap();
    let said = |act, place, offer| Said { act, place, offer, doubt: false };
    let clear = report(&[("ಮೆಜೆಸ್ಟಿಕ್ಗೆ", None), ("ಬರ್ತೀರಾ", None)]);
    let place = said(Act::Want, Place::Right, None);

    let (mut game, _) = Game::start(scene);
    game.step(scene, &said(Act::Greet, Place::None, None), Some(&clear));
    game.step(scene, &place, Some(&report(&[("ನಮ್ಮ", None), (WORD, Some(Proof::Alone)), ("ಬಸ್", None)])));
    for right in picks {
        let heard = report(&[(WORD, (!right).then_some(Proof::Together))]);
        let waits = game.asking().is_some();
        if game.drilled(WORD, *right) {
            game.come_down(scene);
        }
        if waits {
            game.settle(scene, Some(&heard));
        }
    }
    let now = game.asked;
    // Without a fare the learner says once more where to go. With one, the learner offers less.
    let third = if now == 0 { place } else { said(Act::Offer, Place::None, Some(150)) };
    game.step(scene, &third, Some(&clear));
    let after = game.asked;
    game.step(scene, &said(Act::Offer, Place::None, Some(160)), Some(&clear));
    json!({"now": now, "after": after, "paid": game.paid})
}

#[test]
fn the_fares_of_the_recorded_ride_are_the_fares_of_the_game() {
    let page: Value = serde_json::from_str(include_str!("../../../web/src/watch/pick.json")).unwrap();
    assert_eq!(page, json!({"right": ride(&[true]), "fixed": ride(&[false, true]), "never": ride(&[false])}));
}
