//! The language of the street has a price. A bid in English is understood, joked about once, and never praised.

use edge::contract::TurnOut;
use edge::desk::Desk;
use edge::play::{Session, Street};
use edge::sound::Signer;
use engine::{Library, Scene};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;
use serde_json::{json, Value};
use std::cell::RefCell;
use std::rc::Rc;

const NOW: u64 = 1_800_000_000_000;

struct Town {
    sarvam: Sarvam<Mock>,
    library: Library,
    signer: Signer,
}

impl Town {
    fn new(chat: impl Fn(&Value) -> String + 'static) -> Town {
        Town { sarvam: Sarvam::new(Mock::default().chat(chat), "k"), library: Library::built_in(), signer: Signer::new("k") }
    }

    async fn at_a_price(&self, scene: &Scene) -> (Session, TurnOut) {
        let street = Street { desk: Desk::new(&self.sarvam, &self.library), signer: &self.signer };
        let (mut session, _) = street.start(scene, "ride".into(), "en-IN", NOW);
        let line = scene.hints.iter().find(|h| h.id == "want-1").unwrap();
        let out = self.say(&mut session, &line.text).await;
        assert!(out.money.asked > 0);
        (session, out)
    }

    /// Something of their own, and not a line of the screen.
    async fn say(&self, session: &mut Session, said: &str) -> TurnOut {
        let street = Street { desk: Desk::new(&self.sarvam, &self.library), signer: &self.signer };
        street.turn(session, &speech(said), None, NOW + 1).await.unwrap()
    }
}

/// The ride of 28 Dec 2026: "You speak Kannada, so give 180 rupees", twice, to a player who had spoken English.
#[tokio::test]
async fn an_english_bid_gets_one_joke_and_the_price_comes_down_for_the_language_of_the_street() {
    let town = Town::new(|_| "not json".into());
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, quote) = town.at_a_price(scene).await;
    let asked = quote.money.asked;
    let mut lines = vec![quote.npc.text];
    let first = town.say(&mut session, "200 ಇಸ್ ಟೂ ಮಚ್ ಬ್ರದರ್. ಐ ಆಮ್ ಎ ಪೂರ್ ಸ್ಟೂಡೆಂಟ್. ಪ್ಲೀಸ್, 110.").await;
    assert_eq!((first.money.asked, first.npc.meaning.as_str()), (asked, format!("{asked} rupees. Ask me in Kannada and it costs less!").as_str()));
    let second = town.say(&mut session, "ವಿಲ್ ಯು ಕಮ್ ಫಾರ್ 120 ರುಪೀಸ್").await;
    assert_eq!(second.money.asked, asked);
    let kannada = town.say(&mut session, "ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ ಅಣ್ಣ").await;
    assert!(kannada.money.asked < asked);
    for out in [&first, &second, &kannada] {
        lines.push(out.npc.text.clone());
    }
    let about = |out: &TurnOut| out.npc.meaning.contains("Kannada");
    assert!(!about(&second), "{}", second.npc.meaning);
    assert!((1..lines.len()).all(|i| !lines[..i].contains(&lines[i])), "{lines:?}");
}

/// He understands the number: a fair bid in English is a deal.
#[tokio::test]
async fn a_fair_bid_in_english_is_a_deal() {
    let town = Town::new(|_| "not json".into());
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, quote) = town.at_a_price(scene).await;
    let out = town.say(&mut session, &format!("ಐ ವಿಲ್ ಗಿವ್ ಯು {}", quote.money.asked)).await;
    assert_eq!(out.receipt.map(|r| r.paid), Some(quote.money.asked));
}

/// With no model he has two or three sentences for a moment. None comes again while another one fits.
#[tokio::test]
async fn he_does_not_say_one_sentence_twice_while_he_has_another() {
    let town = Town::new(|_| "not json".into());
    for scene in &town.library.scenes {
        let (mut session, _) = town.at_a_price(scene).await;
        let no = &scene.hints.iter().find(|h| h.id == "no-1").unwrap().text;
        let mut counters: Vec<String> = vec![];
        for _ in 0..4 {
            town.say(&mut session, no).await;
        }
        let names = |l: &String| Library::names_the_language(scene.lang, l);
        for mv in [engine::Move::Counter, engine::Move::Hold] {
            let lines = &scene.lines[&mv];
            let said: Vec<&String> = session.said.iter().filter(|s| lines.iter().any(|l| l.text == **s)).collect();
            assert!(said.len() < 2 || said[0] != said[1], "{}: {said:?}", scene.id);
            counters.extend(said.into_iter().cloned());
        }
        assert!(counters.len() >= 2 && counters.iter().filter(|l| names(l)).count() <= 1, "{}: {counters:?}", scene.id);
    }
}

