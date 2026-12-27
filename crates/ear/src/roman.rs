//! A Roman spelling that a learner can read. The scheme is in the crate docs.

use crate::script::{group, group_marks, read, Class};
use crate::sound::*;
use crate::Lang;

/// Splits text into aksharas, the written syllables of Indian scripts.
///
/// A cluster stays together (`ಹಳ್ಳಿ` gives `ಹ`, `ಳ್ಳಿ`), and a final consonant is
/// one of its own (`ಬಸ್` gives `ಬ`, `ಸ್`). A run of Latin letters or digits is one
/// unit. Spaces and punctuation are dropped. Slip positions in a report are
/// indexes into this list.
pub fn aksharas(text: &str, lang: Lang) -> Vec<String> {
    group(text, lang).into_iter().map(|a| a.text).collect()
}

/// Writes text in Roman letters. See the crate docs for the scheme.
pub fn roman(text: &str, lang: Lang) -> String {
    let mut out = String::new();
    let mut word = String::new();
    for ch in text.chars() {
        // Only white space and punctuation end a word. Joiners stay inside it.
        if read(ch, lang).class == Class::Space {
            out.push_str(&roman_word(&word, lang));
            word.clear();
            out.push(stop(ch));
        } else {
            word.push(ch);
        }
    }
    out.push_str(&roman_word(&word, lang));
    out
}

/// The marks that end or split a sentence, in Latin.
fn stop(ch: char) -> char {
    match ch {
        '।' | '॥' | '᱾' | '᱿' | '꯫' | '۔' => '.',
        '؟' => '?',
        '،' => ',',
        '؛' => ';',
        _ => ch,
    }
}

/// The same as [`roman`], but a price that is said in English is written in English: "one fifty koDtiini" for
/// "ಒನ್ ಫಿಫ್ಟಿ ಕೊಡ್ತೀನಿ", and not "on phiphTi".
pub fn roman_as_people_write(text: &str, lang: Lang) -> String {
    let (mut out, mut at) = (String::new(), 0);
    for n in crate::prices::english_numbers(text, lang) {
        out.push_str(&roman(&text[at..n.start], lang));
        out.push_str(&n.latin);
        at = n.end;
    }
    out.push_str(&roman(&text[at..], lang));
    out
}

fn roman_word(word: &str, lang: Lang) -> String {
    let letters: Vec<_> = word.chars().map(|c| read(c, lang)).collect();
    if letters.iter().any(|l| matches!(l.class, Class::Foreign | Class::Digit)) {
        // Digits of any script become 0 to 9. Latin letters stay.
        return letters
            .iter()
            .map(|l| if l.class == Class::Digit { char::from(b'0' + (l.off - 0x66).min(9)) } else { l.ch })
            .collect();
    }
    let mut ps = phones_of(&group_marks(word, lang, true), lang);
    drop_silent_vowels(&mut ps, lang);
    // In Malayalam a word that ends in a bare virama ends in a very short u.
    let short_u = lang == Lang::Ml && word.ends_with('\u{0D4D}');
    let mut s = String::new();
    for i in 0..ps.len() {
        s.push_str(&spell(&ps, i, lang));
    }
    if short_u && !s.ends_with('u') {
        s.push('u');
    }
    s
}

/// The languages of the north write some vowels that nobody says: the last one of
/// a word, and one between two spoken syllables. Bodo and Assamese drop only the last,
/// and Sindhi says it.
fn drop_silent_vowels(ps: &mut Vec<Phone>, lang: Lang) {
    if matches!(lang, Lang::En | Lang::Sd) || !has_silent_a(lang) {
        return;
    }
    let is_v = |p: &Phone| matches!(p.sound, Sound::V { .. });
    let silent = |p: &Phone| matches!(p.sound, Sound::V { inherent: true, long: false, nasal: false, .. });
    let vowels = ps.iter().filter(|p| is_v(p)).count();
    // A final cluster ("mitra", "gupt") keeps its vowel in speech only after r, y, v.
    let n = ps.len();
    if vowels > 1 && n >= 2 && silent(&ps[n - 1]) {
        let cluster = n >= 3 && !is_v(&ps[n - 2]) && !is_v(&ps[n - 3]);
        let glide_end = matches!(
            ps[n - 2].sound,
            Sound::C { manner: Manner::Tap | Manner::Glide | Manner::Lateral | Manner::Nasal, .. }
        );
        // Nepali keeps it after every cluster: "huncha".
        if !(cluster && (glide_end || lang == Lang::Ne)) {
            ps.pop();
        }
    }
    if matches!(lang, Lang::Brx | Lang::As) {
        return;
    }
    // From the right: V C a C V loses its a.
    let mut i = ps.len();
    while i > 0 {
        i -= 1;
        if i >= 2 && i + 2 < ps.len() && silent(&ps[i]) && !is_v(&ps[i - 1]) && is_v(&ps[i - 2]) && !is_v(&ps[i + 1]) && is_v(&ps[i + 2]) {
            let long = matches!(ps[i - 1].sound, Sound::C { long: true, .. });
            if !long {
                ps.remove(i);
                i = i.saturating_sub(2);
            }
        }
    }
}

