//! The loop a caller runs: plan, listen, report. Written answers stand in
//! for speech-to-text.

use strict_ear::*;

const LINE: &str = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";

fn timed(text: &str) -> ProbeResult {
    let words = text
        .split_whitespace()
        .enumerate()
        .map(|(i, w)| HeardWord { text: w.into(), start: i as f32 * 0.5, end: i as f32 * 0.5 + 0.4 })
        .collect();
    ProbeResult { id: 0, text: text.into(), words }
}

/// Runs the whole loop. `cut` answers the listens to one word.
fn hear(line: &str, whole: &str, cut: impl Fn(usize) -> String) -> Report {
    hear_in(Lang::Kn, line, whole, cut)
}

fn hear_in(lang: Lang, line: &str, whole: &str, cut: impl Fn(usize) -> String) -> Report {
    let plan = plan(line, lang);
    let mut heard = vec![];
    for _round in 0..4 {
        let probes = next(&plan, &heard);
        if probes.is_empty() {
            return report(&plan, &heard);
        }
        for p in probes {
            heard.push(match p.span {
                None => ProbeResult { id: p.id, ..timed(whole) },
                // A cut can hold more than one word: all that lie inside it are heard.
                Some((start, end)) => {
                    let words = (0..line.split_whitespace().count().max(whole.split_whitespace().count()))
                        .filter(|w| (start..end).contains(&(*w as f32 * 0.5 + 0.2)))
                        .map(&cut);
                    ProbeResult { id: p.id, text: words.collect::<Vec<_>>().join(" "), words: vec![] }
                }
            });
        }
    }
    panic!("the ear asked for more than 3 rounds");
}

fn nth(line: &str, i: usize) -> String {
    line.split_whitespace().nth(i).unwrap_or_default().to_string()
}

#[test]
fn a_line_said_right_is_all_ok() {
    let r = hear(LINE, "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.", |i| nth(LINE, i));
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
    assert_eq!(r.score, 100);
}

#[test]
fn a_slip_that_the_whole_line_hides_is_found_in_the_word() {
    let r = hear(LINE, LINE, |i| if i == 1 { "ಹಲ್ಲಿ".into() } else { nth(LINE, i) });
    let w = &r.words[1];
    assert_eq!((w.verdict, w.heard.as_str()), (Verdict::Slip, "ಹಲ್ಲಿ"));
    assert_eq!(w.slip, Some(Slip { kind: SlipKind::Retroflex, at: vec![1], rival: true }));
    assert_eq!(w.aksharas.iter().map(|a| a.ok).collect::<Vec<_>>(), [true, false]);
    assert!(r.words.iter().enumerate().all(|(i, w)| i == 1 || w.verdict == Verdict::Ok));
    assert!(r.score < 100);
}

#[test]
fn a_rough_cut_is_never_a_slip() {
    let r = hear(LINE, LINE, |i| if i == 1 { "ಮತ್ತೆ ಬಾ".into() } else { nth(LINE, i) });
    assert_ne!(r.words[1].verdict, Verdict::Slip);
    let silent = hear(LINE, LINE, |_| String::new());
    assert!(silent.words.iter().all(|w| w.verdict != Verdict::Slip));
}

#[test]
fn a_word_that_was_not_said_is_missing_and_the_others_keep_their_place() {
    let r = hear(LINE, "ನಮ್ಮ ಹಳ್ಳಿ ದೂರ ಇದೆ", |i| nth("ನಮ್ಮ ಹಳ್ಳಿ ದೂರ ಇದೆ", i));
    let verdicts: Vec<_> = r.words.iter().map(|w| w.verdict).collect();
    assert_eq!(verdicts, [Verdict::Ok, Verdict::Ok, Verdict::Missing, Verdict::Ok, Verdict::Ok]);
}

#[test]
fn words_that_speech_to_text_joins_are_still_two_words() {
    let line = "ಮೆಜೆಸ್ಟಿಕ್ ಗೆ ಎಷ್ಟು";
    let r = hear(line, "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಎಷ್ಟು", |_| String::new());
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
    assert!(r.words[0].end <= r.words[1].start + 0.01 && r.words[1].end <= r.words[2].start);
}

#[test]
fn an_english_word_written_in_latin_letters_is_ok() {
    let line = "ಮೆಜೆಸ್ಟಿಕ್ ಎಷ್ಟು";
    let r = hear(line, "Majestic ಎಷ್ಟು", |i| if i == 0 { "Majestic".into() } else { "ಎಷ್ಟು".into() });
    assert_eq!(r.words[0].verdict, Verdict::Ok);
}

#[test]
fn the_highlight_moves_through_the_word_and_rests_on_long_sounds() {
    let r = hear(LINE, LINE, |i| nth(LINE, i));
    for w in &r.words {
        assert!((w.aksharas[0].start - w.start).abs() < 1e-3 && (w.aksharas.last().unwrap().end - w.end).abs() < 1e-3, "{w:?}");
        assert!(w.aksharas.windows(2).all(|p| p[0].end == p[1].start && p[0].end > p[0].start), "{w:?}");
    }
    // ದೂ has a long vowel, ರ a short one.
    let long = &r.words[3].aksharas;
    assert!(long[0].end - long[0].start > long[1].end - long[1].start);
}

