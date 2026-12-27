//! The bargain as a player meets it.

use engine::*;
use strict_ear::*;

fn library() -> Library {
    let scenes = [("bengaluru-auto", include_str!("fixtures/bengaluru-auto.json"))];
    let numbers = [("kn-IN", include_str!("fixtures/kn-IN.json"))];
    let lib = Library::read(&scenes, &numbers, &[], &[]);
    assert!(lib.problems.is_empty(), "{:#?}", lib.problems);
    lib
}

fn said(act: Act) -> Said {
    Said { act, place: if act == Act::Want { Place::Right } else { Place::None }, offer: None, doubt: false }
}

fn bid(offer: u32) -> Said {
    Said { offer: Some(offer), ..said(Act::Offer) }
}

/// A report of words: (meant, heard, verdict).
fn ear(words: &[(&str, &str, Verdict)]) -> Report {
    let words = words.iter().map(|(meant, heard, verdict)| WordReport {
        meant: meant.to_string(), heard: heard.to_string(), verdict: *verdict, start: 0.0, end: 0.0,
        slip: (*verdict == Verdict::Slip).then(|| Slip { kind: SlipKind::Retroflex, at: vec![1], rival: true }),
        aksharas: vec![], proof: None,
    });
    // As JSON, so that a new field in the ear's report does not touch these tests.
    let words: Vec<WordReport> = words.collect();
    serde_json::from_value(serde_json::json!({"lang": Lang::Kn, "meant": "", "heard": "", "score": 0, "words": words})).unwrap()
}

fn clean() -> Report {
    ear(&[("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", Verdict::Ok), ("ಅಣ್ಣ", "ಅಣ್ಣ", Verdict::Ok)])
}

fn rough() -> Report {
    ear(&[("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", Verdict::Ok), ("ಅಣ್ಣ", "ಅನ್ನ", Verdict::Slip), ("ಬನ್ನಿ", "ಬನಿ", Verdict::Slip)])
}

/// Greets and names the place, each with this ear report. Gives the game at the first price.
fn to_the_price(scene: &Scene, ear: &Report) -> Game {
    let (mut g, hello) = Game::start(scene);
    assert_eq!((hello.mv, g.asked), (Move::Greet, 0));
    assert_eq!(g.step(scene, &said(Act::Greet), Some(ear)).mv, Move::AskWant);
    let quote = g.step(scene, &said(Act::Want), Some(ear));
    assert_eq!((quote.mv, quote.price), (Move::Quote, Some(g.asked)));
    g
}

#[test]
fn a_person_who_sounds_local_gets_a_lower_price_and_a_doubt_costs_nothing() {
    let lib = library();
    let s = &lib.scenes[0];
    let (good, bad) = (to_the_price(s, &clean()), to_the_price(s, &rough()));
    assert!(good.asked < bad.asked, "{} and {}", good.asked, bad.asked);

    let (mut g, _) = Game::start(s);
    let before = g.local;
    let unsure = ear(&[("ಅಣ್ಣ", "ಅನ್ನ", Verdict::Unsure), ("ಬನ್ನಿ", "", Verdict::Missing)]);
    g.step(s, &said(Act::Greet), Some(&unsure));
    assert_eq!(g.local, before);
}

/// The ear can be wrong about one word. That must not cost money or patience, and neither must a doubt.
#[test]
fn one_alarm_alone_on_a_line_changes_no_price_and_no_patience() {
    let lib = library();
    let s = &lib.scenes[0];
    let talk = |third: Verdict| {
        let report = ear(&[("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", Verdict::Ok), ("ಬನ್ನಿ", "ಬನ್ನಿ", Verdict::Ok), ("ಅಣ್ಣ", "ಅನ್ನ", third)]);
        let mut g = to_the_price(s, &report);
        let mut answers = vec![(Some(g.asked), Mood::Idle)];
        for offer in [150, 160, 20] {
            let turn = g.step(s, &bid(offer), Some(&report));
            answers.push((turn.price, turn.mood));
        }
        let local = g.local;
        g.drilled("ಅಣ್ಣ", true);
        (answers, local, g.fixed.len())
    };
    let (clean, alarm, doubt) = (talk(Verdict::Ok), talk(Verdict::Slip), talk(Verdict::Unsure));
    assert_eq!((&clean.0, clean.1), (&alarm.0, alarm.1));
    assert_eq!((&clean.0, clean.1), (&doubt.0, doubt.1));
    assert_eq!((alarm.2, doubt.2), (1, 0), "the player can still drill the word");
}

