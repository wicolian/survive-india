//! Respect in the street: what a rude word costs, and what a kind one is worth.

use engine::*;
use strict_ear::Lang;

const KN: &str = include_str!("fixtures/tone-kn.json");

fn library() -> Library {
    let scenes = [("bengaluru-auto", include_str!("fixtures/bengaluru-auto.json"))];
    let lib = Library::read(&scenes, &[("kn-IN", include_str!("fixtures/kn-IN.json"))], &[], &[]);
    let lib = lib.with_manners(&[("kn-IN", KN), ("hi-IN", include_str!("fixtures/tone-hi.json"))]);
    assert!(lib.problems.is_empty(), "{:#?}", lib.problems);
    lib
}

fn said(act: Act, offer: Option<u32>) -> Said {
    Said { act, place: if act == Act::Want { Place::Right } else { Place::None }, offer, doubt: false }
}

fn at_the_price(scene: &Scene) -> Game {
    let (mut g, _) = Game::start(scene);
    g.step(scene, &said(Act::Want, None), None);
    assert!(g.asked > 0);
    g
}

#[test]
fn no_respect_holds_the_price_an_insult_raises_it_and_the_second_time_he_leaves() {
    let lib = library();
    let s = &lib.scenes[0];
    let start = at_the_price(s);
    for (tone, more) in [(Tone::Rude, 0), (Tone::Angry, 10)] {
        let mut g = start.clone();
        // The bid would have won. He is busy with the insult, and does not hear it.
        let turn = g.step_in_tone(s, &said(Act::Offer, Some(start.asked)), None, tone);
        assert_eq!((turn.mv, turn.mood, turn.price), (Move::Hold, Mood::Angry, Some(start.asked + more)), "{tone:?}");
        assert!(g.hurt() && !g.over());
        // He does not forget it by himself.
        assert_eq!(g.clone().step(s, &said(Act::Less, None), None).mood, Mood::Annoyed);
        let gone = g.step_in_tone(s, &said(Act::Other, None), None, Tone::Rude);
        assert_eq!((gone.mv, gone.mood, g.stage), (Move::NpcLeaves, Mood::Leaving, Stage::Lost), "{tone:?}");
    }
    // Before a price is named, the insult goes on the first price. That one never passes the price for an outsider.
    let (mut g, _) = Game::start(s);
    let turn = g.step_in_tone(s, &said(Act::Greet, None), None, Tone::Angry);
    assert_eq!((turn.mood, turn.price, g.asked), (Mood::Angry, None, 0));
    g.step(s, &said(Act::Want, None), None);
    assert_eq!(g.asked, (start.asked + 10).min(s.money.outsider));
}

#[test]
fn sorry_calms_him_takes_the_insult_off_the_price_and_works_once() {
    let lib = library();
    let s = &lib.scenes[0];
    let mut g = at_the_price(s);
    let before = g.asked;
    g.step_in_tone(s, &said(Act::Other, None), None, Tone::Angry);
    let calm = g.step_in_tone(s, &said(Act::Other, None), None, Tone::Sorry);
    assert_eq!((calm.mv, calm.price, calm.mood, g.hurt()), (Move::Counter, Some(before), Mood::Idle, false));
    // One more chance, and it is the last one.
    assert_eq!(g.step_in_tone(s, &said(Act::Other, None), None, Tone::Rude).mood, Mood::Angry);
    g.step_in_tone(s, &said(Act::Other, None), None, Tone::Sorry);
    assert_eq!(g.step_in_tone(s, &said(Act::Other, None), None, Tone::Rude).mv, Move::NpcLeaves);
    // Sorry for nothing changes nothing.
    let (mut polite, mut plain) = (at_the_price(s), at_the_price(s));
    let bid = said(Act::Offer, Some(200));
    assert_eq!(polite.step_in_tone(s, &bid, None, Tone::Sorry), plain.step(s, &bid, None));
}

#[test]
fn a_kind_word_makes_the_first_counter_offer_better_and_only_that_one() {
    let lib = library();
    let s = &lib.scenes[0];
    let (mut kind, mut plain) = (at_the_price(s), at_the_price(s));
    let no = said(Act::Less, None);
    let warm = kind.step_in_tone(s, &no, None, Tone::Polite);
    let cool = plain.step(s, &no, None);
    assert_eq!((warm.mood, cool.mood), (Mood::Happy, Mood::Idle));
    assert_eq!(kind.asked + 10, plain.asked);
    let floor = lowest_price(s.money, kind.local);
    for _ in 0..4 {
        kind.step_in_tone(s, &no, None, Tone::Polite);
        assert!(kind.asked >= floor, "a kind word never beats the lowest price");
    }
}