/// "haaLu aagide" is said as one word, "haaLaagide". The speaker did nothing wrong.
#[test]
fn two_words_that_run_together_are_no_slip() {
    let line = "ಮಳೆಯಿಂದ ರಸ್ತೆ ಹಾಳು ಆಗಿದೆ";
    let r = hear(line, "ಮಳೆಯಿಂದ ರಸ್ತೆ ಹಾಳಾಗಿದೆ.", |i| if i >= 2 { "ಹಾಳಾಗಿದೆ".into() } else { nth(line, i) });
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
}

#[test]
fn a_price_written_in_digits_is_no_slip() {
    let line = "ನೂರ ಅರವತ್ತು ರೂಪಾಯಿ ಕೊಡಿ";
    let r = hear(line, "160 ರೂಪಾಯಿ ಕೊಡಿ", |i| nth("160 ರೂಪಾಯಿ ಕೊಡಿ", i));
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
    // Another number: we cannot tell how each word was said.
    let r = hear(line, "180 ರೂಪಾಯಿ ಕೊಡಿ", |i| nth("180 ರೂಪಾಯಿ ಕೊಡಿ", i));
    let v: Vec<_> = r.words.iter().map(|w| w.verdict).collect();
    assert_eq!(v, [Verdict::Unsure, Verdict::Unsure, Verdict::Ok, Verdict::Ok]);
    // The line itself can hold the digits.
    let line = "160 ರೂಪಾಯಿ ಕೊಡಿ";
    let said = "ನೂರ ಅರವತ್ತು ರೂಪಾಯಿ ಕೊಡಿ";
    let r = hear(line, said, |i| nth(said, i));
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
}

#[test]
fn one_listen_alone_never_makes_a_slip() {
    // The windows that hold the word hear a slip. The word alone is heard right, twice.
    let plan = plan(LINE, Lang::Kn);
    let mut heard = vec![timed(LINE)];
    for (round, answer) in [("two words", "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ"), ("alone", LINE)] {
        let probes = next(&plan, &heard);
        assert!(!probes.is_empty(), "{round}");
        heard.extend(probes.into_iter().map(|p| ProbeResult { id: p.id, text: answer.into(), words: vec![] }));
    }
    assert!(next(&plan, &heard).is_empty(), "two rounds of narrow listens are the most");
    assert_eq!(report(&plan, &heard).words[1].verdict, Verdict::Ok);
}

#[test]
fn a_neighbour_that_sounds_like_the_word_does_not_hide_a_slip() {
    // A drill line: both words sit next to each other, and the speaker said the second one twice.
    let r = hear("ಹಳ್ಳಿ ಹಲ್ಲಿ", "ಹಳ್ಳಿ ಹಲ್ಲಿ", |_| "ಹಲ್ಲಿ".into());
    assert_eq!((r.words[0].verdict, r.words[1].verdict), (Verdict::Slip, Verdict::Ok));
}

#[test]
fn a_word_that_lost_its_close_listens_is_in_doubt_and_its_neighbours_are_not() {
    // The whole line wrote a slip in word 1. Its listens failed: nobody can say if it is real.
    let plan = plan(LINE, Lang::Kn);
    let line = "ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ದೂರ ಇದೆ";
    let mut heard = vec![timed(line)];
    let mut lost = vec![];
    for round in 0..2 {
        for p in next(&plan, &heard) {
            let (from, to) = p.span.unwrap();
            let holds = |i: usize| (from..to).contains(&(i as f32 * 0.5 + 0.2));
            let fails = holds(1) || round == 1;
            if fails {
                lost.push(p.id);
            }
            let text = (0..5).filter(|i| holds(*i)).map(|i| nth(line, i)).collect::<Vec<_>>().join(" ");
            heard.push(ProbeResult { id: p.id, text: if fails { String::new() } else { text }, words: vec![] });
        }
    }
    let r = report_with_lost(&plan, &heard, &lost);
    let verdicts: Vec<_> = r.words.iter().map(|w| w.verdict).collect();
    // Word 0 has only one listen, and it is the one that failed.
    assert_eq!(verdicts, [Verdict::Unsure, Verdict::Unsure, Verdict::Ok, Verdict::Ok, Verdict::Ok]);
    assert_eq!((r.score, r.reading.changed.len()), (100, 0));
    assert!(r.words[1].slip.is_none() && r.words[1].aksharas.iter().all(|a| a.ok));
}

/// Each listen costs money and a place in the queue of the whole account.
#[test]
fn a_line_said_right_needs_few_listens_and_each_word_gets_a_close_one() {
    for (line, most) in [("ಹಳ್ಳಿ", 2), ("ಹಳ್ಳಿ ತುಂಬಾ", 2), (LINE, 4), ("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ ಅಣ್ಣ", 4)] {
        let plan = plan(line, Lang::Kn);
        let mut heard = vec![timed(line)];
        let probes = next(&plan, &heard);
        assert!(probes.len() < most, "{line}: {probes:?}");
        for i in 0..plan.words.len() {
            let middle = i as f32 * 0.5 + 0.2;
            assert!(probes.iter().any(|p| p.span.is_some_and(|(a, b)| a < middle && middle < b)), "no close listen to word {i} of {line}");
        }
        heard.extend(probes.iter().map(|p| {
            let (a, b) = p.span.unwrap();
            let inside = (0..plan.words.len()).filter(|i| (a..b).contains(&(*i as f32 * 0.5 + 0.2))).map(|i| nth(line, i));
            ProbeResult { id: p.id, text: inside.collect::<Vec<_>>().join(" "), words: vec![] }
        }));
        assert!(next(&plan, &heard).is_empty(), "{line}: a word heard right in both listens is not asked again");
    }
}

