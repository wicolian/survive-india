//! "Practise your own talk": which words of the model may be used, and who speaks next.

use engine::talk::{check_answers, check_funny, check_plan, check_reply, tidy, tried, Draft, Step, Talk, Unfit, Why};
use engine::{gentle, pick, Library};
use serde_json::json;
use strict_ear::{Lang, Proof, Report, Slip, SlipKind, Verdict, WordReport};

fn plan() -> Draft {
    Draft {
        role: "landlord".into(),
        goal: "Get the tap repaired tomorrow".into(),
        opening: "ನಮಸ್ಕಾರ, ಹೇಳಿ, ಏನಾಯ್ತು?".into(),
        lines: ["ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ", "ನೀರು ತುಂಬಾ ಸೋರುತ್ತಿದೆ", "ದಯವಿಟ್ಟು ನಾಳೆ ಸರಿ ಮಾಡಿಸಿ"].map(String::from).into(),
    }
}

#[test]
fn only_a_plan_that_a_beginner_can_say_and_the_ear_can_check_becomes_a_talk() {
    let library = Library::built_in();
    let check = |change: &dyn Fn(&mut Draft)| {
        let mut draft = plan();
        change(&mut draft);
        check_plan(draft, Lang::Kn, Lang::En, &library).map(|_| ())
    };
    assert_eq!(check(&|_| ()), Ok(()));
    let cases: [(&str, &dyn Fn(&mut Draft), Unfit); 11] = [
        ("two lines", &|d| d.lines.truncate(2), Unfit::Count),
        ("one word", &|d| d.lines[0] = "ನಲ್ಲಿ".into(), Unfit::Length),
        ("nine words", &|d| d.lines[0] = "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ ನೀರು ತುಂಬಾ ಸೋರುತ್ತಿದೆ ದಯವಿಟ್ಟು ಬನ್ನಿ".into(), Unfit::Length),
        ("a blank", &|d| d.opening = " ".into(), Unfit::Length),
        ("English in the line", &|d| d.lines[1] = "ನೀರು leak ಆಗುತ್ತಿದೆ".into(), Unfit::Script),
        ("another script", &|d| d.opening = "नमस्ते, बताइए".into(), Unfit::Script),
        ("the goal is not for this reader", &|d| d.goal = "ನಲ್ಲಿ ಸರಿ ಮಾಡಿಸಿ".into(), Unfit::Script),
        ("digits", &|d| d.lines[2] = "ದಯವಿಟ್ಟು 5 ಗಂಟೆಗೆ ಬನ್ನಿ".into(), Unfit::Number),
        ("markup", &|d| d.role = "<b>landlord</b>".into(), Unfit::Marks),
        ("an insult", &|d| d.goal = "Tell the idiot to repair it".into(), Unfit::Insult),
        ("the same line twice", &|d| d.lines[2] = "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ.".into(), Unfit::Copied),
    ];
    for (what, change, why) in cases {
        assert_eq!(check(change), Err(why), "{what}");
    }

    let answers = |last: &str| check_answers(&["ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ?".into(), "ಹೌದಾ? ಬಕೆಟ್ ಇದೆಯಾ?".into(), last.into()], &plan(), Lang::Kn, &library).map(|_| ());
    assert_eq!(answers("ಆಯ್ತು, ಪ್ಲಂಬರ್ ಬರ್ತಾರೆ"), Ok(()));
    assert_eq!(answers("ದಯವಿಟ್ಟು ನಾಳೆ ಸರಿ ಮಾಡಿಸಿ"), Err(Unfit::Copied), "the person says the player's own line");
    // The person must act on the word that was heard, or the joke explains nothing.
    let funny = |text: &str| check_funny(text, "ಮಣೆ", &plan().lines[0], Lang::Kn, &library).is_ok();
    assert!(funny("ಮಣೆನಾ? ಮಣೆಗೆ ಯಾಕೆ ನೀರು?") && !funny("ಏನಂದ್ರಿ? ಇನ್ನೊಂದ್ಸಲ ಹೇಳಿ"));
}

