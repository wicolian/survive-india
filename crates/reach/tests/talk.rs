//! The phone call, the language habit, "How do I say this?" and the review, against real answers of Sarvam.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use reach::{notice, Agent, Answer, Call, Move, Reach, Said, Seal, Spoken, Tip};
use sarvam::Limit;
use serde_json::{json, Value};
use std::rc::Rc;
use strict_ear::Lang;

mod common;
use common::Replay;

const LIMIT: Limit = Limit::new(4000, 1);

fn landlord() -> Agent {
    Agent::read(include_str!("../../../agents/landlord-kn/agent.json")).unwrap()
}

/// A caller who says these lines. The model gives nothing, so the landlord uses the lines of the agent file.
fn caller(lines: &[(&str, &str)]) -> Rc<Replay> {
    let answers = lines.iter().flat_map(|(want, text)| {
        [
            json!({"path": "speech-to-text", "body": {"transcript": text, "language_code": "kn-IN", "language_probability": 1.0}}),
            json!({"path": "v2/systemone", "body": {"answers": {"want": {"probabilities": {*want: 0.9}}}}}),
        ]
    });
    Replay::with(answers.collect())
}

async fn talk(net: &Rc<Replay>, turns: usize) -> (Call, Vec<(u32, Answer)>) {
    let (agent, reach) = (landlord(), Reach::new(net.clone(), "a key"));
    let (mut call, mut out) = (agent.pick_up(), vec![]);
    for _ in 0..turns {
        let r = reach.answer_call(&agent, &mut call, b"a clip", 2.0, Lang::En).await.unwrap();
        out.push((call.deposit, r.value));
    }
    (call, out)
}

/// The recorded call: `agents/landlord-kn/calls/first-call.json`.
#[tokio::test]
async fn a_real_call_ends_with_a_fair_deposit() {
    let (call, turns) = talk(&Replay::of("call-kn"), 6).await;
    let steps: Vec<(u32, Move)> = turns.iter().map(|(deposit, a)| (*deposit, a.did)).collect();
    use Move::*;
    // Hindi in the third turn: she hears it, and does not come down for it.
    assert_eq!(steps, [(0, Talk), (100_000, Name), (100_000, Switched), (80_000, Lower), (80_000, Talk), (60_000, Agree)]);
    assert_eq!((call.agreed, call.switched, turns[2].1.switched), (true, 1, Some(Lang::Hi)));
    let agent = landlord();
    for (deposit, answer) in &turns {
        let sum = matches!(answer.did, Name | Lower | Agree);
        assert_eq!(answer.text.contains(&agent.said[&(*deposit).max(50_000)]), sum, "{answer:?}");
        assert!(!answer.text.contains(['{', '}']) && !answer.meaning.is_empty(), "{answer:?}");
    }
}

/// Seen live: "ಎಂಬತ್ತು ಸಾವಿರ", eighty thousand, came back from the translator as eighteen thousand.
#[tokio::test]
async fn a_meaning_with_another_sum_is_not_shown() {
    for (translated, shown) in [("The deposit is ₹18,000", false), ("The deposit is ₹1,00,000, ₹20,000 rent, 10 minutes", true)] {
        let net = caller(&[("price", "ಬಾಡಿಗೆ ಎಷ್ಟು?")]);
        let chat = |text: &str| json!({"path": "v2/chat/completions", "body": {"choices": [{"message": {"content": text}}], "usage": {"prompt_tokens": 9, "completion_tokens": 9}}});
        net.left.borrow_mut().extend([chat("ಬಾಡಿಗೆ {rent}, ಅಡ್ವಾನ್ಸ್ {deposit}."), chat(translated)]);
        let (_, turns) = talk(&net, 1).await;
        assert_eq!(turns[0].1.did, Move::Name);
        assert_eq!(!turns[0].1.meaning.is_empty(), shown, "{translated}");
    }
}

#[tokio::test]
async fn nobody_talks_her_below_her_floor() {
    let low = ("offer", "ಹತ್ತು ಸಾವಿರ ಕೊಡ್ತೀನಿ");
    let (call, turns) = talk(&caller(&[("price", "ಅಡ್ವಾನ್ಸ್ ಎಷ್ಟು?"), low, low, low, low, low, low]), 7).await;
    let deposits: Vec<u32> = turns.iter().map(|(deposit, _)| *deposit).collect();
    assert!(deposits.windows(2).all(|w| w[1] <= w[0]), "{deposits:?}");
    assert!(!call.agreed && call.deposit >= landlord().money.floor, "{deposits:?}");
}

#[tokio::test]
async fn another_language_is_told_only_when_it_is_sure() {
    let (net, mut spoken) = (Replay::of("which"), vec![]);
    let reach = Reach::new(net, "a key");
    for _ in 0..4 {
        spoken.push(reach.which_language(b"a clip", 2.0, LIMIT).await.unwrap().value);
    }
    // Kannada, Hindi, English, and Kannada full of English words ("meter", "please", "drop").
    let switched: Vec<Option<Lang>> = spoken.iter().map(|s| s.switched(Lang::Kn)).collect();
    assert_eq!(switched, [None, Some(Lang::Hi), Some(Lang::En), None]);

    let unsure = |text: &str, sure: f64| Spoken { text: text.into(), lang: Some(Lang::Hi), sure }.switched(Lang::Kn);
    assert_eq!(unsure("हाँ हाँ", 1.0), None);
    assert_eq!(unsure("भैया मैजेस्टिक जाना है", 0.6), None);
    assert!(notice(Lang::Hi, Lang::Kn).contains("Answer in Kannada"));
}