/// Speech-to-text wrote the word and its neighbour as one long word. The word is in there, said right or not.
#[test]
fn a_word_joined_to_its_neighbour_is_no_slip() {
    let line = "தமிழ் நாடு ரொம்ப பெரிசு";
    let plan = plan(line, Lang::Ta);
    let mut heard = vec![timed(line)];
    loop {
        let probes = next(&plan, &heard);
        if probes.is_empty() {
            break;
        }
        heard.extend(probes.iter().map(|p| {
            let text = if p.span.unwrap().0 < 0.5 { "தமிழ்நாடு" } else { "ரொம்ப பெரிசு" };
            ProbeResult { id: p.id, text: text.into(), words: vec![] }
        }));
    }
    assert!(report(&plan, &heard).words.iter().all(|w| w.verdict == Verdict::Ok));
}

/// A native voice said this line right, and was told that "avu" (them) was "yaavu" (which).
#[test]
fn a_y_that_slides_in_between_two_vowels_is_no_slip() {
    let line = "ನನ್ನ ಅಡುಗೆಗೆ ಅವು ಬೇಕು";
    let slid = hear(line, line, |i| if i == 2 { "ಯಾವು".into() } else { nth(line, i) });
    assert_ne!(slid.words[2].verdict, Verdict::Slip);
    // Another first sound is still one.
    let other = hear(line, line, |i| if i == 3 { "ಬೆಕು".into() } else { nth(line, i) });
    assert_eq!(other.words[3].verdict, Verdict::Slip);
}

/// A player sees "you meant, a normal ear wrote, the street heard". The normal ear is the whole line alone.
#[test]
fn the_plain_words_are_what_the_whole_line_wrote_in_each_place() {
    let plan = plan("ಹಳ್ಳಿ ದೂರ ಹಳ್ಳಿ ಅಣ್ಣ", Lang::Kn);
    let plain = plain_words(&plan, &[timed("ಹಳ್ಳಿ ದೂರ ಹಲ್ಲಿ")]);
    assert_eq!(plain, [Some("ಹಳ್ಳಿ".into()), Some("ದೂರ".into()), Some("ಹಲ್ಲಿ".into()), None]);
    assert_eq!(plain_words(&plan, &[]), [None, None, None, None]);
}

/// "ನಮ್ಮ ಹಲ್ಲಿ" is our lizard. Speech-to-text writes "our village" each time it hears the word next to a neighbour, and
/// "lizard" only when it hears the word alone. This is a real clip (lab/bench/narrow.py has more like it).
#[test]
fn a_slip_that_every_neighbour_hides_is_found_in_the_word_alone() {
    let said = |alone: &str| {
        let plan = plan(LINE, Lang::Kn);
        let mut heard = vec![timed(LINE)];
        for _round in 0..3 {
            let probes = next_careful(&plan, &heard);
            heard.extend(probes.into_iter().map(|p| {
                let (a, b) = p.span.unwrap();
                let inside: Vec<usize> = (0..5).filter(|i| (a..b).contains(&(*i as f32 * 0.5 + 0.2))).collect();
                let text = if inside == [1] { alone.to_string() } else { inside.iter().map(|i| nth(LINE, *i)).collect::<Vec<_>>().join(" ") };
                ProbeResult { id: p.id, text, words: vec![] }
            }));
        }
        assert!(next_careful(&plan, &heard).is_empty());
        (report(&plan, &heard), heard.len())
    };
    let (r, _) = said("ಹಲ್ಲಿ");
    assert_eq!((r.words[1].verdict, r.words[1].heard.as_str()), (Verdict::Slip, "ಹಲ್ಲಿ"));
    assert!(r.words.iter().enumerate().all(|(i, w)| i == 1 || w.verdict == Verdict::Ok));
    // Said right: one listen more than the smallest plan, and no slip.
    let (r, listens) = said("ಹಳ್ಳಿ");
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok));
    assert_eq!(listens, 5);
    // A rough cut of the word alone is no known word: the neighbours still speak for the speaker.
    assert_ne!(said("ಹಣ್ಣಿ").0.words[1].verdict, Verdict::Slip);
}

/// The whole line, the listens that hold a neighbour, and the word alone: each with its own answer for word 1 of LINE.
fn village(line: &str, beside: &str, alone: &str) -> Report {
    let plan = plan(LINE, Lang::Kn);
    let with = |word: &str| (0..5).map(|i| if i == 1 { word.to_string() } else { nth(LINE, i) }).collect::<Vec<_>>();
    let mut heard = vec![timed(&with(line).join(" "))];
    for _round in 0..2 {
        heard.extend(next_careful(&plan, &heard).into_iter().map(|p| {
            let (a, b) = p.span.unwrap();
            let inside: Vec<usize> = (0..5).filter(|i| (a..b).contains(&(*i as f32 * 0.5 + 0.2))).collect();
            let said = with(if inside == [1] { alone } else { beside });
            ProbeResult { id: p.id, text: inside.iter().map(|i| said[*i].clone()).collect::<Vec<_>>().join(" "), words: vec![] }
        }));
    }
    report(&plan, &heard)
}

