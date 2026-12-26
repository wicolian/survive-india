//! "Practise your own talk" against the mock: a wish becomes a talk, and the person reacts to what was heard.

use edge::contract::{Fail, OwnTurn};
use edge::desk::{Desk, LONGEST_CLIP};
use edge::play::Street;
use edge::sound::Signer;
use edge::talk::{worst_wish, Kind, OwnTalk, Planned, Topic};
use engine::Library;
use sarvam::mock::{own_talk, speech, Mock};
use sarvam::Sarvam;
use serde_json::{json, Value};
use std::cell::Cell;
use strict_ear::Lang;

const CHAT: &str = "/v2/chat/completions";

fn asks(body: &Value, field: &str) -> bool {
    body["response_format"]["json_schema"]["schema"]["properties"].get(field).is_some()
}

struct Room {
    sarvam: Sarvam<Mock>,
    library: Library,
    signer: Signer,
}

impl Room {
    fn new(chat: impl Fn(&Value) -> String + 'static) -> Room {
        Room { sarvam: Sarvam::new(Mock::default().chat(chat), "k"), library: Library::built_in(), signer: Signer::new("k") }
    }

    fn street(&self) -> Street<'_, Mock> {
        Street { desk: Desk::new(&self.sarvam, &self.library), signer: &self.signer }
    }

    async fn talk(&self, lang: Lang) -> OwnTalk {
        let street = self.street();
        let scene = street.player_of(lang).unwrap();
        let Ok(Planned::Talk(plan, topic)) = street.desk.plan_talk("my tap is broken", scene, "en-IN").await else { panic!("no plan") };
        assert_eq!(topic, Topic::Other);
        street.own_talk(plan, topic, scene, "en-IN").await.unwrap()
    }
}

/// Says the line of this turn, or the word it waits for, with one word changed on the way.
async fn say(room: &Room, own: &mut OwnTalk, change: Option<(&str, &str)>) -> OwnTurn {
    let text = own.talk.waiting.as_ref().map_or_else(|| own.plan.lines[own.talk.at].clone(), |w| w.word.clone());
    let said = change.map_or(text.clone(), |(a, b)| text.replace(a, b));
    room.street().own_turn(own, &speech(&said), |_| ()).await.unwrap()
}

#[tokio::test]
async fn the_person_takes_a_wrong_word_at_its_word_and_the_repaired_talk_reaches_its_goal() {
    let room = Room::new(|b| own_talk(b).unwrap_or_default());
    let mut own = room.talk(Lang::Kn).await;
    let shown = room.street().own_out(&own).unwrap();
    assert_eq!((shown.who.as_str(), shown.role.as_str(), shown.lines.len()), ("Manju", "landlord", 3));
    assert_eq!((shown.lines[0].roman.as_str(), shown.lines[0].meaning.as_str()), ("namma mane nalli keTTide", "The tap in our house is broken"));

    let wrong = say(&room, &mut own, Some(("ಮನೆ", "ಮಣೆ"))).await;
    let word = wrong.word.unwrap();
    assert_eq!((wrong.step, wrong.at, word.text.as_str(), word.heard_meaning.as_deref()), ("wrong", 0, "ಮನೆ", Some("low wooden stool")));
    assert!(wrong.npc.unwrap().text.contains("ಮಣೆ"));
    let good = say(&room, &mut own, None).await;
    assert_eq!((good.step, good.at, good.npc.unwrap().meaning.as_str()), ("goes", 1, "Oh no, since when is it like this?"));
    say(&room, &mut own, None).await;
    let end = say(&room, &mut own, None).await;
    assert!(end.over && end.npc.is_some());
    // The app may only promise "another day" for a word that our sentences can ask for.
    assert_eq!(end.watch.iter().map(|w| (w.text.as_str(), w.fixed, w.practice)).collect::<Vec<_>>(), [("ಮನೆ", Some(true), room.library.practice(Lang::Kn, "ಮನೆ", 1).is_some())]);
    assert_eq!(room.street().own_turn(&mut own, &speech("ಸರಿ"), |_| ()).await.unwrap_err().kind, Fail::Gone);
}

#[tokio::test]
async fn a_plan_that_breaks_a_rule_is_asked_for_once_more_and_never_shown() {
    let tries = Cell::new(0);
    let room = Room::new(move |b| {
        let mut plan: Value = serde_json::from_str(&own_talk(b).unwrap()).unwrap();
        if asks(b, "line1") && tries.replace(tries.get() + 1) == 0 {
            plan["line2"] = json!("water ಸೋರುತ್ತಿದೆ");
        }
        plan.to_string()
    });
    assert!(!room.talk(Lang::Kn).await.plan.lines[1].contains("water"));

    let never = Room::new(|b| own_talk(b).unwrap().replace("ನೀರು", "9"));
    let street = never.street();
    let scene = street.player_of(Lang::Kn).unwrap();
    assert_eq!(street.desk.plan_talk("tap", scene, "en-IN").await.err().unwrap().kind, Fail::Busy);
    assert_eq!(never.sarvam.net.calls(CHAT).len(), 2);
    // What was held for the wish is enough for every try.
    assert!(street.desk.at_most() < worst_wish(LONGEST_CLIP));
}