/// `(meant, heard, verdict, proof)` for each word of a line.
fn report(words: &[(&str, &str, Verdict, Option<Proof>)]) -> Report {
    let words = words.iter().map(|(meant, heard, verdict, proof)| WordReport {
        meant: meant.to_string(), heard: heard.to_string(), verdict: *verdict, start: 0.0, end: 0.0, aksharas: vec![], proof: *proof,
        slip: proof.map(|_| Slip { kind: SlipKind::Retroflex, at: vec![1], rival: true }),
    });
    serde_json::from_value(json!({"lang": Lang::Kn, "meant": "", "heard": "", "score": 0, "words": words.collect::<Vec<_>>()})).unwrap()
}

fn right() -> Report {
    report(&[("ನೀರು", "ನೀರು", Verdict::Ok, None), ("ಸೋರುತ್ತಿದೆ", "ಸೋರುತ್ತಿದೆ", Verdict::Ok, None)])
}

fn house(proof: Proof) -> Report {
    report(&[("ಮನೆ", "ಮಣೆ", Verdict::Slip, Some(proof)), ("ಕೆಟ್ಟಿದೆ", "ಕೆಟ್ಟಿದೆ", Verdict::Ok, None)])
}

fn alone(verdict: Verdict, proof: Option<Proof>) -> Report {
    report(&[("ಮನೆ", if verdict == Verdict::Ok { "ಮನೆ" } else { "ಮಣೆ" }, verdict, proof)])
}

#[test]
fn a_wrong_word_holds_the_talk_until_it_is_repaired_and_the_third_line_ends_it() {
    let mut t = Talk::default();
    assert_eq!(t.said(&house(Proof::Together), false, |_| true), Step::Wrong { heard: "ಮಣೆ".into() });
    assert_eq!((t.at, t.waiting.as_ref().map(|w| w.why)), (0, Some(Why::Repair)));
    assert_eq!(t.repeated(&alone(Verdict::Slip, Some(Proof::Together)), |_| true), Some(Step::Repeat));
    assert_eq!(t.repeated(&alone(Verdict::Ok, None), |_| true), Some(Step::Goes(0)));
    assert!(t.watch[0].fixed && t.waiting.is_none());

    // Another sentence, or nothing, is no try of this line.
    let nothing = report(&[("ನೀರು", "", Verdict::Missing, None), ("ಸೋರುತ್ತಿದೆ", "", Verdict::Missing, None)]);
    assert_eq!((t.said(&nothing, false, |_| true), t.at), (Step::Again, 1));
    // A slip that is no other word stops nobody. It is on the card.
    assert_eq!(t.said(&report(&[("ನೀರು", "ನಿರು", Verdict::Slip, Some(Proof::Together)), ("ತುಂಬಾ", "ತುಂಬಾ", Verdict::Ok, None)]), false, |_| false), Step::Goes(1));
    assert_eq!(t.watch.iter().map(|w| (w.word.as_str(), w.fixed)).collect::<Vec<_>>(), [("ಮನೆ", true), ("ನೀರು", false)]);
    assert!(!t.over());
    assert_eq!(t.carry_on(), Some(Step::Goes(2)));
    assert!(t.over() && t.carry_on().is_none());
}