/// "Our lizard" passes in the sentence, and so can a right word that was said fast. The report must not hide that.
#[test]
fn a_slip_says_if_only_the_word_alone_showed_it() {
    let proof = |line, beside, alone| {
        let r = village(line, beside, alone);
        assert!(r.words.iter().enumerate().all(|(i, w)| i == 1 || w.proof.is_none()));
        (r.words[1].verdict, r.words[1].proof)
    };
    let (right, near) = ("ಹಳ್ಳಿ", "ಹಲ್ಲಿ");
    assert_eq!(proof(right, right, near), (Verdict::Slip, Some(Proof::Alone)));
    assert_eq!(proof(right, near, near), (Verdict::Slip, Some(Proof::Together)));
    assert_eq!(proof(near, right, near), (Verdict::Slip, Some(Proof::Together)));
    assert_eq!(proof(right, right, right), (Verdict::Ok, None));
    // In doubt: there is no slip, so there is no proof of one.
    assert_eq!(proof(right, right, "ಹಣ್ಣಿ"), (Verdict::Unsure, None));
}

/// A word with a pause on both sides is cut alone in every round. Three such listens are still one kind of proof.
#[test]
fn a_word_between_pauses_has_no_neighbour_to_show_the_slip() {
    let plan = plan("ಹಳ್ಳಿ ದೂರ", Lang::Kn);
    let at = |text: &str, start: f32| HeardWord { text: text.into(), start, end: start + 0.4 };
    let mut heard = vec![ProbeResult { id: 0, text: "ಹಳ್ಳಿ ದೂರ".into(), words: vec![at("ಹಳ್ಳಿ", 0.0), at("ದೂರ", 2.0)] }];
    for _round in 0..2 {
        heard.extend(next_careful(&plan, &heard).into_iter().map(|p| {
            let text = if p.span.unwrap().0 < 1.0 { "ಹಲ್ಲಿ" } else { "ದೂರ" };
            ProbeResult { id: p.id, text: text.into(), words: vec![] }
        }));
    }
    let w = &report(&plan, &heard).words[0];
    assert_eq!((w.verdict, w.proof), (Verdict::Slip, Some(Proof::Alone)));
}

/// Real answers for a real person who said the line right. The m of the word before is in the cut of "eeri" (lake), so
/// each listen to the word alone wrote "meeri". That is one mistake heard three times, and "meeri" is no known near word.
#[test]
fn a_sound_from_the_word_before_is_not_three_opinions() {
    let line = "வண்டலூர் அருகேயுள்ள நல்லம்பாக்கம் ஏரி உடைந்தது";
    let plan = plan(line, Lang::Ta);
    let mut heard = vec![timed("வண்டலூர் அருகேயுள்ள நலம்பாக்கம் ஏரி உடைந்தது.")];
    for (id, text) in [(1, "வண்டலூர் அருகேயுள்ள"), (3, "நலம்பாக்கம் ஏரி"), (4, "மீறி உடைந்தது"), (104, "மேரி"), (304, "மேரி"), (204, "மேரி.")] {
        heard.push(ProbeResult { id, text: text.into(), words: vec![] });
    }
    assert_eq!(report(&plan, &heard).words[3].verdict, Verdict::Unsure);
}

/// Real answers for a computer voice that said "daam" (price) for "dam" (breath). The line and the listen with a neighbour
/// wrote it too, and the first cut of the word alone was rough. So the tight cut is a new opinion, and the third one.
#[test]
fn a_second_cut_that_hears_more_than_the_first_still_counts() {
    let plan = plan("सीढ़ी चढ़कर दम फूल गया", Lang::Hi);
    let mut heard = vec![timed("सीढ़ी चढ़कर दाम फूल गया।")];
    for (id, text) in [(1, "सीढ़ी चढ़कर"), (3, "दाम फूल गया।"), (103, "दंप"), (303, "दाम"), (203, "दंप।")] {
        heard.push(ProbeResult { id, text: text.into(), words: vec![] });
    }
    let w = &report(&plan, &heard).words[2];
    assert_eq!((w.verdict, w.heard.as_str(), w.proof), (Verdict::Slip, "दाम", Some(Proof::Together)));
}

/// "ghar mein" (in the house) and "ghar main" (house, I). A cut that runs on into the next word may change the length of
/// the last vowel in Hindi, but not the vowel. The Kannada rule, where the vowel may change too, hid this slip.
#[test]
fn a_hindi_word_of_one_syllable_is_judged_by_its_vowel() {
    let line = "घर में पानी है";
    let said = |word: &str| hear_in(Lang::Hi, line, line, |i| if i == 1 { word.into() } else { nth(line, i) });
    let r = said("मैं");
    assert_eq!((r.words[1].verdict, r.words[1].heard.as_str()), (Verdict::Slip, "मैं"));
    assert!(r.words.iter().enumerate().all(|(i, w)| i == 1 || w.verdict == Verdict::Ok), "{r:#?}");
    assert!(said("में").words.iter().all(|w| w.verdict == Verdict::Ok));
}