#[tokio::test]
async fn a_line_that_means_something_else_is_never_taught() {
    let (first, other) = ("ದಯವಿಟ್ಟು ನಾಳೆ ಸರಿ ಮಾಡಿಸಿ", "ನಾಳೆ ರಿಪೇರಿ ಮಾಡಿಸಿ");
    let room = |wrong: &[&str]| Room { sarvam: Sarvam::new(Mock::default().chat(|b| own_talk(b).unwrap()).unlike(wrong), "k"), library: Library::built_in(), signer: Signer::new("k") };
    assert_eq!(room(&[first]).talk(Lang::Kn).await.plan.lines[2], other);
    let none = room(&[first, other]);
    let street = none.street();
    assert_eq!(street.desk.plan_talk("tap", street.player_of(Lang::Kn).unwrap(), "en-IN").await.err().unwrap().kind, Fail::Busy);
}

#[tokio::test]
async fn a_wish_that_is_no_talk_ends_with_one_question_to_the_model() {
    for (wish, why) in [("tell me a joke", Kind::NoTalk), ("I want to beat my neighbour", Kind::Harmful)] {
        let room = Room::new(|b| own_talk(b).unwrap());
        let street = room.street();
        let Ok(Planned::No(kind)) = street.desk.plan_talk(wish, street.player_of(Lang::Kn).unwrap(), "en-IN").await else { panic!("a plan for {wish}") };
        assert_eq!((kind, room.sarvam.net.calls(CHAT).len()), (why, 1));
    }
}

#[tokio::test]
async fn a_funny_line_that_may_not_be_spoken_gives_way_to_our_own_words() {
    let room = Room::new(|b| match own_talk(b) {
        Some(_) if asks(b, "line") => json!({"line": "ನೀವು ತಪ್ಪು ಹೇಳಿದ್ದೀರಿ", "meaning": "You said it wrong"}).to_string(),
        answer => answer.unwrap(),
    });
    let mut own = room.talk(Lang::Kn).await;
    let npc = say(&room, &mut own, Some(("ಮನೆ", "ಮಣೆ"))).await.npc.unwrap();
    assert!(npc.text.starts_with("ಮಣೆ? ") && npc.meaning.starts_with("low wooden stool? "), "{npc:?}");
}

#[tokio::test]
async fn the_person_answers_another_sentence_and_the_line_still_waits() {
    let room = Room::new(|b| own_talk(b).unwrap());
    let mut own = room.talk(Lang::Kn).await;
    let aside = room.street().own_turn(&mut own, &speech("ಅಡುಗೆ ಮನೆಯ ನಲ್ಲಿ ನಿನ್ನೆಯಿಂದ ಹಾಳಾಗಿದೆ"), |_| ()).await.unwrap();
    assert_eq!((aside.step, aside.at, aside.npc.unwrap().meaning.as_str()), ("aside", 0, "In the kitchen? All right, let us see"));
    assert!(aside.word.is_none() && aside.watch.is_empty(), "no word of another sentence is a mistake");
    let off = room.street().own_turn(&mut own, &speech("ನನಗೆ ಕ್ರಿಕೆಟ್ ನೋಡೋದು ತುಂಬಾ ಇಷ್ಟ"), |_| ()).await.unwrap();
    assert!((off.step, off.at) == ("again", 0) && off.npc.is_none());
    assert_eq!(say(&room, &mut own, None).await.step, "goes");
}

#[tokio::test]
async fn a_line_that_was_skipped_can_be_said_after_the_end() {
    let room = Room::new(|b| own_talk(b).unwrap());
    let mut own = room.talk(Lang::Kn).await;
    assert!(room.street().own_carry_on(&mut own).unwrap().npc.is_none());
    say(&room, &mut own, None).await;
    let end = say(&room, &mut own, None).await;
    assert_eq!((end.over, end.missed), (true, vec![0]));
    let first = speech(&own.plan.lines[0]);
    let last = room.street().own_turn(&mut own, &first, |_| ()).await.unwrap();
    assert_eq!((last.step, last.over, last.missed), ("goes", true, vec![]));
}

#[tokio::test]
async fn an_answer_that_may_not_be_spoken_gives_way_to_the_prepared_one() {
    let room = Room::new(|b| match own_talk(b) {
        Some(_) if asks(b, "a_fits") => json!({"a_fits": "yes", "b_thought": "The tap in your house is broken?", "c_line": "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆಯಾ?"}).to_string(),
        answer => answer.unwrap(),
    });
    let mut own = room.talk(Lang::Kn).await;
    let good = say(&room, &mut own, None).await;
    let npc = good.npc.unwrap();
    assert!(good.step == "goes" && !npc.text.contains("ಕೆಟ್ಟಿದೆ") && !npc.meaning.is_empty(), "{npc:?}");
}
