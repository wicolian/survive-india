//! Marks for a passage that is read aloud.

use strict_ear::*;

const TEXT: &str = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";

/// The report from the first listen alone: one word every half second.
fn read(said: &str) -> Reading {
    let words = said
        .split_whitespace()
        .enumerate()
        .map(|(i, w)| HeardWord { text: w.into(), start: 1.0 + i as f32 * 0.5, end: 1.5 + i as f32 * 0.5 })
        .collect();
    report(&plan(TEXT, Lang::Kn), &[ProbeResult { id: 0, text: said.into(), words }]).reading
}

#[test]
fn speed_counts_from_the_first_word_to_the_last() {
    let r = read(TEXT);
    // Five words in 2.5 seconds. The silent second before them does not count.
    assert_eq!((r.correct, r.seconds, r.correct_per_minute), (5, 2.5, 120));
    assert!(r.skipped.is_empty() && r.changed.is_empty() && r.added.is_empty());
}

#[test]
fn skipped_changed_and_added_words_are_told_apart() {
    let r = read("ನಮ್ಮ ಹಲ್ಲಿ ತುಂಬಾ ಇದೆ");
    assert_eq!((r.changed, r.skipped, r.correct), (vec![1], vec![3], 3));
    assert!(r.added.is_empty());

    let r = read("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ತುಂಬಾ ದೂರ ಇದೆ");
    assert_eq!((r.correct, r.added.len()), (5, 1));
    assert_eq!(r.added[0].text, "ತುಂಬಾ");
    assert!((2..=3).contains(&r.added[0].at) && r.added[0].end > r.added[0].start, "{:?}", r.added);
}