/// "pata hai ki nahin" said fast: each close listen writes "ke" for "ki", and the person said it right. The whole line shows
/// it, so the ear may ask and not blame. When the whole line wrote the other word too, the proof is as strong as in every word.
#[test]
fn a_small_hindi_word_that_the_line_has_right_is_only_a_question() {
    for (line, at, other) in [
        ("पता है कि नहीं", 2, "के"),
        ("चाय की दुकान", 1, "के"),
        ("मेरा तो घर", 1, "तू"),
        ("यहाँ से जाओ", 1, "सी"),
        ("घर में पानी", 1, "मैं"),
        ("पानी है ठंडा", 1, "हा"),
        ("पानी हैं ठंडे", 1, "हाँ"),
        ("यहाँ सौ पानी", 1, "सा"),
    ] {
        let said = |i: usize| if i == at { other.to_string() } else { nth(line, i) };
        let wrong = (0..line.split(' ').count()).map(said).collect::<Vec<_>>().join(" ");
        let proof = |whole: &str| {
            let w = hear_in(Lang::Hi, line, whole, said).words[at].clone();
            (w.verdict, w.heard, w.proof)
        };
        assert_eq!(proof(line), (Verdict::Slip, other.into(), Some(Proof::Alone)), "{line}");
        assert_eq!(proof(&wrong), (Verdict::Slip, other.into(), Some(Proof::Together)), "{line}");
    }
}

/// Speech-to-text writes the word "do" (two) as "2" when it hears it alone. That listen heard the near word too.
#[test]
fn a_near_word_written_in_digits_is_still_that_word() {
    let plan = plan("तुम तो आओ", Lang::Hi);
    let verdict = |plain: &str| {
        let mut heard = vec![timed("तुम तो आओ")];
        for (id, text) in [(1, "तुम"), (2, "दो आओ"), (102, "दो"), (202, plain)] {
            heard.push(ProbeResult { id, text: text.into(), words: vec![] });
        }
        let w = report(&plan, &heard).words[1].clone();
        (w.verdict, w.heard)
    };
    assert_eq!(verdict("2।"), (Verdict::Slip, "दो".into()));
    // Another number says nothing about the word.
    assert_eq!(verdict("3।").0, Verdict::Unsure);
}

/// The word at place 1 of a line, said as `said`: every listen that holds it writes `beside`, or `alone` when it holds
/// nothing else. Gives the report and how many listens the line took.
fn game_word(line: &str, lang: Lang, beside: &str, alone: &str) -> (Report, usize) {
    let plan = plan(line, lang);
    let words = line.split(' ').count();
    let with: Vec<String> = (0..words).map(|i| if i == 1 { beside.into() } else { nth(line, i) }).collect();
    let mut heard = vec![timed(&with.join(" "))];
    for _round in 0..2 {
        heard.extend(next_careful(&plan, &heard).into_iter().map(|p| {
            let (a, b) = p.span.unwrap();
            let inside: Vec<usize> = (0..words).filter(|i| (a..b).contains(&(*i as f32 * 0.5 + 0.2))).collect();
            let text = if inside == [1] { alone.to_string() } else { inside.iter().map(|i| with[*i].clone()).collect::<Vec<_>>().join(" ") };
            ProbeResult { id: p.id, text, words: vec![] }
        }));
    }
    (report(&plan, &heard), heard.len())
}

/// Three words of the game whose near word is a big change of sound: village and lizard, distance and thread, road and
/// cheap. The change is too big to blame in a word that nobody listed. In a listed pair both are real words.
#[test]
fn a_listed_near_word_is_a_slip_also_when_the_sounds_are_far_apart() {
    for (line, lang, near) in [
        ("మా పల్లె చాలా దూరం", Lang::Te, "పల్లి"),
        ("ఊరు దూరం కాదు బాబు", Lang::Te, "దారం"),
        ("આ રસ્તો ક્યાં જાય", Lang::Gu, "સસ્તો"),
    ] {
        let right = nth(line, 1);
        let (r, _) = game_word(line, lang, near, near);
        assert_eq!((r.words[1].verdict, r.words[1].heard.as_str()), (Verdict::Slip, near), "{right}");
        // The word alone was heard right: that listen takes the side of the speaker.
        assert_ne!(game_word(line, lang, near, &right).0.words[1].verdict, Verdict::Slip, "{right}");
        // Said right: such a word costs no listen of its own. The whole line, and one for every two words.
        let (r, listens) = game_word(line, lang, &right, &right);
        assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{right}");
        assert_eq!(listens, 3, "{right}");
    }
}

/// The word at place 1 of a line that the person said right. `whole` is what the whole line wrote. `listens` says what each
/// listen wrote, by its id. Every other listen wrote the line as it is.
fn verdict_with(lang: Lang, line: &str, whole: &str, listens: &[(u32, &str)]) -> Verdict {
    verdict_at(1, lang, line, whole, listens)
}

/// The same for the word at another place.
fn verdict_at(at: usize, lang: Lang, line: &str, whole: &str, listens: &[(u32, &str)]) -> Verdict {
    let plan = plan(line, lang);
    let mut heard = vec![timed(whole)];
    for _round in 0..3 {
        heard.extend(next_careful(&plan, &heard).into_iter().map(|p| {
            let i = (p.id % 100 - 1) as usize;
            let right = if p.id < 100 { format!("{} {}", nth(line, i), line.split(' ').nth(i + 1).unwrap_or("")) } else { nth(line, i) };
            let text = listens.iter().find(|(id, _)| *id == p.id).map_or(right.trim().to_string(), |(_, text)| text.to_string());
            ProbeResult { id: p.id, text, words: vec![] }
        }));
    }
    report(&plan, &heard).words[at].verdict
}