#[test]
fn the_lists_find_whole_words_and_the_worst_one_wins() {
    let lib = library();
    let tone = |lang, line: &str| lib.manners[&lang].find(line).map_or(Tone::Plain, |f| f.tone);
    for (line, want) in [
        ("ಅಣ್ಣ, ನೀನು ಎಷ್ಟು ತಗೋತೀಯ?", Tone::Rude),
        ("ಮೂರ್ಖ! ನೀನು ಯಾರು", Tone::Angry),
        ("ಅಣ್ಣ, ಮೆಜೆಸ್ಟಿಕ್ ಹೋಗ್ಬೇಕು", Tone::Polite),
        ("ಕ್ಷಮಿಸಿ ಅಣ್ಣ.", Tone::Sorry),
        // "neenu" is inside this word, and it is not the word.
        ("ನೀನುಗಳು ಇಲ್ಲ", Tone::Plain),
        ("ತುಂಬಾ ಜಾಸ್ತಿ ಆಯ್ತು", Tone::Plain),
    ] {
        assert_eq!(tone(Lang::Kn, line), want, "{line}");
    }
    assert_eq!(tone(Lang::Hi, "भैया, माफ़ करना।"), Tone::Sorry);
    assert_eq!(tone(Lang::Hi, "तू चलेगा?"), Tone::Rude);
    assert_eq!(tone(Lang::Hi, "तूफ़ान आ रहा है"), Tone::Plain, "a storm is not rude");

    // A loud voice makes no respect worse. Alone it proves nothing.
    let shout = Some(3.0);
    assert_eq!([Tone::Rude, Tone::Plain, Tone::Polite].map(|t| t.with_loudness(shout)), [Tone::Angry, Tone::Plain, Tone::Polite]);
    assert_eq!([Some(1.2), None, Some(f32::NAN)].map(|l| Tone::Rude.with_loudness(l)), [Tone::Rude; 3]);

    // The end card: a polite "you" for the rude one, and a kind word for an insult.
    let kn = &lib.manners[&Lang::Kn];
    let better = |line| kn.better(kn.find(line).map(|f| f.word)).unwrap().roman.as_str();
    assert_eq!((better("ನೀನು"), better("ಮೂರ್ಖ")), ("neevu", "anna"));
}

#[test]
fn a_list_that_would_call_our_own_lines_rude_is_left_out() {
    let scenes = [("bengaluru-auto", include_str!("fixtures/bengaluru-auto.json"))];
    let bad = KN.replace("ಏಯ್", "ಬಿಡಿ");
    let lib = Library::read(&scenes, &[("kn-IN", include_str!("fixtures/kn-IN.json"))], &[], &[]).with_manners(&[("kn-IN", &bad)]);
    assert!(lib.manners.is_empty() && lib.problems.iter().any(|p| p.contains("our own line")), "{:?}", lib.problems);
}

/// Saaras can write "tera" (your) for "terah" (13), and "chor" (thief) for "chaar" (4). A price must never sound like an
/// insult. The same word in any other place still counts.
#[test]
fn a_rude_word_that_can_be_a_number_does_not_count_next_to_a_price() {
    let lib = Library::built_in();
    let tone = |lang, line: &str| {
        let (manners, numbers) = (&lib.manners[&lang], lib.numbers(lang).unwrap());
        manners.find(&manners.without_numbers(line, numbers)).map(|f| f.tone)
    };
    for (lang, line, want) in [
        (Lang::Hi, "एक सौ तेरा रुपये", None),
        (Lang::Hi, "भैया, 100 तेरा ले लो", Some(Tone::Polite)),
        (Lang::Hi, "चोर सौ रुपये", None),
        (Lang::Pa, "ਚੋਰ ਸੌ ਰੁਪਏ", None),
        (Lang::Hi, "तेरा मीटर कहाँ है, सौ रुपये दूँगा", Some(Tone::Rude)),
        (Lang::Hi, "तू चोर है", Some(Tone::Angry)),
        // No number sounds like this one, so a price next to it does not save it.
        (Lang::Hi, "अबे सौ रुपये", Some(Tone::Rude)),
    ] {
        assert_eq!(tone(lang, line), want, "{line}");
    }
}