/// The praise of the model passes for a line of the street only, and once.
#[tokio::test]
async fn the_model_praises_only_a_line_of_the_street_and_only_once() {
    let town = Town::new(|b| {
        let fields = &b["response_format"]["json_schema"]["schema"]["properties"];
        if fields.get("act").is_some() {
            return "not json".into();
        }
        json!({"line": "ನಿಮ್ಮ ಕನ್ನಡ ಚೆನ್ನಾಗಿದೆ, {price} ರೂಪಾಯಿ", "meaning": "Your Kannada is good, {price} rupees"}).to_string()
    });
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, quote) = town.at_a_price(scene).await;
    let praised = |out: &TurnOut| out.npc.meaning.contains("Your Kannada is good");
    let already = praised(&quote);
    let hindi = town.say(&mut session, "ಭಯ್ಯಾ ಥೋಡಾ ಕಮ್ ಕರೋ").await;
    assert!(!praised(&hindi) && hindi.money.asked == quote.money.asked);
    let one = town.say(&mut session, "ಅಣ್ಣ, ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ").await;
    let two = town.say(&mut session, "ಅಣ್ಣ, ಇನ್ನೂ ಕಡಿಮೆ ಮಾಡಿ").await;
    assert_eq!([already, praised(&one), praised(&two)].iter().filter(|p| **p).count(), 1);
}

/// The ride of 28 Dec 2026: "Where is your house?" was said well, Saaras joined two words into "in your house", and he
/// answered "You want to go to your home?". A line of ours that was said well reaches him as our line.
#[tokio::test]
async fn a_line_said_well_is_answered_as_that_line_also_when_two_words_were_joined() {
    let told = Rc::new(RefCell::new(vec![]));
    let seen = told.clone();
    let town = Town::new(move |b| {
        seen.borrow_mut().push(b["messages"].to_string());
        "not json".into()
    });
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let street = Street { desk: Desk::new(&town.sarvam, &town.library), signer: &town.signer };
    let (mut session, _) = street.start_again(scene, "ride".into(), "en-IN", NOW, Some(&[]), vec![]);
    let mut line = session.say[0].clone();
    line.text = "ನಿಮ್ಮ ಮನೆ ಎಲ್ಲಿ?".into();
    let id = line.id.clone();
    session.say = vec![line];
    let out = street.turn(&mut session, &speech("ನಿಮ್ಮ ಮನೆಯಲ್ಲಿ"), Some(&id), NOW + 1).await.unwrap();
    let ear = out.ear.unwrap();
    assert!(ear.words.iter().all(|w| w.verdict == strict_ear::Verdict::Ok), "{:?}", ear.words);
    let told = told.borrow();
    assert!(told.iter().any(|m| m.contains("ನಿಮ್ಮ ಮನೆ ಎಲ್ಲಿ")) && !told.iter().any(|m| m.contains("ಮನೆಯಲ್ಲಿ")), "{told:?}");
}

/// "vil yu kam faar 120" under "Manju heard" reads like a mistake of the player. The app shows what it says instead.
#[tokio::test]
async fn english_in_the_letters_of_the_street_is_marked_and_kannada_is_not() {
    let town = Town::new(|_| "not json".into());
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, _) = town.at_a_price(scene).await;
    let mut heard = async |said: &str| town.say(&mut session, said).await.heard.map(|h| (h.english, h.meaning));
    assert_eq!(heard("ಕ್ಯಾನ್ ಯು ಗಿವ್ ಮಿ ದಿಸ್").await, Some((true, None)));
    assert_eq!(heard("ಇವತ್ತು ತುಂಬಾ ಮಳೆ").await, Some((false, None)));
}