/// Right words that a review of the list found blamed. "Saala" and "saalu" are far apart, so no neighbour can hide the change:
/// one listen with a neighbour that heard the right word is enough to stop the blame.
#[test]
fn a_neighbour_that_heard_the_right_word_clears_it_when_the_near_word_is_far_away() {
    for (lang, line, whole, listens) in [
        (Lang::Kn, "ನಮ್ಮ ಸಾಲ ಇದೆ", "ನಮ್ಮ ಸಾಲು ಇದೆ", [(1, "ನಮ್ಮ ಸಾಲ"), (2, "ಸಾಲ ಇದೆ"), (102, "ಸಾಲು"), (202, "ಸಾಲು")]),
        (Lang::Kn, "ನಮ್ಮ ಸಾಲ ಬಹಳ ಇದೆ", "ನಮ್ಮ ಸಾಲು ಬಹಳ ಇದೆ", [(1, "ನಮ್ಮ ಸಾಲ"), (2, "ಸಾಲ ಬಹಳ"), (102, "ಸಾಲು"), (202, "ಸಾಲು")]),
        (Lang::Kn, "ನನಗೆ ಹತ್ತು ಇಡ್ಲಿ", "ನನಗೆ ಹತ್ತು ಇಡ್ಲಿ", [(1, "ನನಗೆ ಹತ್ತಿ"), (2, "ಹತ್ತು ಇಡ್ಲಿ"), (102, "ಹತ್ತಿ"), (202, "ಹತ್ತಿ")]),
        (Lang::Te, "నాకు పల్లి కావాలి", "నాకు పల్లె కావాలి", [(1, "నాకు పల్లి"), (2, "పల్లి కావాలి"), (102, "పల్లె"), (202, "పల్లె")]),
    ] {
        assert_ne!(verdict_with(lang, line, whole, &listens), Verdict::Slip, "{line}");
        // No listen heard the right word: that is still a slip. "Saalu ide" is no such listen, also when the cut runs on.
        let near = listens[2].1;
        let (before, after) = (format!("{} {near}", nth(line, 0)), format!("{near} {}", nth(line, 2)));
        assert_eq!(verdict_with(lang, line, whole, &[(1, &before), (2, &after), listens[2], listens[3]]), Verdict::Slip, "{line}");
    }
}

/// Pairs of the game that a right speaker makes: the h that fast Kannada drops, two forms of one word, a sound that comes
/// from the word before. A player can learn them, but the ear may not blame them.
#[test]
fn pairs_that_a_right_speaker_makes_are_not_blamed() {
    for (lang, line, listens) in [
        (Lang::Kn, "ಅಣ್ಣ ಹಾಡು", vec![(1, "ಅಣ್ಣ ಆಡು"), (102, "ಆಡು"), (202, "ಆಡು")]),
        (Lang::Kn, "ಅಣ್ಣ ಹೇಳು", vec![(1, "ಅಣ್ಣ ಏಳು"), (102, "ಏಳು"), (202, "ಏಳು")]),
        (Lang::Kn, "ಅದನ್ನು ಹಿಡಿ", vec![(1, "ಅದನ್ನು ಇಡಿ"), (102, "ಇಡಿ"), (202, "ಇಡಿ")]),
        (Lang::Kn, "ಒಂದು ಹಕ್ಕಿ", vec![(1, "ಒಂದು ಅಕ್ಕಿ"), (102, "ಅಕ್ಕಿ"), (202, "ಅಕ್ಕಿ"), (302, "ಅಕ್ಕಿ")]),
        (Lang::Gu, "મારે ઘેર જવું છે", vec![(1, "મારે ઘર"), (2, "ઘર જવું"), (102, "ઘર"), (202, "ઘર")]),
        (Lang::Gu, "બાદ અહીં આવો", vec![(1, "બાદ દહીં"), (2, "દહીં આવો"), (102, "દહીં"), (202, "દહીં")]),
        (Lang::Mr, "माझा पत्ता इथे आहे", vec![(1, "माझा पत्ते"), (2, "पत्ते इथे"), (102, "पत्ते"), (202, "पत्ते")]),
        (Lang::Hi, "आज शाम को आना", vec![(1, "आज श्याम"), (2, "श्याम को"), (102, "श्याम"), (202, "श्याम")]),
        (Lang::Pa, "ਮੇਰੇ ਵਾਲ ਲੰਮੇ ਹਨ", vec![(1, "ਮੇਰੇ ਬਾਲ"), (2, "ਬਾਲ ਲੰਮੇ"), (102, "ਬਾਲ"), (202, "ਬਾਲ")]),
        (Lang::Bn, "আমার মাছ চাই", vec![(1, "আমার মাস"), (2, "মাস চাই"), (102, "মাস"), (202, "মাস")]),
    ] {
        assert_ne!(verdict_with(lang, line, line, &listens), Verdict::Slip, "{line}");
    }
}

/// "Veelai irukku" (there is work), said right: the last vowel melts into the next word, so each listen that ends at that place
/// can write "veeli" (fence). The whole line wrote the right word, and no listen without that place says another thing.
#[test]
fn a_last_vowel_that_melts_into_the_next_word_is_not_blamed_without_a_witness() {
    for (lang, line, at, near) in [
        (Lang::Ta, "சரி போலாம் எனக்கு நிறைய வேலை இருக்கு", 4, "வேலி"),
        (Lang::Ta, "சரி அண்ணா பசி எடுக்குது போலாம்", 2, "பசு"),
        (Lang::Te, "ఒక మామిడి ముక్క ఇవ్వండి", 2, "ముక్కు"),
        (Lang::Hi, "कटोरा आप कटोरा कहाँ ले जा रहे हैं", 0, "कटोरी"),
    ] {
        let id = at as u32 + 1;
        let beside = format!("{near} {}", nth(line, at + 1));
        let listens = [(id, beside.as_str()), (100 + id, near), (200 + id, near), (300 + id, near)];
        assert_ne!(verdict_at(at, lang, line, line, &listens), Verdict::Slip, "{line}");
        // The whole line wrote the near word too: now it is a slip.
        let whole = (0..line.split(' ').count()).map(|i| if i == at { near.into() } else { nth(line, i) }).collect::<Vec<_>>().join(" ");
        assert_eq!(verdict_at(at, lang, line, &whole, &listens), Verdict::Slip, "{line}");
    }
}