#[tokio::test]
async fn a_wish_with_every_um_becomes_one_line_to_say() {
    let reach = Reach::new(Replay::of("how"), "a key");
    let wish = async || reach.how_do_i_say(b"a clip", 5.0, Lang::Kn, Lang::En, LIMIT).await.unwrap().value;
    let temple = wish().await;
    assert!(temple.heard.starts_with("um, tell the driver"));
    assert_eq!(temple.text, "ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ ಅಲ್ಲ, ದಯವಿಟ್ಟು ದೇವಸ್ಥಾನದ ಹತ್ತಿರ ನಿಲ್ಲಿಸಿ.");
    assert!(temple.sure && temple.meaning.contains("temple"));
    // "120 rupees" is said in words, because the ear checks words.
    let price = wish().await;
    assert!(price.text.contains("ನೂರ ಇಪ್ಪತ್ತು") && !price.text.contains(char::is_numeric), "{price:?}");
}

/// The page shows which product of Sarvam did what. A cost under the wrong name would be a false claim.
#[tokio::test]
async fn the_bill_names_each_product_that_worked() {
    let reach = Reach::new(Replay::of("how"), "a key");
    reach.how_do_i_say(b"a clip", 5.0, Lang::Kn, Lang::En, LIMIT).await.unwrap();
    use sarvam::Product;
    let bill: Vec<_> = reach.bill().iter().map(|(product, cost)| (product, cost.calls)).collect();
    assert_eq!(bill, [(Product::Dictate, 1), (Product::Mayura, 1), (Product::Prism, 1)]);
}

#[tokio::test]
async fn the_review_counts_the_hindi_turn_and_gives_one_tip() {
    let kept: Value = serde_json::from_str(include_str!("../fixtures/answers/call-kn.json")).unwrap();
    let judged = kept.as_array().unwrap().last().unwrap().clone();
    let turn = |switched| Said { before: "ಹಲೋ".into(), text: "ನಮಸ್ಕಾರ".into(), switched };
    let turns = [turn(None), turn(None), turn(Some(Lang::Hi)), turn(None), turn(None), turn(None)];
    let review = Reach::new(Replay::with(vec![judged]), "a key").review(&turns, "a call", Lang::Kn, LIMIT).await.unwrap().value;
    assert_eq!((review.stayed, review.fits, review.polite, review.tip), (5, 6, 6, Tip::Stay));
    assert_ne!(review.best, Some(2));

    // No answer from the judge is no mark against the player.
    let empty = Replay::with(vec![json!({"path": "v2/systemone", "body": {"answers": {}}})]);
    let review = Reach::new(empty, "a key").review(&turns[..2], "a call", Lang::Kn, LIMIT).await.unwrap().value;
    assert_eq!((review.fits, review.polite, review.tip), (2, 2, Tip::None));
}

/// The app keeps the call between two turns. A player who writes their own deposit into it gets no call back.
#[tokio::test]
async fn a_player_cannot_set_their_own_deposit() {
    let (call, _) = talk(&Replay::of("call-kn"), 4).await;
    assert_eq!(call.deposit, 80_000);
    let ours = Seal::new("the key of the server", "call");
    let sealed = ours.close(&call, 1000);
    assert_eq!(ours.open::<Call>(&sealed, 1000), Some(call.clone()));

    let mut bytes = URL_SAFE_NO_PAD.decode(&sealed).unwrap();
    let at = bytes.windows(5).position(|w| w == b"80000").unwrap();
    bytes[at] = b'1';
    assert_eq!(ours.open::<Call>(&URL_SAFE_NO_PAD.encode(&bytes), 1000), None, "a deposit of 10,000");

    let cheap = Call { deposit: 10_000, ..call };
    assert_eq!(ours.open::<Call>(&Seal::new("a guess", "call").close(&cheap, 1000), 1000), None, "signed by the player");
    assert_eq!(ours.open::<Call>(&Seal::new("the key of the server", "sound").close(&cheap, 1000), 1000), None, "for something else");
    assert_eq!(ours.open::<Call>(&sealed, 1001), None, "too old");
    assert_eq!(ours.open::<Call>("", 0), None);
}

/// A call costs money for each line, so it has an end.
#[tokio::test]
async fn the_landlord_hangs_up_after_twelve_lines() {
    let (call, _) = talk(&caller(&[("other", "ನೀರು ಬರುತ್ತಾ?"); 12]), 11).await;
    assert_eq!((call.over(), call.turns_left()), (false, 1));
    let (call, _) = talk(&caller(&[("other", "ನೀರು ಬರುತ್ತಾ?"); 12]), 12).await;
    assert_eq!((call.over(), call.turns_left()), (true, 0));
}

/// The review of a call reads the talk that the server signed: who said what, and where the caller left the language.
#[tokio::test]
async fn a_call_can_be_reviewed_from_its_own_talk() {
    let (call, turns) = talk(&Replay::of("call-kn"), 6).await;
    let said = call.said();
    assert_eq!(said.len(), 6);
    assert_eq!(said[0].before, landlord().greeting);
    assert_eq!(said[3].before, turns[2].1.text);
    let switched: Vec<bool> = said.iter().map(|s| s.switched.is_some()).collect();
    assert_eq!(switched, [false, false, true, false, false, false]);
}