/// A question can be read as a discount request or as small talk. Either way he answers it first, and invites only once.
#[tokio::test]
async fn an_odd_offer_gets_an_answer_before_the_invitation() {
    for act in ["other", "less"] {
        let town = Town::new(move |b| {
            let said = b["messages"][1]["content"].as_str().unwrap();
            if !said.contains("song") {
                return "not json".into();
            }
            if b["response_format"]["json_schema"]["schema"]["properties"].get("act").is_some() {
                return json!({"act": act, "place": "none", "offer": null, "off": null}).to_string();
            }
            json!({"line": "ಹಾಡಿಗೆ ಹಾರ್ನ್ ಉಚಿತ!", "meaning": "Free horn accompaniment!"}).to_string()
        });
        let scene = town.library.scene("bengaluru-auto").unwrap();
        let (mut session, quote) = town.at_a_price(scene).await;
        let out = town.say(&mut session, "Can I sing you a song for a discount?").await;
        assert_eq!(out.money.asked, quote.money.asked);
        assert_eq!(out.npc.text, "ಹಾಡಿಗೆ ಹಾರ್ನ್ ಉಚಿತ! ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿದ್ರೆ ಕಡಿಮೆ ಆಗುತ್ತೆ!");
        assert_eq!(out.npc.meaning, "Free horn accompaniment! Ask me in Kannada and it costs less!");
        let next = town.say(&mut session, "Will you come for 120 rupees?").await;
        assert_eq!(next.money.asked, quote.money.asked);
        assert!(!next.npc.meaning.contains("Kannada"));
    }
}

/// The voice says the number in full. A model line that only fits with a placeholder would keep the player waiting.
#[tokio::test]
async fn a_long_quote_gives_way_to_a_short_one_with_the_same_fare() {
    let town = Town::new(|b| {
        if b["response_format"]["json_schema"]["schema"]["properties"].get("act").is_some() {
            return "not json".into();
        }
        json!({"line": "ಮೆಜೆಸ್ಟಿಕ್ ಕಡೆ ಟ್ರಾಫಿಕ್ ತುಂಬಾ ಇದೆ {price} ರೂಪಾಯಿ", "meaning": "So much traffic to Majestic, {price} rupees"}).to_string()
    });
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (_, quote) = town.at_a_price(scene).await;
    let fare = town.library.numbers(scene.lang).unwrap().say(quote.money.asked).unwrap();
    assert!(quote.npc.text.contains(fare) && quote.npc.meaning.contains(&quote.money.asked.to_string()));
    assert!(quote.npc.text.split_whitespace().count() <= 7, "{}", quote.npc.text);
}

/// When a whole answer leaves no room to repeat the fare, the player should still hear the answer.
#[tokio::test]
async fn a_question_keeps_its_answer_when_the_fare_would_make_it_too_long() {
    let town = Town::new(|b| {
        if !b["messages"][1]["content"].as_str().unwrap().contains("ಟ್ರಾಫಿಕ್") ||
            b["response_format"]["json_schema"]["schema"]["properties"].get("act").is_some() {
            return "not json".into();
        }
        json!({"line": "ಇಲ್ಲಿ ಯಾವಾಗಲೂ ರಸ್ತೆಯಲ್ಲಿ ತುಂಬಾ ವಾಹನಗಳಿರುತ್ತವೆ!", "meaning": "The road is always busy here!"}).to_string()
    });
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, quote) = town.at_a_price(scene).await;
    let out = town.say(&mut session, "ದಾರಿಯಲ್ಲಿ ಟ್ರಾಫಿಕ್ ಇದೆಯಾ?").await;
    assert_eq!(out.money.asked, quote.money.asked);
    assert_eq!(out.npc.meaning, "The road is always busy here!");
    assert_eq!(out.npc.text, "ಇಲ್ಲಿ ಯಾವಾಗಲೂ ರಸ್ತೆಯಲ್ಲಿ ತುಂಬಾ ವಾಹನಗಳಿರುತ್ತವೆ!");
}