#[test]
fn nobody_is_blamed_for_a_doubt_or_for_a_word_that_was_not_heard_well() {
    // A doubt is a question, and the second try decides. Not sure, or alone again: no blame.
    for second in [alone(Verdict::Ok, None), alone(Verdict::Unsure, None), alone(Verdict::Slip, Some(Proof::Alone))] {
        let mut t = Talk::default();
        assert_eq!(t.said(&house(Proof::Alone), false, |_| true), Step::Ask);
        assert_eq!(t.repeated(&second, |_| true), Some(Step::Goes(0)));
        assert!(t.watch.is_empty());
    }
    let mut t = Talk::default();
    t.said(&house(Proof::Alone), false, |_| true);
    assert_eq!(t.repeated(&alone(Verdict::Slip, Some(Proof::Together)), |_| true), Some(Step::Wrong { heard: "ಮಣೆ".into() }));
    // After two tries the talk goes on, and the word stays on the card.
    assert_eq!(t.repeated(&alone(Verdict::Slip, Some(Proof::Together)), |_| true), Some(Step::Repeat));
    assert_eq!(t.repeated(&alone(Verdict::Slip, Some(Proof::Together)), |_| true), Some(Step::Goes(0)));
    assert!(!t.watch[0].fixed);

    // A gentle language: a clear slip in the line is a question too, and there are two questions in a talk at most.
    let mut t = Talk::default();
    for (i, step) in [Step::Ask, Step::Ask, Step::Goes(2)].into_iter().enumerate() {
        assert_eq!(t.said(&gentle(house(Proof::Together)), true, |_| true), step);
        if i < 2 {
            assert_eq!(t.repeated(&right(), |_| true), Some(Step::Goes(i)));
        }
    }
    assert!(t.over() && t.watch.is_empty());
}

#[test]
fn a_word_with_an_ending_keeps_the_meaning_of_the_word_that_was_heard() {
    let library = Library::built_in();
    let meaning = |meant, heard| library.heard_with_an_ending(Lang::Kn, meant, heard).map(|m| pick(m, "en-IN"));
    assert_eq!(meaning("ಮನೆಯ", "ಮಣೆಯ"), Some("low wooden stool"));
    // Another ending can be another word.
    assert_eq!(meaning("ಮನೆಯ", "ಮಣೆಗೆ"), None);
}

#[test]
fn a_sentence_of_their_own_is_not_called_a_wrong_word_of_the_line() {
    // What the first listen wrote in real talks.
    for (lang, line, said, is) in [
        (Lang::Kn, "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ", "ನಮ್ಮ ಮಣೆ ನಲ್ಲಿ ಕಟಿದೆ", true),
        (Lang::Ta, "நேத்துல இருந்து என் வயிறு வலிக்குது", "நேற்றிலிருந்து என் வயிறு வலிக்குது", true),
        (Lang::Te, "రేపు ఏడు గంటలకి మీరు రావాలి", "రేపు 7 గంటలకి మీరు రావాలి.", true),
        (Lang::Kn, "ನನ್ನ ನಲ್ಲಿ ಸೋರುತ್ತಿದೆ", "ಅಡುಗೆ ಮನೆಯ ನಲ್ಲಿ ನಿನ್ನೆಯಿಂದ ಹಾಳಾಗಿದೆ", false),
        (Lang::Hi, "यह शर्ट बहुत छोटा है", "मुझे क्रिकेट देखना बहुत पसंद है", false),
        (Lang::Kn, "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ", "", false),
    ] {
        assert_eq!(tried(line, said, lang), is, "{line} / {said}");
    }
}

#[test]
fn a_talk_is_whole_only_when_each_line_was_said() {
    let mut t = Talk::default();
    assert_eq!([t.other(true), t.other(true), t.other(true)], [Step::Aside, Step::Aside, Step::Again], "a chat about something else has an end");
    assert_eq!(t.other(false), Step::Again);
    assert_eq!((t.said(&right(), false, |_| true), t.carry_on(), t.said(&right(), false, |_| true)), (Step::Goes(0), Some(Step::Goes(1)), Step::Goes(2)));
    assert_eq!((t.over(), t.missed()), (true, vec![1]));
    // "Say the last one"
    t.back();
    assert_eq!((t.over(), t.at), (false, 1));
    assert_eq!(t.said(&right(), false, |_| true), Step::Goes(1));
    assert_eq!((t.over(), t.missed()), (true, vec![]));
}

/// The model wrote ": Cooking?" one time, and the page showed it.
#[test]
fn a_mark_before_an_answer_is_not_a_part_of_it() {
    assert_eq!(tidy(": ಅಡುಗೆ ಮಾಡ್ತಿದ್ದೀರಾ?"), "ಅಡುಗೆ ಮಾಡ್ತಿದ್ದೀರಾ?");
    assert_eq!(tidy(" \"Oh no, since when?\" "), "Oh no, since when?");
}

