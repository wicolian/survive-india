//! Is anybody blamed for a line that they did not say? Whole turns against the mock, at a price, with one line on the screen and
//! another thing said. The mock hides a slip in a whole line and writes a cut of one or two words as it was said, like Saaras.

use edge::contract::TurnOut;
use edge::desk::Desk;
use edge::play::{Offered, Session, Street};
use edge::sound::Signer;
use engine::{Library, Scene, OFFER};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;
use strict_ear::Verdict;

const NOW: u64 = 1_800_000_000_000;

/// What the player did, and what must come of it.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Says {
    /// The line on the screen, well.
    Right,
    /// The line on the screen with this near word in it: the ear must name it.
    Slip(&'static str, &'static str),
    /// Something else, or nothing that anybody can judge.
    Else,
}
use Says::*;

/// The scene, the line on the screen, what is said, and what that is. `{}` is the bid in words, `#` the bid in digits.
const CASES: [(&str, &str, &str, Says); 47] = [
    // The right line, well.
    ("bengaluru-auto", "offer-3", "ನಾನು ಇಲ್ಲಿ ದಿನಾ ಓಡಾಡ್ತೀನಿ, {} ರೂಪಾಯಿ ತಗೊಳ್ಳಿ", Right),
    ("bengaluru-auto", "offer-4", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ, {} ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Right),
    ("bengaluru-auto", "yes-3", "ಸರಿ ಅಣ್ಣ, ನಡೀರಿ, ಮನೆ ಸೇರ್ಬೇಕು", Right),
    ("bengaluru-auto", "leave-2", "ಬೇಡ ಬಿಡಿ, ನಾನು ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ", Right),
    ("delhi-auto", "offer-1", "{} रुपये ले लो", Right),
    // The right line with a slip.
    ("bengaluru-auto", "offer-3", "ನಾನು ಇಲಿ ದಿನಾ ಓಡಾಡ್ತೀನಿ, {} ರೂಪಾಯಿ ತಗೊಳ್ಳಿ", Slip("ಇಲ್ಲಿ", "ಇಲಿ")),
    ("bengaluru-auto", "offer-4", "ಹಲ್ಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ, {} ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Slip("ಹಾಲು", "ಹಲ್ಲು")),
    ("bengaluru-auto", "offer-4", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೆಕ್ಕು ಅಣ್ಣ, {} ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Slip("ಬೇಕು", "ಬೆಕ್ಕು")),
    ("bengaluru-auto", "offer-2", "ಅನ್ನ, {} ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", Slip("ಅಣ್ಣ", "ಅನ್ನ")),
    ("bengaluru-auto", "greet-4", "ಅಣ್ಣ, ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ. ಈ ಊರು ನನಗೆ ಹೊಸದು", Slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")),
    ("bengaluru-auto", "want-5", "ನಮ್ಮ ಹಲ್ಲಿ ಬಸ್ ಮೆಜೆಸ್ಟಿಕ್‌ನಲ್ಲಿ ಇದೆ, ಬೇಗ ಹೋಗೋಣ", Slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")),
    ("bengaluru-auto", "want-4", "ಇಲಿ ಬನ್ನಿ ಅಣ್ಣ, ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಎಷ್ಟು ಆಗುತ್ತೆ?", Slip("ಇಲ್ಲಿ", "ಇಲಿ")),
    ("bengaluru-auto", "yes-2", "ಆಯ್ತು ಅಣ್ಣ, ಬೀಗ ಹೋಗೋಣ", Slip("ಬೇಗ", "ಬೀಗ")),
    ("bengaluru-auto", "yes-3", "ಸರಿ ಅಣ್ಣ, ನಡೀರಿ, ಮಣೆ ಸೇರ್ಬೇಕು", Slip("ಮನೆ", "ಮಣೆ")),
    // Only the first half of the line, with the slip in it, and the slip next to a word of their own.
    ("bengaluru-auto", "greet-4", "ಅಣ್ಣ, ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ", Slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")),
    ("bengaluru-auto", "greet-4", "ಅಣ್ಣ, ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ. ಈ ಊರು ನನಗೆ ಹೊಸದು", Slip("ಹಳ್ಳಿ", "ಹಲ್ಲಿ")),
    // Another line that was offered on the way.
    ("bengaluru-auto", "offer-3", "ಅಣ್ಣ, {} ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", Else),
    ("bengaluru-auto", "offer-3", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ, {} ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Else),
    ("bengaluru-auto", "offer-4", "ನಾನು ಇಲ್ಲಿ ದಿನಾ ಓಡಾಡ್ತೀನಿ, {} ರೂಪಾಯಿ ತಗೊಳ್ಳಿ", Else),
    ("bengaluru-auto", "offer-4", "ಅಣ್ಣ, {} ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", Else),
    ("bengaluru-auto", "offer-2", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ, {} ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Else),
    ("bengaluru-auto", "offer-2", "{} ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ", Else),
    ("bengaluru-auto", "yes-2", "ಸರಿ, ಹೋಗೋಣ", Else),
    ("bengaluru-auto", "want-5", "ಅಣ್ಣ, ನಾನು ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಹೋಗ್ಬೇಕು", Else),
    ("delhi-auto", "offer-3", "भैया, {} रुपये में चलोगे?", Else),
    // The same with the price in digits, as Saaras often writes it.
    ("bengaluru-auto", "offer-3", "ಅಣ್ಣ, # ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", Else),
    ("bengaluru-auto", "offer-3", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ, # ರೂಪಾಯಿ ಮಾಡ್ಕೊಳ್ಳಿ", Else),
    ("bengaluru-auto", "offer-4", "ನಾನು ಇಲ್ಲಿ ದಿನಾ ಓಡಾಡ್ತೀನಿ, # ರೂಪಾಯಿ ತಗೊಳ್ಳಿ", Else),
    ("bengaluru-auto", "offer-4", "ಅಣ್ಣ, # ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?", Else),
    ("delhi-auto", "offer-5", "मुझे किराया पता है भैया, # रुपये ले लो", Else),
    ("chennai-auto", "offer-3", "{} ரூபாய் தரேன்", Else),
    // A sentence of their own.
    ("bengaluru-auto", "offer-2", "ನನ್ನ ಹತ್ರ {} ರೂಪಾಯಿ ಮಾತ್ರ ಇದೆ ಅಣ್ಣ", Else),
    ("bengaluru-auto", "offer-3", "{} ರೂಪಾಯಿ ಸಾಕು, ನಾನು ವಿದ್ಯಾರ್ಥಿ", Else),
    ("bengaluru-auto", "offer-4", "ಅಣ್ಣ, {} ರೂಪಾಯಿ ಸಾಕು ಪ್ಲೀಸ್", Else),
    ("bengaluru-auto", "no-1", "ಇವತ್ತು ತುಂಬಾ ಮಳೆ ಅಣ್ಣ", Else),
    ("delhi-auto", "offer-1", "{} रुपये दूँगा", Else),
    // Half of the line, well.
    ("bengaluru-auto", "offer-4", "ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು", Right),
    ("bengaluru-auto", "offer-3", "ನಾನು ಇಲ್ಲಿ ದಿನಾ", Right),
    // English, in the letters that Saaras writes it in, and in its own.
    ("bengaluru-auto", "offer-4", "200 ಇಸ್ ಟೂ ಮಚ್ ಬ್ರದರ್. ಐ ಆಮ್ ಎ ಪೂರ್ ಸ್ಟೂಡೆಂಟ್. ಪ್ಲೀಸ್, 150.", Else),
    ("bengaluru-auto", "offer-2", "ವಿಲ್ ಯು ಕಮ್ ಫಾರ್ 160 ರುಪೀಸ್", Else),
    ("bengaluru-auto", "offer-3", "Will you come for 160 rupees?", Else),
    ("delhi-auto", "offer-2", "150 रुपीज़ इज़ ऑल आई हैव ब्रदर", Else),
    // A cough, a hum and nothing at all.
    ("bengaluru-auto", "offer-3", "ಹಾ", Else),
    ("bengaluru-auto", "offer-4", "ಅಹ್ ಅಹ್", Else),
    ("bengaluru-auto", "yes-2", "ಹ್ಮ್", Else),
    ("chennai-auto", "offer-2", "ஹா", Else),
    ("bengaluru-auto", "yes-2", "", Else),
];

struct Ride {
    sarvam: Sarvam<Mock>,
    library: Library,
    signer: Signer,
}

impl Ride {
    fn new() -> Ride {
        let forgiving = [("ಹಲ್ಲಿ", "ಹಳ್ಳಿ"), ("ಇಲಿ", "ಇಲ್ಲಿ"), ("ಹಲ್ಲು", "ಹಾಲು"), ("ಬೆಕ್ಕು", "ಬೇಕು"), ("ಅನ್ನ", "ಅಣ್ಣ"), ("ಬೀಗ", "ಬೇಗ"), ("ಮಣೆ", "ಮನೆ")];
        // The model is down: what is understood here, our own rules understand.
        let mock = forgiving.into_iter().fold(Mock::default(), |m, (said, written)| m.forgive(said, written)).chat(|_| "not json".into());
        Ride { sarvam: Sarvam::new(mock, "k"), library: Library::built_in(), signer: Signer::new("k") }
    }

    fn street(&self) -> Street<'_, Mock> {
        Street { desk: Desk::new(&self.sarvam, &self.library), signer: &self.signer }
    }

    async fn say(&self, session: &mut Session, id: &str, text: &str) -> TurnOut {
        self.street().turn(session, &speech(text), Some(id), NOW + 1_000).await.unwrap()
    }

    /// A ride where he named his price, and this line is the one on the screen.
    async fn at_the_line(&self, scene: &Scene, id: &str) -> (Session, u32) {
        let (mut session, _) = self.street().start(scene, "0".repeat(32), "en-IN", NOW);
        for says in ["greet", "want"] {
            let line = session.say.iter().find(|l| l.id.starts_with(says)).unwrap().clone();
            self.say(&mut session, &line.id, &line.text).await;
        }
        let bid = session.say.iter().find_map(|l| l.offer).unwrap();
        let words = self.library.numbers(scene.lang).unwrap().say(bid).unwrap();
        let hint = scene.hints.iter().find(|h| h.id == id).unwrap_or_else(|| panic!("no {id} in {}", scene.id));
        let offer = hint.text.contains(OFFER).then_some(bid);
        session.say = vec![Offered { id: id.into(), text: hint.text.replace(OFFER, words), meaning: String::new(), offer, recall: None }];
        (session, bid)
    }
}

/// The words that a turn holds against the player, or puts in doubt.
fn marked(out: &TurnOut) -> Vec<(String, String, Verdict)> {
    let words = out.ear.iter().flat_map(|e| &e.words).filter(|w| matches!(w.verdict, Verdict::Slip | Verdict::Unsure));
    words.map(|w| (w.meant.clone(), w.heard.clone(), w.verdict)).collect()
}

#[tokio::test]
async fn nobody_is_blamed_for_a_line_that_they_did_not_say_and_each_real_slip_is_still_heard() {
    let ride = Ride::new();
    let (mut blamed, mut missed, mut slips) = (vec![], vec![], 0);
    for (scene, id, said, says) in CASES {
        let scene = ride.library.scene(scene).unwrap();
        let (mut session, bid) = ride.at_the_line(scene, id).await;
        let said = said.replace("{}", ride.library.numbers(scene.lang).unwrap().say(bid).unwrap()).replace('#', &bid.to_string());
        let out = ride.say(&mut session, id, &said).await;
        let marks = marked(&out);
        let row = format!("{} {id} | {said} | {says:?} | {marks:?}", scene.id);
        println!("{row}");
        let caught = |w: &(String, String, Verdict)| matches!(says, Slip(meant, heard) if (w.0.as_str(), w.1.as_str(), w.2) == (meant, heard, Verdict::Slip));
        if let Slip(..) = says {
            slips += 1;
            if !marks.iter().any(caught) {
                missed.push(row.clone());
            }
        }
        if marks.iter().any(|w| !caught(w)) {
            blamed.push(row);
        }
    }
    println!("{} cases, {} with a false mark, {} of {slips} slips heard", CASES.len(), blamed.len(), slips - missed.len());
    assert!(blamed.is_empty(), "{blamed:#?}");
    assert!(missed.is_empty(), "{missed:#?}");
}

/// The front page, and anybody who sends one clip with one text: no word gets a mark, and nobody listens closely for the words of
/// a line that was not said.
#[tokio::test]
async fn one_clip_of_another_sentence_marks_no_word_of_the_line() {
    let ride = Ride::new();
    let line = "ಅಣ್ಣ, ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ";
    let desk = Desk::new(&ride.sarvam, &ride.library);
    let other = desk.hear(&speech("ಅಣ್ಣ, ಇವತ್ತು ಬೇಗ ಮನೆ ಸೇರ್ಬೇಕು"), line, strict_ear::Lang::Kn).await.unwrap();
    assert!(other.other && desk.listens() == 1);
    assert!(other.report.words.iter().all(|w| matches!(w.verdict, Verdict::Ok | Verdict::Missing)), "{:?}", other.report.words);
    let slip = Desk::new(&ride.sarvam, &ride.library).hear(&speech("ಅಣ್ಣ, ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ"), line, strict_ear::Lang::Kn).await.unwrap();
    assert!(!slip.other && slip.report.words[2].verdict == Verdict::Slip);
}

/// On 28 Dec 2026 live Saaras wrote a sigh as "हाँ।", a cough as "ಎಮ್." and a hum as "ஹ்ம்ம்". None of them is a word about the fare.
#[tokio::test]
async fn a_cough_a_sigh_and_silence_do_not_move_the_fare() {
    let ride = Ride::new();
    for (scene, sound) in [("bengaluru-auto", "ಎಮ್."), ("bengaluru-auto", "ಹೂಂ"), ("chennai-auto", "ம்ம். ம்ம்."), ("delhi-auto", "अहं।"), ("delhi-auto", "हाँ।"), ("ahmedabad-auto", "હા."), ("mumbai-auto", "हो."), ("delhi-auto", "")] {
        let scene = ride.library.scene(scene).unwrap();
        for line in [Some("offer-1"), None] {
            let (mut session, _) = ride.at_the_line(scene, "offer-1").await;
            let asked = session.game.asked;
            let out = ride.street().turn(&mut session, &speech(sound), line, NOW + 9).await.unwrap();
            assert_eq!((out.money.asked, out.receipt.is_some()), (asked, false), "{} {sound}", scene.id);
            assert!(marked(&out).is_empty());
        }
    }
    // Asked again, the same small sound is an answer, and a real word was one from the start.
    let delhi = ride.library.scene("delhi-auto").unwrap();
    let (mut session, _) = ride.at_the_line(delhi, "offer-1").await;
    ride.street().turn(&mut session, &speech("हाँ"), None, NOW + 9).await.unwrap();
    assert!(ride.street().turn(&mut session, &speech("हाँ"), None, NOW + 10).await.unwrap().receipt.is_some());
    let (mut session, _) = ride.at_the_line(delhi, "offer-1").await;
    assert!(ride.street().turn(&mut session, &speech("हाँ, ठीक है"), None, NOW + 9).await.unwrap().receipt.is_some());
}

/// A judge read "Manju heard: 150 maaDtiini" over a green tick for koDtiini: the whole line had another word than the close listens.
#[tokio::test]
async fn a_word_that_the_transcript_does_not_have_is_marked_and_is_no_slip() {
    let line = |written: Option<&'static str>| async move {
        let mut ride = Ride::new();
        if let Some(written) = written {
            ride.sarvam = Sarvam::new(Mock::default().forgive("ಕೊಡ್ತೀನಿ", written).chat(|_| "not json".into()), "k");
        }
        let scene = ride.library.scene("bengaluru-auto").unwrap();
        let (mut session, bid) = ride.at_the_line(scene, "offer-1").await;
        let words = ride.library.numbers(scene.lang).unwrap().say(bid).unwrap();
        ride.say(&mut session, "offer-1", &format!("{words} ರೂಪಾಯಿ ಕೊಡ್ತೀನಿ")).await
    };
    let (split, clear) = (line(Some("ಮಾಡ್ತೀನಿ")).await, line(None).await);
    let heard = split.heard.as_ref().unwrap();
    assert!(heard.text.contains("ಮಾಡ್ತೀನಿ") && heard.meaning.is_none() && heard.wrong.is_none(), "{heard:?}");
    let marked = |out: &TurnOut| out.ear.as_ref().unwrap().words.iter().map(|w| (w.verdict, w.disputed)).collect::<Vec<_>>();
    let (last, others) = marked(&split).split_last().map(|(l, o)| (*l, o.to_vec())).unwrap();
    assert_eq!(last, (Verdict::Ok, true));
    assert!(others.iter().all(|w| *w == (Verdict::Ok, false)), "{others:?}");
    // It counts as before: the same price, and nothing that is not sure.
    assert!(marked(&clear).iter().all(|w| *w == (Verdict::Ok, false)));
    assert_eq!((split.money.asked, split.local, split.not_sure.len()), (clear.money.asked, clear.local, 0));
}

/// "I need money for milk and vegetables too, brother" was the first line that a judge saw, and they did not find how to say yes.
#[tokio::test]
async fn the_replies_to_a_price_start_with_a_short_bid_and_a_long_one_comes_last() {
    let ride = Ride::new();
    let mut long = vec![];
    // Who only bids, and who says no until the price is low.
    for ways in [["offer", "offer", "offer", "offer"], ["no", "leave", "no", "no"], ["offer", "no", "leave", "no"], ["leave", "no", "no", "no"]] {
        for scene in &ride.library.scenes {
            let (mut session, out) = ride.street().start(scene, "0".repeat(32), "en-IN", NOW);
            let mut say = out.say;
            for says in ["greet", "want"].into_iter().chain(ways) {
                let Some(line) = say.iter().find(|l| l.id.starts_with(says)).cloned() else { break };
                say = ride.say(&mut session, &line.id, &line.text).await.say;
                if !say.first().is_some_and(|l| l.id.starts_with("offer")) {
                    continue;
                }
                let ids: Vec<_> = say.iter().map(|l| l.id.as_str()).collect();
                let words = |i: usize| say[i].text.split_whitespace().count();
                assert!(words(0) <= 7, "{}: {}", scene.id, say[0].text);
                assert!(ids[1].starts_with("yes") && (ids[2].starts_with("no") || ids[2].starts_with("leave")), "{}: {ids:?}", scene.id);
                if ids.len() > 3 {
                    long.push(scene.id.clone());
                    assert!(ids[3].starts_with("offer") && words(3) > words(0), "{}: {ids:?}", scene.id);
                    assert_eq!(session.say[3].offer, session.say[0].offer, "{}", scene.id);
                }
            }
        }
    }
    println!("{long:?}");
    assert!(!long.is_empty());
}
