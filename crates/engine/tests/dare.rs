//! The front page dares the player: "Can you get Manju below ₹200?" In a first ride that must be possible, and not automatic.

use engine::*;
use strict_ear::*;

/// A line with every word clear, or with two words that slipped.
fn ear(verdicts: &[Verdict]) -> Report {
    let words: Vec<WordReport> = verdicts.iter().map(|v| WordReport {
        meant: "ಅಣ್ಣ".into(), heard: "ಅಣ್ಣ".into(), verdict: *v, start: 0.0, end: 0.0, slip: None, aksharas: vec![], proof: None,
    }).collect();
    serde_json::from_value(serde_json::json!({"lang": Lang::Kn, "meant": "", "heard": "", "score": 0, "words": words})).unwrap()
}

/// Greets, names the place, and then says the first line that the street offers each time, or takes the first price.
fn pays(scene: &Scene, ear: &Report, bargains: bool) -> u32 {
    let said = |act, place, offer| Said { act, place, offer, doubt: false };
    let (mut game, _) = Game::start(scene);
    game.step(scene, &said(Act::Greet, Place::None, None), Some(ear));
    game.step(scene, &said(Act::Want, Place::Right, None), Some(ear));
    while !game.over() {
        let bid = game.hints(scene).first().and_then(|(_, bid)| *bid).filter(|_| bargains);
        game.step(scene, &said(if bid.is_some() { Act::Offer } else { Act::Yes }, Place::None, bid), Some(ear));
    }
    game.paid.expect("the ride has a price")
}

#[test]
fn a_clear_first_ride_wins_the_dare_and_the_first_price_or_unclear_words_do_not() {
    let lines: serde_json::Value = serde_json::from_str(include_str!("../../../web/src/site/literal/lines.json")).unwrap();
    for line in lines.as_array().unwrap() {
        let id = line["scene"].as_str().unwrap();
        let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../content/scenes/").to_string() + id + ".json";
        let scene: Scene = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
        let below = line["ride"]["below"].as_u64().unwrap_or_else(|| panic!("{id} has no dare")) as u32;
        let (clear, slips) = (ear(&[Verdict::Ok; 3]), ear(&[Verdict::Ok, Verdict::Slip, Verdict::Slip]));
        let won = pays(&scene, &clear, true);
        assert!(won < below, "{id}: a clear ride pays {won}, so nobody gets below {below}");
        let easy = pays(&scene, &clear, false).min(pays(&scene, &slips, true));
        assert!(easy >= below, "{id}: {easy} without clear bids, so below {below} is no dare");
    }
}