#[test]
fn an_answer_that_says_the_sentence_of_the_player_back_is_not_spoken() {
    let library = Library::built_in();
    let said = "ನೀರು ತುಂಬಾ ಸೋರುತ್ತಿದೆ";
    let check = |text: &str| check_reply(text, said, &["ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ?"], &plan(), Lang::Kn, &library).map(|_| ());
    assert_eq!(check("ಸೋರುತ್ತಿದೆಯಾ? ಬಕೆಟ್ ಇಡಿ, ನಾನು ಬರ್ತೀನಿ"), Ok(()), "to take up one word is how people talk");
    for (text, why) in [
        ("ನೀರು ತುಂಬಾ ಸೋರುತ್ತಿದೆಯಾ? ಯಾವಾಗಿಂದ?", Unfit::Copied),
        ("ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ?", Unfit::Copied),
        ("ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ ಹೀಗೆ?", Unfit::Copied),
        ("ದಯವಿಟ್ಟು ನಾಳೆ ಸರಿ ಮಾಡಿಸಿ", Unfit::Copied),
        ("ನಾನು 5 ಗಂಟೆಗೆ ಬರ್ತೀನಿ", Unfit::Number),
        ("ಸರಿ, plumber ಬರ್ತಾರೆ", Unfit::Script),
    ] {
        assert_eq!(check(text), Err(why), "{text}");
    }
}

#[test]
fn an_answer_that_only_wraps_what_was_said_or_repeats_the_person_is_an_echo() {
    // Real answers of the model. Each one got through before.
    let library = Library::built_in();
    let check = |lang, lines: [&str; 3], said: usize, before: &[&str], text: &str| {
        let plan = Draft { lines: lines.map(String::from).into(), ..plan() };
        check_reply(text, lines[said], before, &plan, lang, &library).map(|_| ())
    };
    let late = ["ನಾನು ಡಾಕ್ಟರ್ ಹತ್ತಿರ ಹೋಗಬೇಕು.", "ನಾಳೆ ನನಗೆ ತಡವಾಗುತ್ತದೆ.", "ದಯವಿಟ್ಟು ನನಗೆ ತಡವಾಗಿ ಬರಲು ಬಿಡಿ."];
    assert_eq!(check(Lang::Kn, late, 1, &[], "ನಾಳೆ ನಿಮಗೆ ತಡವಾಗುತ್ತದೆ ಎಂದು ತಿಳಿಯಿತು."), Err(Unfit::Copied), "I hear you will be late tomorrow");
    let cousin = ["ನನ್ನ ಕಸಿನ್ ಇವತ್ತು ರಾತ್ರಿ ಬರ್ತಾರೆ.", "ಅವರು ಸಂಜೆ ಬರ್ತಾರೆ.", "ದಯವಿಟ್ಟು ಅವರನ್ನು ಒಳಗೆ ಬಿಡಿ."];
    let gate = "ನಾನು ಅವರಿಗೆ ಗೇಟ್ ತೆರೆಯುತ್ತೇನೆ.";
    assert_eq!(check(Lang::Kn, cousin, 2, &[gate], "ನಾನು ಇಂದು ರಾತ್ರಿ ಗೇಟ್ ತೆರೆಯುತ್ತೇನೆ ಸರ್."), Err(Unfit::Copied), "I open the gate, twice");
    let brother = ["ನನ್ನ ತಮ್ಮ ನಿಮ್ಮಲ್ಲಿಗೆ ಬರಬೇಕು.", "ಅವರಿಗೆ ಉಳಿದುಕೊಳ್ಳಲು ಒಂದು ಜಾಗ ಬೇಕು.", "ಅವರು ಒಂದು ವಾರ ನಿಮ್ಮಲ್ಲಿ ಇರಬಹುದೇ?"];
    assert_eq!(check(Lang::Kn, brother, 1, &[], "ನಿಮ್ಮ ತಮ್ಮ ಒಂದು ವಾರ ಇರಬಹುದೇ?"), Err(Unfit::Copied), "the next line of the player");
    let spicy = ["আমার বাবার পেট ব্যথা করছে", "দয়া করে খাবারটা কম ঝাল করুন", "আপনার কি এতে আপত্তি আছে?"];
    assert_eq!(check(Lang::Bn, spicy, 0, &[], "আপনার বাবার পেটে ব্যথা হচ্ছে শুনে দুঃখিত।"), Err(Unfit::Copied), "sorry to hear that your father has stomach pain");
    // A yes takes the words of the wish, and a question asks for more.
    let leave = ["मेरी बहन की शादी है।", "मुझे कल जाना है।", "कल छुट्टी दे दीजिए।"];
    assert_eq!(check(Lang::Hi, leave, 2, &[], "जी, कल सुबह छुट्टी दे दूँगा।"), Ok(()));
    let fever = ["మా అమ్మకు జ్వరం ఉంది", "నిన్నటి నుంచి మొదలైంది", "దయచేసి ఈరోజు సహాయం చేయండి"];
    assert_eq!(check(Lang::Te, fever, 0, &[], "జ్వరం ఎప్పటి నుంచి మొదలైంది?"), Ok(()));
}