#[test]
fn a_fair_bid_wins_and_nobody_pays_more_than_the_price_on_the_table() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = to_the_price(s, &clean());
    let first = g.asked;
    let counter = g.step(s, &bid(150), None);
    assert_eq!(counter.mv, Move::Counter);
    assert!(counter.price.unwrap() < first);
    let deal = g.step(s, &bid(400), None);
    assert_eq!((deal.mv, g.stage, g.paid), (Move::Agree, Stage::Won, counter.price));
    assert_eq!(g.turns_left(), 0);
}

#[test]
fn walking_away_works_once() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = to_the_price(s, &clean());
    let first = g.asked;
    let back = g.step(s, &said(Act::Leave), None);
    assert_eq!(back.mv, Move::CallBack);
    assert!(back.price.unwrap() < first);
    assert_eq!(g.step(s, &said(Act::Leave), None).mv, Move::Bye);
    assert_eq!((g.stage, g.paid), (Stage::Lost, None));
}

#[test]
fn insults_and_endless_talk_end_the_ride() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = to_the_price(s, &clean());
    let moves: Vec<Move> = (0..3).map(|_| g.step(s, &bid(20), None).mv).collect();
    assert_eq!(moves, [Move::TooLow, Move::TooLow, Move::NpcLeaves]);
    assert_eq!(g.stage, Stage::Lost);

    let (mut g, _) = Game::start(s);
    let last = (0..MOST_TURNS).map(|_| g.step(s, &said(Act::Other), None)).last().unwrap();
    assert_eq!((last.mv, g.stage), (Move::NpcLeaves, Stage::Lost));
}

#[test]
fn a_trap_word_makes_the_character_react_once_and_costs_no_place_in_the_talk() {
    let lib = library();
    let s = &lib.scenes[0];
    let (mut g, _) = Game::start(s);
    g.step(s, &said(Act::Greet), None);
    let lizard = ear(&[("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", Verdict::Slip)]);
    let turn = g.step(s, &said(Act::Want), Some(&lizard));
    assert_eq!(turn.mv, Move::Misheard);
    assert_eq!(s.traps[turn.trap.unwrap()].prop, "lizard");
    assert_eq!((g.stage, g.asked), (Stage::Want, 0));
    // The same slip again: the talk goes on.
    assert_eq!(g.step(s, &said(Act::Want), Some(&lizard)).mv, Move::Quote);

    // An unsure ear never springs a trap.
    let (mut g, _) = Game::start(s);
    let unsure = ear(&[("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", Verdict::Unsure)]);
    assert_ne!(g.step(s, &said(Act::Want), Some(&unsure)).mv, Move::Misheard);
}

/// A right word that is said fast can sound like its neighbour when it is cut out alone. Nobody pays for that.
#[test]
fn a_slip_that_only_the_word_alone_shows_counts_after_a_second_try_and_never_before() {
    let lib = library();
    let s = &lib.scenes[0];
    let slip = |proof: Proof| {
        let mut r = ear(&[("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", Verdict::Ok), ("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", Verdict::Slip)]);
        r.words[1].proof = Some(proof);
        r
    };
    let (alone, together) = (slip(Proof::Alone), slip(Proof::Together));
    let right = ear(&[("ಹಳ್ಳಿ", "ಹಳ್ಳಿ", Verdict::Ok)]);
    let rest = ear(&[("ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", Verdict::Ok)]);
    // A bid in the bargain, with a lizard in it. The driver is puzzled, and the bid waits.
    let asked = |g: &mut Game| {
        let (price, stage) = (g.asked, g.stage);
        let turn = g.step(s, &said(Act::Less), Some(&alone));
        assert_eq!((turn.mv, turn.mood, s.traps[turn.trap.unwrap()].prop.as_str()), (Move::Misheard, Mood::Confused, "lizard"));
        assert_eq!((g.asking(), g.asked, g.stage), (Some("ಹಳ್ಳಿ"), price, stage));
    };

    // Right, the same doubt again, or no try at all: the driver answers the bid, and the word is forgotten.
    for second in [Some(&right), Some(&alone), None] {
        let mut g = to_the_price(s, &clean());
        let mut same = g.clone();
        asked(&mut g);
        let (how, turn) = g.settle(s, second).unwrap();
        assert_eq!((how, turn.unwrap()), (Asked::Cleared, same.step(s, &said(Act::Less), Some(&rest))), "{second:?}");
        assert_eq!((g.asked, g.asking()), (same.asked, None));
        assert!(!g.drilled("ಹಳ್ಳಿ", true), "nothing is saved, so nothing can be fixed");
        assert_ne!(g.step(s, &said(Act::Less), Some(&alone)).mv, Move::Misheard, "never a second question");
    }
    // Who speaks on instead is not asked again either.
    let mut g = to_the_price(s, &clean());
    asked(&mut g);
    assert_ne!(g.step(s, &said(Act::Less), Some(&alone)).mv, Move::Misheard);

    // The slip is there again, and now not only in the word alone.
    let mut g = to_the_price(s, &clean());
    asked(&mut g);
    let price = g.asked;
    let (how, turn) = g.settle(s, Some(&together)).unwrap();
    assert_eq!((how, turn.unwrap().mv, g.asked), (Asked::Confirmed, Move::Misheard, price));
    assert!(g.drilled("ಹಳ್ಳಿ", true), "now it is a slip like any other");
}