/// Real answers for a computer voice that said "halli" (lizard) for "haLLi" (village) into the microphone of the live site. The line, the
/// listen with a neighbour and the tight cut wrote the village. The word alone wrote the lizard, in both ways of writing.
/// The listens are split, so nobody may say "I understood you", and nobody may blame the speaker.
#[test]
fn a_word_whose_listens_are_split_is_not_sure() {
    let plan = plan(LINE, Lang::Kn);
    let hear = |tight: &str, plain: &str| {
        let mut heard = vec![timed("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ.")];
        for (id, text) in [(1, "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ"), (3, "ತುಂಬಾ ದೂರ ಇದೆ"), (4, "ಸ್ವಲ್ಪ ದೂರ ಇದೆ"), (102, "ಹಲ್ಲಿತು"), (302, tight), (202, plain)] {
            heard.push(ProbeResult { id, text: text.into(), words: vec![] });
        }
        report(&plan, &heard)
    };
    let r = hear("ಹಳ್ಳಿ", "ಹಲ್ಲಿತು.");
    assert_eq!((r.words[1].verdict, r.words[1].heard.as_str()), (Verdict::Unsure, "ಹಲ್ಲಿ"));
    assert!(r.words.iter().enumerate().all(|(i, w)| i == 1 || w.verdict == Verdict::Ok), "{r:#?}");
    // Only one listen wrote the lizard: the others speak for the speaker.
    assert_eq!(hear("ಹಳ್ಳಿ", "ಹಳ್ಳಿ.").words[1].verdict, Verdict::Ok);
}

/// The evidence of a report: a listen that disagrees or failed stands next to the others, each at the place that was sent.
#[test]
fn every_listen_is_shown_with_its_place_and_what_it_wrote() {
    let plan = plan(LINE, Lang::Kn);
    let (mut heard, mut sent, mut lost) = (vec![], vec![], vec![]);
    loop {
        let probes = next(&plan, &heard);
        if probes.is_empty() {
            break;
        }
        for p in probes {
            // The lizard, but one of the listens to the word alone writes the village, and the last two words get no answer.
            let text = match p.span {
                None => LINE,
                Some((start, _)) if start < 0.4 => "ನಮ್ಮ ಹಲ್ಲಿ",
                Some((start, _)) if start < 0.9 && p.mode == Mode::Transcribe => "ಹಳ್ಳಿ.",
                Some((start, _)) if start < 0.9 => "ಹಲ್ಲಿತು",
                Some((start, _)) if start < 1.4 => "ತುಂಬಾ ದೂರ",
                Some(_) => "",
            };
            if text.is_empty() {
                lost.push(p.id);
            }
            heard.push(if p.span.is_none() { timed(text) } else { ProbeResult { id: p.id, text: text.into(), words: vec![] } });
            sent.push(p);
        }
    }
    let all = listens(&plan, &heard, &lost, 2.42);
    assert_eq!(all.len(), sent.len());
    for (l, p) in all.iter().zip(&sent) {
        let (from, to) = p.span.unwrap_or((0.0, 2.42));
        assert!((l.from - from).abs() < 0.006 && (l.to - to.min(2.42)).abs() < 0.006 && l.mode == p.mode, "{l:?} {p:?}");
        assert_eq!((l.failed, l.wrote.is_empty()), (lost.contains(&p.id), lost.contains(&p.id)));
    }
    let of = |i: u32| all.iter().filter(move |l| l.words.contains(&i) && !l.failed);
    let village: Vec<_> = of(1).map(|l| (l.words.len(), l.text.as_str(), l.wrote[l.words.iter().position(|w| *w == 1).unwrap()].as_deref())).collect();
    assert_eq!(village, [(5, LINE, Some("ಹಳ್ಳಿ")), (2, "ನಮ್ಮ ಹಲ್ಲಿ", Some("ಹಲ್ಲಿ")), (1, "ಹಲ್ಲಿತು", Some("ಹಲ್ಲಿ")), (1, "ಹಳ್ಳಿ.", Some("ಹಳ್ಳಿ"))]);
    assert!(all.iter().any(|l| l.failed && l.words == [3, 4]), "{all:#?}");
}