/// "What is the ticket price?" and then "How much is it?" makes the player ask the seller the same thing twice. Bargaining names the
/// price twice and is fine.
#[test]
fn the_price_is_asked_once() {
    let twice = ["I need a bus to Whitefield", "What is the ticket price?", "How much is one ticket?"];
    let fault = engine::talk::fault_of(twice, "ticket clerk", false).expect("the price is asked twice");
    assert!(fault.contains(twice[1]) && fault.contains(twice[2]), "{fault}");
    let told = ["What is the rent of the room?", "I need to know the rent", "Can you tell me the price?"];
    assert!(engine::talk::fault_of(told, "landlord", false).is_some());
    for fine in [
        ["What is the rent of the room?", "I have only a little money", "Can you lower the rent?"],
        ["I need a bus to Whitefield", "How much is the ticket?", "One ticket, please"],
        ["This price is too high", "I can pay less for it", "Can you lower the price?"],
        ["I need some milk", "Is it fresh today?", "How much is one packet?"],
    ] {
        assert_eq!(engine::talk::fault_of(fine, "seller", false), None);
    }
}

#[test]
fn an_exchange_must_not_make_the_fit_worse_even_on_the_last_try() {
    for (problem, wrong, right) in [
        ("This shirt is too small", "Do you have a small size?", "Do you have a larger size?"),
        ("This shirt is too small", "Do you have a smaller size?", "Do you have a bigger size?"),
        ("These shoes are too big", "Please give me a larger pair", "Please give me a smaller pair"),
    ] {
        let fault = |request| engine::talk::fault_of([problem, "It does not fit", request], "shopkeeper", true);
        assert!(fault(wrong).is_some());
        assert_eq!(fault(right), None);
    }
}

#[test]
fn thanking_you_for_helping_my_daughter_does_not_make_her_your_daughter() {
    let wrong = "ನಿಮ್ಮ ಮಗಳಿಗೆ ಲೆಕ್ಕದಲ್ಲಿ ಸಹಾಯ ಮಾಡಿದ್ದೀರಿ.";
    let right = "ನೀವು ನನ್ನ ಮಗಳಿಗೆ ಗಣಿತದಲ್ಲಿ ಸಹಾಯ ಮಾಡಿದ್ದೀರಿ.";
    let swapped = |line| engine::talk::swaps_the_sides("You helped my daughter with maths", line, Lang::Kn);
    assert!(swapped(wrong));
    assert!(!swapped(right));
}

#[test]
fn saying_i_does_not_make_your_scooter_mine() {
    let swapped = |line| engine::talk::swaps_the_sides("I will not lend you my scooter", line, Lang::Te);
    assert!(swapped("నేను మీ స్కూటర్ ఇవ్వను."));
    assert!(!swapped("నేను నా స్కూటర్ ఇవ్వను."));
}