#[test]
fn a_word_that_was_fixed_is_on_the_receipt_once() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = to_the_price(s, &rough());
    let before = g.local;
    g.drilled("ಅಣ್ಣ", false);
    assert!(g.fixed.is_empty());
    g.drilled("ಅಣ್ಣ", true);
    g.drilled("ಅಣ್ಣ", true);
    g.drilled("ನಮಸ್ಕಾರ", true);
    assert_eq!(g.fixed.iter().map(|f| f.meant.as_str()).collect::<Vec<_>>(), ["ಅಣ್ಣ"]);
    assert_eq!(g.local, before + 4);
}

/// The price comes down when a slip is fixed. A player who slips on one word again and again must not ride for nothing.
#[test]
fn a_fixed_word_lowers_the_price_once_and_never_below_the_lowest() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = to_the_price(s, &rough());
    let first = g.asked;
    assert!(g.drilled("ಅಣ್ಣ", true));
    g.come_down(s);
    assert_eq!(g.asked, first - 10);
    g.step(s, &said(Act::Other), Some(&rough()));
    assert!(!g.drilled("ಅಣ್ಣ", true), "the same word again");

    for _ in 0..50 {
        g.come_down(s);
    }
    assert_eq!(g.asked, lowest_price(s.money, g.local));
    g.step(s, &said(Act::Yes), None);
    let paid = g.paid;
    g.come_down(s);
    assert_eq!((g.asked, g.paid), (paid.unwrap(), paid), "a deal is a deal");
}

/// Every order of lines keeps the rules of money, and the player always has a line to say.
#[test]
fn money_rules_hold_in_every_talk() {
    let lib = library();
    let s = &lib.scenes[0];
    let numbers = lib.numbers(s.lang).unwrap();
    let acts = [
        said(Act::Greet), said(Act::Want), said(Act::Yes), said(Act::No), said(Act::Less), said(Act::Leave),
        said(Act::Other), said(Act::Unclear), bid(5), bid(120), bid(155), bid(185), bid(1_000),
        Said { doubt: true, ..bid(190) },
    ];
    let mut seed = 7u32;
    let mut won = 0;
    for _ in 0..3_000 {
        let (mut g, _) = Game::start(s);
        while !g.over() {
            assert!(!g.hints(s).is_empty());
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let line = &acts[(seed >> 16) as usize % acts.len()];
            let report = [None, Some(clean()), Some(rough())][(seed >> 8) as usize % 3].clone();
            let before = g.asked;
            let turn = g.step(s, line, report.as_ref());
            assert!(before == 0 || g.asked <= before, "the price went up");
            assert_eq!(turn.price.is_some(), turn.mv.has_price());
            if let Some(p) = turn.price {
                assert!(numbers.say(p).is_some(), "{p} has no words");
                assert!(p >= s.money.floor && p <= s.money.outsider, "{p}");
            }
            if let Some(paid) = g.paid {
                won += 1;
                assert!(paid <= before && matches!(line.act, Act::Yes | Act::Offer) && !(line.doubt), "{line:?}");
                assert!(line.offer.is_none_or(|o| paid <= o));
            }
        }
    }
    assert!(won > 100);
}

/// The price in the offer that the player can say next. `None`: no offer is suggested.
fn suggested(g: &Game, s: &Scene) -> Option<u32> {
    g.hints(s).into_iter().find_map(|(_, bid)| bid)
}

/// "Will you come to Majestic for 170?" He says 260. To suggest 150 now would take back what the player said.
#[test]
fn a_suggested_offer_is_never_less_than_what_the_player_offered() {
    let lib = library();
    let s = &lib.scenes[0];
    let numbers = lib.numbers(s.lang).unwrap();
    let ask = s.hints.iter().find(|h| h.id == "want-1").unwrap();
    let line = from_hint(ask, None, 1.0, "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ನೂರ ಎಪ್ಪತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", s, numbers).unwrap();

    let (mut g, _) = Game::start(s);
    assert_eq!(g.step(s, &line, None).mv, Move::Quote);
    assert_eq!(suggested(&g, s), Some(170), "he asks {}", g.asked);
    // A lower bid after it does not bring the suggestion down either.
    g.step(s, &bid(120), None);
    assert_eq!(suggested(&g, s), Some(180), "he asks {}", g.asked);

    // "Not 300, 200." He says 200 back. A yes is the next step, and not 150 or 190.
    let mut g = to_the_price(s, &clean());
    let back = g.step(s, &Said { doubt: true, ..bid(200) }, None);
    assert_eq!((back.mv, back.price), (Move::Counter, Some(200)));
    assert_eq!(suggested(&g, s), None);
    assert_eq!(g.hints(s)[0].0.says, Says::Yes);
}

