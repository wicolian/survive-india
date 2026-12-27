//! "Practise your own talk" against the mock: a wish becomes a talk, and the person reacts to what was heard.

use edge::contract::{Fail, OwnTurn};
use edge::desk::{Desk, LONGEST_CLIP};
use edge::play::Street;
use edge::sound::Signer;
use edge::talk::{worst_wish, Kind, OwnTalk, Planned, TalkSeal, Topic};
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

/// The answer of the mock with one field changed.
fn with(body: &Value, field: &str, text: &str) -> String {
    let mut answer: Value = serde_json::from_str(&own_talk(body).unwrap()).unwrap();
    answer[field] = json!(text);
    answer.to_string()
}

fn asked_for(room: &Room, field: &str) -> Vec<Value> {
    let all = room.sarvam.net.calls(CHAT).into_iter().map(|c| serde_json::from_slice::<Value>(&c.body).unwrap());
    all.filter(|b| asks(b, field)).collect()
}

#[tokio::test]
async fn a_line_that_sends_a_message_to_its_own_listener_is_never_written() {
    // "Tell my landlord that..." gave these lines for the landlord, and the second one passed as it was.
    for (field, past) in [("e_say3", "Please inform my landlord"), ("e_say3", "Please tell him about it"), ("e_say3", "I must tell you something"), ("e_say1", "His tap is broken"), ("e_say2", "She wants it again")] {
        let tries = Cell::new(0);
        let room = Room::new(move |b| match asks(b, "e_say3") && tries.replace(tries.get() + 1) < 2 {
            true => with(b, field, past),
            false => own_talk(b).unwrap(),
        });
        room.talk(Lang::Kn).await;
        let written = asked_for(&room, "line1")[0]["messages"][1]["content"].to_string();
        assert!(written.contains("The tap in our house is broken") && written.contains("Please get it repaired tomorrow") && !written.contains(past), "{written}");
    }
}

#[tokio::test]
async fn my_home_does_not_become_your_home() {
    let room = Room::new(|b| match asks(b, "line1") {
        true => with(b, "line1", "ನಿಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ"),
        false => own_talk(b).unwrap(),
    });
    assert_eq!(room.talk(Lang::Kn).await.plan.lines[0], "ಮನೆ ನಲ್ಲಿ ಸರಿ ಇಲ್ಲ");
}

#[tokio::test]
async fn nobody_waits_for_another_try_after_an_echo() {
    let room = Room::new(|b| match asks(b, "a_fits") {
        true => json!({"a_fits": "yes", "b_thought": "I see that the tap is broken", "c_line": "ನಿಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ ಅಂತ ಗೊತ್ತಾಯ್ತು"}).to_string(),
        false => own_talk(b).unwrap(),
    });
    let mut own = room.talk(Lang::Kn).await;
    let good = say(&room, &mut own, None).await;
    assert_eq!((good.step, good.npc.unwrap().meaning.as_str()), ("goes", "Oh no, since when is it like this?"));
    assert_eq!(asked_for(&room, "a_fits").len(), 1);
}

#[tokio::test]
async fn a_talk_with_usable_answers_is_not_lost_when_the_model_goes_silent() {
    let tries = Cell::new(0);
    let room = Room::new(move |b| match asks(b, "answer1") {
        // The first answer takes up the words of the line, so a better one is asked for.
        true if tries.replace(tries.get() + 1) == 0 => with(b, "answer1", "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆಯಾ? ಯಾವಾಗಿಂದ?"),
        true => "-".into(),
        false => own_talk(b).unwrap(),
    });
    assert_eq!(room.talk(Lang::Kn).await.plan.lines.len(), 3);
}

#[tokio::test]
async fn the_word_card_shows_the_meaning_that_our_word_pairs_know() {
    let room = Room::new(|b| own_talk(b).unwrap_or_default());
    let mut own = room.talk(Lang::Kn).await;
    // What was heard is no word, so nobody asked for its meaning.
    let turn = say(&room, &mut own, Some(("ಮನೆ", "ಮಾನೆ"))).await;
    let words: Vec<_> = turn.watch.iter().chain(&turn.word).map(|w| (w.text.as_str(), w.meaning.as_deref())).collect();
    assert_eq!(words, [("ಮನೆ", Some("house"))]);
}

#[tokio::test]
async fn a_mark_before_a_prepared_answer_is_not_shown_when_the_model_goes_silent() {
    let tries = Cell::new(0);
    let room = Room::new(move |b| match asks(b, "answer1") {
        true if tries.replace(tries.get() + 1) == 0 => with(b, "answer1", ":ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆಯಾ? ಯಾವಾಗಿಂದ?"),
        true => "-".into(),
        false => own_talk(b).unwrap(),
    });
    let own = serde_json::to_value(room.talk(Lang::Kn).await).unwrap();
    assert_eq!(own["answers"][0][0], "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆಯಾ? ಯಾವಾಗಿಂದ?");
}

/// The three lines of a talk about a tap, and the last turn.
async fn to_the_end(room: &Room, own: &mut OwnTalk) -> OwnTurn {
    for _ in 0..2 {
        assert!(say(room, own, None).await.surprise.is_none());
    }
    say(room, own, None).await
}