/// A lower request is still a counter. Agreement in either the spoken words or the caption would contradict it.
#[tokio::test]
async fn a_counter_that_sounds_like_a_deal_uses_the_scene_fare_instead() {
    for (line, meaning) in [
        ("ಅಷ್ಟು ಸಾಕು ಬಿಡಿ", "My price is lower now"),
        ("ಒಪ್ಪಿದೆ!", "My price is lower now"),
        ("ಆಯ್ತು, ಅಷ್ಟೇ", "My price is lower now"),
        ("ಸ್ವಲ್ಪ ಇಳಿಸಿದ್ದೀನಿ", "Certainly, that much is enough."),
        ("ಇಲ್ಲ, ದರ ಕಡಿಮೆ ಮಾಡಲ್ಲ", "My price is lower now"),
        ("ಸ್ವಲ್ಪ ಇಳಿಸಿದ್ದೀನಿ", "No, I won't lower the rate."),
    ] {
        let town = Town::new(move |b| {
            if !b["messages"][1]["content"].as_str().unwrap().contains("ಕೊಡ್ತೀನಿ")
                || b["response_format"]["json_schema"]["schema"]["properties"].get("act").is_some()
            {
                return "not json".into();
            }
            json!({"line": line, "meaning": meaning}).to_string()
        });
        let scene = town.library.scene("bengaluru-auto").unwrap();
        let (mut session, quote) = town.at_a_price(scene).await;
        let out = town.say(&mut session, "ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ").await;
        assert!(out.receipt.is_none() && 120 < out.money.asked && out.money.asked < quote.money.asked);
        let price = town.library.numbers(scene.lang).unwrap().say(out.money.asked).unwrap();
        assert!(scene.lines[&engine::Move::Counter].iter().any(|l| {
            out.npc.text == l.text.replace(engine::PRICE, price)
                && out.npc.meaning == engine::pick(&l.meaning, engine::EN).replace(engine::PRICE, &out.money.asked.to_string())
        }), "{line}: {} ({})", out.npc.text, out.npc.meaning);
    }
}

/// The price can stand, or the offer can be far too low. Neither means yes. A real deal still allows agreement.
#[tokio::test]
async fn a_held_price_keeps_its_meaning_in_every_street_language() {
    use edge::desk::{Feel, Past};
    use engine::{Mood, Move, Tone};
    let answer = Rc::new(RefCell::new(String::new()));
    let reply = answer.clone();
    let town = Town::new(move |_| reply.borrow().clone());
    let desk = Desk::new(&town.sarvam, &town.library);
    for (id, line) in [
        ("bengaluru-auto", "ಅಷ್ಟು ಸಾಕು"),
        ("chennai-auto", "போதும்"),
        ("hyderabad-auto", "చాలు"),
        ("kochi-auto", "മതി"),
        ("mumbai-auto", "पुरे"),
        ("kolkata-taxi", "দিলেই হবে"),
        ("ahmedabad-auto", "ચાલશે"),
        ("delhi-auto", "काफी हैं"),
        ("amritsar-auto", "ਬਹੁਤ ਨੇ"),
        ("bhubaneswar-auto", "ଦେଲେ ହେବ"),
    ] {
        let scene = town.library.scene(id).unwrap();
        *answer.borrow_mut() = json!({"line": line, "meaning": "Fine"}).to_string();
        for mv in [Move::Hold, Move::TooLow, Move::Agree] {
            let words = desk.word(scene, mv, Mood::Idle, Feel::Visitor, Tone::Plain, "120", engine::EN, 200, None, Past::default()).await;
            assert_eq!(words.is_some(), mv == Move::Agree, "{id} {mv:?}: {words:?}");
        }
    }
}

/// A plain command to a stranger slipped into the answer to the song offer.
#[tokio::test]
async fn a_customer_gets_the_respectful_imperative_even_in_a_joke() {
    use edge::desk::{Feel, Past};
    use engine::{Mood, Move, Tone};
    for (line, allowed) in [("ಮೊದಲು ದುಡ್ಡು ಕೊಡು!", false), ("ಇಲ್ಲಿ ಬಾ", false), ("ಮೊದಲು ದುಡ್ಡು ಕೊಡಿ!", true), ("ಇಲ್ಲಿ ಬನ್ನಿ", true)] {
        let town = Town::new(move |_| json!({"line": line, "meaning": "Please!"}).to_string());
        let scene = town.library.scene("bengaluru-auto").unwrap();
        let desk = Desk::new(&town.sarvam, &town.library);
        let reply = desk.word(scene, Move::Nudge, Mood::Happy, Feel::Visitor, Tone::Plain, "Can I sing?", engine::EN, 200, None, Past::default()).await;
        assert_eq!(reply.is_some(), allowed, "{line}");
    }
}