/// Real answers for a real person who had never seen the game. "aNNa, nuura" (brother, hundred) was said in one go. The whole
/// line has it right, and each cut wrote "anna" (cooked rice), with the n of the next word. The driver blamed them for it.
#[test]
fn a_word_that_runs_into_the_same_sound_is_only_a_question() {
    let line = "ಅಣ್ಣ, ನೂರ ಅರವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?";
    let said = |next_starts: f32, whole: &str| {
        let plan = plan(line, Lang::Kn);
        let times = [(0.37, 0.74), (next_starts, 1.24), (1.26, 2.0), (2.3, 3.16), (3.16, 3.87)];
        let words = whole.split(' ').zip(times).map(|(w, (start, end))| HeardWord { text: w.into(), start, end }).collect();
        let mut heard = vec![ProbeResult { id: 0, text: whole.into(), words }];
        for (id, text) in [(1, "ಅನ್ನ ನೂರ"), (3, "ಆವ್ರಾತು ರೂಪಾಯಿ ಗಯೇ"), (4, "ರೂಪಾಯಾ ಗಯೇ ಬರ್ತಿರಾ"), (101, "ಅನ್ನ"), (301, "ಅನ್ನ"), (201, "ಅನ್ನ.")] {
            heard.push(ProbeResult { id, text: text.into(), words: vec![] });
        }
        let w = report(&plan, &heard).words[0].clone();
        (w.verdict, w.heard, w.proof)
    };
    let rice = |proof| (Verdict::Slip, "ಅನ್ನ".to_string(), Some(proof));
    assert_eq!(said(0.74, line), rice(Proof::Alone));
    // With a pause the n is their own, and when the whole line wrote rice too, that is what they said.
    assert_eq!(said(1.0, line), rice(Proof::Together));
    assert_eq!(said(0.74, "ಅನ್ನ, ನೂರ ಅರವತ್ತು ರೂಪಾಯಿಗೆ ಬರ್ತೀರಾ?"), rice(Proof::Together));
}

/// Speech-to-text writes "one fifty" in many ways, and all of them are right. A red "fifty" teaches nobody anything.
#[test]
fn an_english_price_in_the_line_is_never_blamed_however_it_is_written() {
    let lines = [
        (Lang::Kn, "ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", "ವನ್ ಫಿಫ್ಟಿ/ಒನ್‌ಫಿಫ್ಟಿ/ಓನ್ ಫಿಪ್ಟಿ/ನೂರೈವತ್ತು"),
        (Lang::Ta, "ஒன் ஃபிஃப்டி தரேன்", "வன் பிஃப்டி/ஒன்ஃபிஃப்டி/ஒன் பிப்டி"),
        (Lang::Te, "వన్ ఫిఫ్టీ ఇస్తాను", "వన్ ఫిఫ్టి/వన్‌ఫిఫ్టీ"),
        (Lang::Ml, "വൺ ഫിഫ്റ്റി തരാം", "വൺ ഫിഫ്ടി/വൻ ഫിഫ്റ്റി/വൺഫിഫ്റ്റി"),
        (Lang::Hi, "वन फिफ्टी ले लो", "वन फ़िफ़्टी/वनफिफ्टी"),
    ];
    for (lang, line, spellings) in lines {
        let after: Vec<&str> = line.split_whitespace().skip(2).collect();
        for price in ["150", "₹150", "one fifty", "One Fifty", "onefifty", "one 50"].into_iter().chain(spellings.split('/')) {
            let whole = format!("{price} {}", after.join(" "));
            // A close listen writes the price in the same way, or something else altogether.
            for close in [price, "ಆನ್ ಫಿಟ್ಟಿ", "50", ""] {
                let words = price.split(' ').count();
                let r = hear_in(lang, line, &whole, |i| match i {
                    0 => close.into(),
                    i if i < words => String::new(),
                    i => nth(&whole, i),
                });
                assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{whole}, close: {close}: {r:#?}");
            }
        }
    }
    let joined = "ಒನ್ ಫಿಫ್ಟಿಕೊಡ್ತೀನಿ";
    let r = hear("ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", joined, |i| nth(joined, i));
    assert!(r.words.iter().all(|w| w.verdict == Verdict::Ok), "{r:#?}");
}

/// Another price is not a slip of the tongue: the ear does not blame it, and it does not say that it was right.
#[test]
fn another_english_price_is_not_blamed_and_not_called_right() {
    let line = "ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ";
    for whole in ["ಒನ್ ಸಿಕ್ಸ್ಟಿ ಕೊಡ್ತೀನಿ", "one sixty ಕೊಡ್ತೀನಿ", "160 ಕೊಡ್ತೀನಿ"] {
        let r = hear(line, whole, |i| nth(whole, i));
        let verdicts: Vec<Verdict> = r.words.iter().map(|w| w.verdict).collect();
        assert_eq!(verdicts[1..], [Verdict::Unsure, Verdict::Ok], "{whole}: {r:#?}");
        assert_ne!(verdicts[0], Verdict::Slip, "{whole}");
        assert_eq!(rupees(&r.heard, Lang::Kn), Some(160));
    }
}

/// The word next to the price is the one that the player learns: "kodtiini" for "koDtiini" is a slip, as beside a Kannada number.
#[test]
fn the_word_beside_an_english_price_is_judged_as_ever() {
    for (line, whole) in [("ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", "150 ಕೊದ್ತೀನಿ"), ("ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", "ವನ್ ಫಿಫ್ಟಿ ಕೊದ್ತೀನಿ"), ("ನೂರ ಐವತ್ತು ಕೊಡ್ತೀನಿ", "ನೂರ ಐವತ್ತು ಕೊದ್ತೀನಿ")] {
        let r = hear(line, whole, |i| nth(whole, i));
        let verdicts: Vec<Verdict> = r.words.iter().map(|w| w.verdict).collect();
        assert_eq!(verdicts, [Verdict::Ok, Verdict::Ok, Verdict::Slip], "{whole}: {r:#?}");
        assert_eq!(r.words[2].slip.as_ref().unwrap().kind, SlipKind::Retroflex);
    }
}