#[tokio::test]
async fn the_last_instruction_can_only_be_heard_until_the_player_chose() {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    let readable = |sealed: &str| String::from_utf8_lossy(&URL_SAFE_NO_PAD.decode(sealed.rsplit('.').next().unwrap()).unwrap()).into_owned();
    let (room, seal) = (Room::new(|b| own_talk(b).unwrap()), TalkSeal::new("k"));
    let mut own = room.talk(Lang::Kn).await;
    assert!(own.choose(0).is_err());
    let end = to_the_end(&room, &mut own).await;
    let shown = end.surprise.as_ref().unwrap();
    let sound = room.signer.open(shown.audio.strip_prefix(edge::sound::PATH).unwrap()).unwrap();
    let token = seal.close(&own, 100).unwrap();

    // The app gets a sound and two actions. Neither its link nor the state of the talk can be read.
    assert!(!serde_json::to_string(&end).unwrap().contains(&sound.text));
    assert!(!readable(&shown.audio).contains(&sound.text) && !readable(&token).contains("landlord"));
    assert!(seal.open(&token, 101).is_none());

    // One action fits what was said. The other one tells what goes wrong, and leaves one more choice.
    let answers = [0, 1].map(|i| seal.open(&token, 10).unwrap().choose(i).unwrap());
    let right = answers.iter().position(|a| a.right).unwrap();
    assert!(answers[right].consequence.is_none() && answers[1 - right].consequence.is_some());
    assert_eq!(answers[0].meaning, answers[1].meaning);
    let mut again = seal.open(&token, 10).unwrap();
    assert!(again.choose(2).is_err());
    assert!(!again.choose(1 - right).unwrap().right && again.can_choose());
    assert!(!again.choose(1 - right).unwrap().right && !again.can_choose());
    assert!(again.choose(right).is_err());
}

#[tokio::test]
async fn a_doctor_or_the_police_gives_no_made_up_instruction() {
    let room = Room::new(|b| own_talk(b).unwrap());
    let street = room.street();
    let scene = street.player_of(Lang::Kn).unwrap();
    let Ok(Planned::Talk(plan, _)) = street.desk.plan_talk("the tap", scene, "en-IN").await else { panic!() };
    for topic in [Topic::Doctor, Topic::Medicine, Topic::Police, Topic::Law] {
        let mut own = street.own_talk(plan.clone(), topic, scene, "en-IN").await.unwrap();
        let end = to_the_end(&room, &mut own).await;
        assert!(end.over && end.surprise.is_none());
    }
}

/// A language that is missing here would end the talk without the question, and nobody would notice.
#[test]
fn every_last_instruction_is_there_in_all_languages_in_their_own_letters() {
    let pairs: Vec<Vec<std::collections::HashMap<String, std::collections::HashMap<Lang, String>>>> = serde_json::from_str(include_str!("../src/talk/endings.json")).unwrap();
    let langs = [Lang::Kn, Lang::Hi, Lang::Ta, Lang::Te, Lang::Ml, Lang::Mr, Lang::Bn, Lang::Gu, Lang::Pa, Lang::Od, Lang::En];
    for (pair, field, lang) in pairs.iter().flat_map(|p| ["line", "action", "miss"].into_iter().flat_map(move |f| langs.map(|l| (p, f, l)))) {
        let [a, b] = [&pair[0][field][&lang], &pair[1][field][&lang]];
        assert_ne!(a, b);
        for text in [a, b] {
            let latin = text.chars().any(|c| c.is_ascii_alphabetic());
            assert!(!text.trim().is_empty() && latin == (lang == Lang::En), "{text}");
        }
    }
}

#[tokio::test]
async fn a_late_listening_question_leaves_the_last_answer_and_ends_the_talk() {
    let room = Room::new(|b| own_talk(b).unwrap());
    let mut own = room.talk(Lang::Kn).await;
    room.sarvam.net.slow("/v2/systemone", 300);
    let end = to_the_end(&room, &mut own).await;
    assert!(end.over && end.npc.is_some());
    assert!(end.surprise.is_none() && !own.can_choose());
}

#[tokio::test]
async fn a_fluent_plan_that_fails_the_wish_check_never_reaches_the_card() {
    let first = Cell::new(true);
    let room = Room::new(move |b| {
        if asks(b, "d_goal") && first.replace(false) {
            with(b, "d_goal", "Get the roof repaired tomorrow")
        } else {
            own_talk(b).unwrap()
        }
    });
    room.sarvam.net.fault("/v2/systemone", sarvam::mock::Fault::Body(
        r#"{"answers":{"q0":{"noul":0.95},"q1":{"noul":0.18},"q2":{"noul":0.95}}}"#,
    ));
    let own = room.talk(Lang::Kn).await;
    assert_eq!(own.plan.goal, "Get the tap repaired tomorrow");
}

#[tokio::test]
async fn a_talk_is_still_made_when_the_judge_of_plans_is_down() {
    let room = Room::new(|b| own_talk(b).unwrap());
    for _ in 0..20 {
        room.sarvam.net.fault("/v2/systemone", sarvam::mock::Fault::Status(500));
    }
    let own = room.talk(Lang::Kn).await;
    assert_eq!(own.plan.goal, "Get the tap repaired tomorrow");
}

#[tokio::test]
async fn another_line_of_the_talk_puts_no_word_of_this_one_on_the_card() {
    // Two lines share half of their words, as the lines of one talk often do.
    let room = Room::new(|b| own_talk(b).unwrap_or_default());
    let mut own = room.talk(Lang::Kn).await;
    own.plan.lines[0] = "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ".into();
    own.plan.lines[1] = "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ನಿನ್ನೆಯಿಂದ ತುಂಬಾ ಸೋರುತ್ತಿದೆ".into();
    let said = own.plan.lines[1].clone();
    let turn = room.street().own_turn(&mut own, &speech(&said), |_| ()).await.unwrap();
    assert!(turn.ear.is_none() && turn.word.is_none() && own.talk.watch.is_empty());
    assert_eq!(own.talk.at, 0);
}