/// The first person who had never seen the game was asked to say nine words for the first offer: "I need money for milk and
/// vegetables too, brother. Make it 150 rupees."
#[test]
fn the_first_offer_is_a_short_line_and_a_longer_one_comes_after_a_better_price() {
    let lib = library();
    let s = &lib.scenes[0];
    let level = |g: &Game| g.hints(s).iter().find(|(h, _)| h.says == Says::Offer).map(|(h, _)| h.level);
    // However many turns it took to get to the price.
    for lost in 0..4 {
        let (mut g, _) = Game::start(s);
        for _ in 0..lost {
            g.step(s, &said(Act::Other), None);
        }
        assert_eq!(g.step(s, &said(Act::Want), None).mv, Move::Quote, "{lost}");
        assert_eq!(level(&g), Some(1), "{lost} turns before the price");
        assert_eq!(g.step(s, &bid(150), None).mv, Move::Counter);
        assert_eq!(level(&g), Some(2), "{lost} turns before the price");
    }
}

/// "For the people of our lizard, 150 rupees." The village was not right, and the price was.
#[test]
fn a_bid_with_a_wrong_word_in_it_counts_when_the_price_was_clear() {
    let lib = library();
    let s = &lib.scenes[0];
    let line = |village: Verdict, fifty: (&str, Verdict)| {
        let heard = if village == Verdict::Slip { "ಹಲ್ಲಿ" } else { "ಹಳ್ಳಿ" };
        let words = [("ನಮ್ಮ", "ನಮ್ಮ", Verdict::Ok), ("ಹಳ್ಳಿ", heard, village), ("ಜನಕ್ಕೆ", "ಜನಕ್ಕೆ", Verdict::Ok), ("ನೂರ", "ನೂರ", Verdict::Ok), ("ಐವತ್ತು", fifty.0, fifty.1), ("ರೂಪಾಯಿ", "ರೂಪಾಯಿ", Verdict::Ok), ("ಮಾಡಿ", "ಮಾಡಿ", Verdict::Ok)];
        Report { meant: "ನಮ್ಮ ಹಳ್ಳಿ ಜನಕ್ಕೆ ನೂರ ಐವತ್ತು ರೂಪಾಯಿ ಮಾಡಿ".into(), ..ear(&words) }
    };
    let (fifty, lost) = (("ಐವತ್ತು", Verdict::Ok), ("", Verdict::Missing));
    let start = to_the_price(s, &clean());
    let (mut right, mut slipped) = (start.clone(), start.clone());
    let (a, b) = (right.step(s, &bid(150), Some(&line(Verdict::Ok, fifty))), slipped.step(s, &bid(150), Some(&line(Verdict::Slip, fifty))));
    assert_eq!(s.traps[b.trap.expect("he makes his joke")].meant, "ಹಳ್ಳಿ");
    assert_eq!((b.mv, b.asks_price), (a.mv, false));
    assert!(slipped.asked < start.asked && b.price == Some(slipped.asked), "{b:?}");
    assert!(slipped.drilled("ಹಳ್ಳಿ", true), "the word is still there to practise");

    // The number was lost: he asks for the number, and no price moves. Then the number alone is the bid.
    for (village, joke) in [(Verdict::Slip, true), (Verdict::Ok, false)] {
        let mut g = start.clone();
        let turn = g.step(s, &said(Act::Other), Some(&line(village, lost)));
        assert_eq!((turn.asks_price, turn.trap.is_some(), turn.price), (true, joke, None));
        assert_eq!((g.asks_price(), g.asked), (Some(150), start.asked));
        let number = Report { meant: "ನೂರ ಐವತ್ತು ರೂಪಾಯಿ".into(), ..ear(&[("ನೂರ", "ನೂರ", Verdict::Ok), ("ಐವತ್ತು", "ಐವತ್ತು", Verdict::Ok)]) };
        let turn = g.step(s, &bid(150), Some(&number));
        assert!(!turn.asks_price && g.asks_price().is_none() && g.asked < start.asked, "{turn:?}");
    }

    // A refusal that sounds like a part of our line is a refusal, and not a price.
    let mut g = start.clone();
    assert!(!g.step(s, &said(Act::No), Some(&line(Verdict::Slip, lost))).asks_price);
}