fn spell(ps: &[Phone], i: usize, lang: Lang) -> String {
    use {Manner::*, Place::*};
    match ps[i].sound {
        Sound::V { q, long, nasal, .. } => {
            // In Manipuri the vowel before i is said e, and before u it is o.
            let then = ps.get(i + 1).map(|p| p.sound);
            let base = match (q, long) {
                (Quality::Round, _) if lang == Lang::Mni && matches!(then, Some(Sound::V { q: Quality::I, inherent: false, .. })) => "e",
                (Quality::Round, _) if lang == Lang::Mni && matches!(then, Some(Sound::V { q: Quality::U, inherent: false, .. })) => "o",
                (Quality::Round, _) => if matches!(lang, Lang::Bn | Lang::As | Lang::Brx) { "o" } else { "a" },
                // Bengali and Santali have no short partner for this vowel, so one letter is enough.
                (Quality::A, true) if matches!(lang, Lang::Bn | Lang::As | Lang::Brx | Lang::Sat) => "a",
                // Bodo in Latin letters writes this vowel, said with flat lips, as w.
                (Quality::O, _) if lang == Lang::Brx => "w",
                (Quality::A, true) => "aa",
                (Quality::A, false) => "a",
                (Quality::I, true) => "ii",
                (Quality::I, false) => "i",
                (Quality::U, true) => "uu",
                (Quality::U, false) => "u",
                (Quality::E, true) => "ee",
                (Quality::E, false) => "e",
                (Quality::O, true) => "oo",
                (Quality::O, false) => "o",
                (Quality::Ai, _) => "ai",
                (Quality::Au, _) => "au",
            };
            format!("{base}{}", if nasal { "n" } else { "" })
        }
        Sound::C { place, manner, voiced, puff, long } => {
            let next = ps.get(i + 1).map(|p| p.sound);
            let prev = i.checked_sub(1).map(|j| ps[j].sound);
            // Tamil writes one letter for p and b. Its place in the word decides.
            let voiced = if lang == Lang::Ta && manner == Stop {
                match prev {
                    Some(Sound::C { manner: Nasal, .. }) => true,
                    Some(Sound::V { .. }) => !long && matches!(next, Some(Sound::V { .. })) && place != Palatal,
                    Some(Sound::C { manner: Tap | Lateral | Curl | Glide, .. }) => !long && place != Palatal,
                    _ => false,
                }
            } else {
                voiced
            };
            // Santali holds back the last stop of a word and does not voice it: "dak", water.
            let voiced = voiced && !(lang == Lang::Sat && manner == Stop && next.is_none());
            if manner == Tap && long && lang == Lang::Ta {
                return "tr".into();
            }
            if manner == Trill {
                return if long { "tt" } else { "rr" }.into();
            }
            // ன்ற is said "ndr", and Malayalam ന്റ is said "nt".
            let after_n = matches!(prev, Some(Sound::C { manner: Nasal, place: Dental, .. }));
            if after_n && manner == Tap && lang == Lang::Ta {
                return "dr".into();
            }
            let one = match (manner, place, voiced) {
                (Stop, Velar, false) => "k",
                (Stop, Velar, true) => "g",
                (Stop, Palatal, false) if lang == Lang::Ta && !long => "s",
                (Stop, Palatal, false) => "ch",
                (Stop, Palatal, true) => "j",
                (Stop, Retroflex, false) => "T",
                (Stop, Retroflex, true) => "D",
                (Stop, Labial, false) => "p",
                (Stop, Labial, true) => "b",
                (Stop, _, false) => "t",
                (Stop, _, true) => "d",
                (Nasal, Retroflex, _) => "N",
                (Nasal, Labial, _) => "m",
                (Nasal, Velar, _) if matches!(next, Some(Sound::C { manner: Stop, place: Velar, .. })) => "n",
                (Nasal, Velar, _) if matches!(lang, Lang::Ne | Lang::Mai) && matches!(next, Some(Sound::C { .. })) => "n",
                (Nasal, Velar, _) => "ng",
                (Nasal, Palatal, _) if matches!(next, Some(Sound::V { .. })) => "ny",
                // A nasal before a stop is written n. Santali also ends words in this one: "iny", I.
                (Nasal, Palatal, _) if lang == Lang::Sat && next.is_none() => "ny",
                (Nasal, ..) => "n",
                (Sibilant, Dental, true) if lang == Lang::Brx => "j",
                (Sibilant, Dental, true) => "z",
                (Sibilant, Dental, _) => "s",
                (Sibilant, Retroflex, _) => "Sh",
                (Sibilant, ..) => "sh",
                (Fricative, Labial, _) => "f",
                (Fricative, Velar, _) => "x",
                (Fricative, ..) => "h",
                (Lateral, Retroflex, _) => "L",
                (Lateral, ..) => "l",
                (Tap, Retroflex, _) if !matches!(lang, Lang::Mai | Lang::Brx | Lang::As) => "R",
                (Tap | Trill, ..) => "r",
                (Curl, ..) => "zh",
                (Glide, Labial, _) if lang == Lang::Brx && !matches!(next, Some(Sound::V { .. })) => "o",
                (Glide, Labial, _) if matches!(lang, Lang::Sat | Lang::Mni) => "w",
                (Glide, Labial, _) => "v",
                (Glide, ..) => "y",
            };
            let mut s = String::new();
            if long {
                s.push_str(&one[..1]);
            }
            s.push_str(one);
            if puff {
                s.push('h');
            }
            s
        }
    }
}
