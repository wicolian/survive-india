//! Sounds. Every script is read into one list of [`Phone`]s, described by how the
//! mouth makes them. Two spellings of one sound give the same phones, so a
//! spelling choice of speech-to-text is never taken for a slip.

use crate::script::*;
use crate::Lang;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Place { Velar, Palatal, Retroflex, Dental, Labial, Glottal }

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Manner { Stop, Nasal, Sibilant, Fricative, Lateral, Tap, Trill, Curl, Glide }

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Quality {
    /// The inherent vowel of Bengali and Odia is rounder than `A`.
    Round,
    A, I, U, E, O, Ai, Au,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Sound {
    C { place: Place, manner: Manner, voiced: bool, puff: bool, long: bool },
    V { q: Quality, long: bool, nasal: bool, inherent: bool },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Phone {
    pub sound: Sound,
    /// Index of the akshara that writes this sound.
    pub at: u32,
}

pub(crate) fn is_dravidian(lang: Lang) -> bool {
    matches!(lang, Lang::Kn | Lang::Ta | Lang::Te | Lang::Ml)
}

/// The language keeps short and long i and u apart in speech.
pub(crate) fn has_iu_length(lang: Lang) -> bool {
    !matches!(lang, Lang::Bn | Lang::Od | Lang::Gu | Lang::Mr | Lang::Ne | Lang::Kok | Lang::Mai | Lang::Brx | Lang::As)
}

/// The language writes an inherent vowel that nobody says, most of all at the end
/// of a word. Sanskrit says every one.
pub(crate) fn has_silent_a(lang: Lang) -> bool {
    !is_dravidian(lang) && !matches!(lang, Lang::Od | Lang::Sa | Lang::Sat | Lang::Mni)
}

/// Letters that have lost their own sound in one language. Speech-to-text writes
/// them by the spelling, so two of them are never a slip. `None`: the letter is
/// said as in the shared table.
fn merged(off: u8, nukta: bool, lang: Lang) -> Option<Sound> {
    use {Manner::*, Place::*};
    let table = |off: u8| Some(consonant(off, false, Lang::Hi));
    match (lang, off) {
        // One n. The three s letters are one s.
        (Lang::Ne | Lang::Mai | Lang::Brx | Lang::Sat, 0x23) => table(0x28),
        (Lang::Ne | Lang::Mai | Lang::Brx, 0x36 | 0x37) => table(0x38),
        // Sindhi draws air in for g, j, D and b, and has letters for that. Nobody has
        // shown yet that speech-to-text hears the difference, so the ear does not judge it.
        (Lang::Sd, 0x7B) => table(0x17),
        (Lang::Sd, 0x7C) => table(0x1C),
        (Lang::Sd, 0x7E) => table(0x21),
        (Lang::Sd, 0x7F) => table(0x2C),
        // The flapped D is said r. It keeps its place, so that compare.rs can also forgive a lost dot.
        (Lang::Mai | Lang::Brx | Lang::As, 0x21 | 0x22) if nukta => Some(cons(Retroflex, Tap, true, false)),
        // Bodo and Assamese have one row where Hindi has a curled and a dental one.
        // Every voiceless stop of Bodo has the puff, however it is written, and no voiced one.
        (Lang::Brx, 0x15..=0x18) => Some(cons(Velar, Stop, off >= 0x17, off < 0x17)),
        (Lang::Brx, 0x1F..=0x22) => Some(cons(Dental, Stop, off >= 0x21, off < 0x21)),
        (Lang::Brx, 0x24..=0x27) => Some(cons(Dental, Stop, off >= 0x26, off < 0x26)),
        (Lang::Brx, 0x2A..=0x2D) => Some(cons(Labial, Stop, off >= 0x2C, off < 0x2C)),
        (Lang::As, 0x1F..=0x22) => table(off + 5),
        (Lang::As, 0x1E | 0x23) => table(0x28),
        // The letters ch and chh are s, the letters j, jh and y are z, and the three
        // s letters are a sound of their own, from the back of the mouth.
        (Lang::As, 0x1A | 0x1B) => Some(cons(Dental, Sibilant, false, false)),
        (Lang::As, 0x2F) if nukta => table(0x2F),
        (Lang::As, 0x1C | 0x1D | 0x2F) | (Lang::Brx, 0x1C | 0x1D) => Some(cons(Dental, Sibilant, true, false)),
        (Lang::As, 0x36..=0x38) => Some(cons(Velar, Fricative, false, false)),
        // Urdu keeps z apart from j. In the scripts of the other languages the two mix.
        (Lang::Ur | Lang::Ks, 0x1C) if nukta => Some(cons(Dental, Sibilant, true, false)),
        _ => None,
    }
}

fn cons(place: Place, manner: Manner, voiced: bool, puff: bool) -> Sound {
    Sound::C { place, manner, voiced, puff, long: false }
}

/// The consonant at `off`, as `lang` says it.
fn consonant(off: u8, nukta: bool, lang: Lang) -> Sound {
    use {Manner::*, Place::*};
    // Letters with a dot below that have code points of their own.
    let (off, nukta) = match off {
        0x58 => (0x15, true),
        0x59 => (0x16, true),
        0x5A => (0x17, true),
        0x5B => (0x1C, true),
        0x5C => (if lang == Lang::Pa { 0x5C } else { 0x21 }, true),
        0x5D => (0x22, true),
        0x5E => (0x2B, true),
        0x5F if matches!(lang, Lang::Bn | Lang::Od | Lang::As) => (0x5F, false),
        // One letter in two codes, whole or with the dot apart. Unicode counts them as equal, and speech-to-text writes both.
        0x2F if nukta && lang == Lang::Bn => (0x5F, false),
        0x33 if nukta => (0x34, false),
        0x5F => (0x2F, false),
        0x70 => (0x30, false),
        0x71 => (0x35, false),
        o => (o, nukta),
    };
    if let Some(sound) = merged(off, nukta, lang) {
        return sound;
    }
    let stop = |i: u8, place| cons(place, Stop, i == 2 || i == 3, i == 1 || i == 3);
    match off {
        // A flapped D: not the same sound as D.
        0x21 | 0x22 if nukta => cons(Retroflex, Tap, true, off == 0x22),
        0x5C => cons(Retroflex, Tap, true, false),
        0x2B if nukta => cons(Labial, Fricative, false, false),
        // Speakers mix z with j, and the two spellings trade places freely.
        0x15..=0x18 => stop(off - 0x15, Velar),
        0x19 => cons(Velar, Nasal, true, false),
        0x1A..=0x1D => stop(off - 0x1A, Palatal),
        0x1E => cons(Palatal, Nasal, true, false),
        0x1F..=0x22 => stop(off - 0x1F, Retroflex),
        0x23 => cons(Retroflex, Nasal, true, false),
        0x24..=0x27 => stop(off - 0x24, Dental),
        0x28 | 0x29 => cons(Dental, Nasal, true, false),
        0x2A..=0x2D => stop(off - 0x2A, Labial),
        0x2E => cons(Labial, Nasal, true, false),
        // Bengali and Odia say this letter as j. The y sound has its own letter.
        0x2F if lang == Lang::Bn || lang == Lang::Od => stop(2, Palatal),
        0x2F | 0x5F => cons(Palatal, Glide, true, false),
        0x30 => cons(Dental, Tap, true, false),
        0x31 if lang == Lang::Ml => cons(Dental, Trill, true, false),
        0x31 => cons(Dental, Tap, true, false),
        0x32 => cons(if nukta { Retroflex } else { Dental }, Lateral, true, false),
        0x33 => cons(Retroflex, Lateral, true, false),
        0x34 => cons(Retroflex, Curl, true, false),
        0x35 => cons(Labial, Glide, true, false),
        // Tamil writes s with two letters and says one sound.
        0x36 | 0x38 if lang == Lang::Ta => stop(0, Palatal),
        0x36 | 0x37 if lang == Lang::Bn => cons(Palatal, Sibilant, false, false),
        0x36 | 0x37 if lang == Lang::Od => cons(Dental, Sibilant, false, false),
        0x38 if lang == Lang::Bn => cons(Palatal, Sibilant, false, false),
        0x38 if lang == Lang::Pa && nukta => cons(Palatal, Sibilant, false, false),
        0x36 => cons(Palatal, Sibilant, false, false),
        // North of the Dravidian languages the curled sh is a spelling only.
        0x37 if !is_dravidian(lang) => cons(Palatal, Sibilant, false, false),
        0x37 => cons(Retroflex, Sibilant, false, false),
        0x38 => cons(Dental, Sibilant, false, false),
        _ => cons(Glottal, Fricative, true, false),
    }
}

/// A vowel letter or sign. The sign offsets sit 0x38 above the letters.
fn vowel(off: u8, lang: Lang) -> (Quality, bool) {
    use Quality::*;
    let iu = |long: bool| long && has_iu_length(lang);
    match off {
        // In Manipuri this vowel and a are two vowels, not a short and a long one.
        0x05 if matches!(lang, Lang::Bn | Lang::Od | Lang::As | Lang::Brx | Lang::Mni) => (Round, false),
        0x05 => (A, false),
        0x06 | 0x3E => (A, true),
        0x07 | 0x3F | 0x72 => (I, false),
        0x08 | 0x40 => (I, iu(true)),
        0x09 | 0x41 | 0x73 => (U, false),
        0x0A | 0x42 => (U, iu(true)),
        0x0E | 0x46 => (E, false),
        0x0D | 0x0F | 0x45 | 0x47 => (E, is_dravidian(lang)),
        0x10 | 0x48 => (Ai, false),
        0x12 | 0x4A => (O, false),
        0x11 | 0x13 | 0x49 | 0x4B => (O, is_dravidian(lang)),
        _ => (Au, false),
    }
}

/// Joins the two-part vowel signs that some text writes as two code points.
fn joined_sign(first: u8, second: u8) -> Option<u8> {
    Some(match (first, second) {
        (0x46, 0x3E) | (0x46, 0x42) => 0x4A,
        (0x47, 0x3E) => 0x4B,
        (0x4A, 0x55) => 0x4B,
        (0x3F, 0x55) => 0x40,
        (0x46, 0x55) => 0x47,
        (0x46, 0x56) | (0x47, 0x56) => 0x48,
        (0x46, 0x57) | (0x47, 0x57) => 0x4C,
        _ => return None,
    })
}

/// The sound of a word. English and Latin text gives an empty list.
pub(crate) fn phones(text: &str, lang: Lang) -> Vec<Phone> {
    phones_of(&group(text, lang), lang)
}

pub(crate) fn phones_of(aksharas: &[Akshara], lang: Lang) -> Vec<Phone> {
    let mut out: Vec<Phone> = vec![];
    // Marks that wait for the sound that follows them.
    let mut nasal_due: Option<(u32, u8)> = None;
    let mut double_due = false;
    for (at, akshara) in aksharas.iter().enumerate() {
        let at = at as u32;
        let ls: Vec<Letter> = akshara.letters.iter().copied().filter(|l| l.class != Class::Silent).collect();
        let mut i = 0;
        while i < ls.len() {
            let l = ls[i];
            match l.class {
                Class::Consonant | Class::Final => {
                    let nukta = ls.get(i + 1).is_some_and(|n| n.off == NUKTA && n.class == Class::Mark);
                    i += nukta as usize;
                    let puffed = ls.get(i + 1).is_some_and(|n| n.off == PUFF && n.class == Class::Mark);
                    i += puffed as usize;
                    let mut sound = match (l.class, l.off) {
                        (Class::Final, off) if lang == Lang::Mni => consonant(off, false, lang),
                        (Class::Final, 0x4E) if matches!(lang, Lang::Bn | Lang::As) => consonant(0x24, false, lang),
                        (Class::Final, 0x4E) => consonant(0x30, false, lang),
                        (Class::Final, 0x54) => consonant(0x2E, false, lang),
                        (Class::Final, 0x55) => consonant(0x2F, false, lang),
                        (Class::Final, 0x56) => consonant(0x34, false, lang),
                        (Class::Final, 0x7A) => consonant(0x23, false, lang),
                        (Class::Final, 0x7B) => consonant(0x28, false, lang),
                        (Class::Final, 0x7C) => consonant(0x30, false, lang),
                        (Class::Final, 0x7D) => consonant(0x32, false, lang),
                        (Class::Final, 0x7E) => consonant(0x33, false, lang),
                        (Class::Final, _) => consonant(0x15, false, lang),
                        (_, off) => consonant(off, nukta, lang),
                    };
                    if let (true, Sound::C { puff, .. }) = (puffed, &mut sound) {
                        *puff = true;
                    }
                    settle_nasal(&mut out, nasal_due.take(), Some(sound), lang);
                    push_consonant(&mut out, sound, at, std::mem::take(&mut double_due));
                    // A consonant with no sign and no virama carries the inherent vowel.
                    let bare = l.class == Class::Consonant
                        && lang != Lang::Sat
                        && !ls.get(i + 1).is_some_and(|n| matches!(n.class, Class::Sign | Class::Virama));
                    if bare {
                        let (q, long) = vowel(0x05, lang);
                        out.push(Phone { sound: Sound::V { q, long, nasal: false, inherent: true }, at });
                    }
                }
                // Manipuri hangs a vowel sign on the letter ꯑ to begin a word with that vowel.
                Class::Vowel if lang == Lang::Mni && l.off == 0x05 && ls.get(i + 1).is_some_and(|n| n.class == Class::Sign) => {}
                Class::Vowel | Class::Sign => {
                    settle_nasal(&mut out, nasal_due.take(), None, lang);
                    let mut off = l.off;
                    while let Some(j) = ls.get(i + 1).filter(|n| n.class == Class::Sign).and_then(|n| joined_sign(off, n.off)) {
                        off = j;
                        i += 1;
                    }
                    if off == SMALL_ALEF {
                        // Long in speech, and mostly not written. `inherent` lets the spelling go free.
                        out.push(Phone { sound: Sound::V { q: Quality::A, long: true, nasal: false, inherent: true }, at });
                    } else if matches!(off, 0x0B | 0x43 | 0x44 | 0x60) {
                        push_consonant(&mut out, consonant(0x30, false, lang), at, false);
                        let q = if matches!(lang, Lang::Hi | Lang::Pa | Lang::Bn | Lang::Ne | Lang::Mai | Lang::Doi | Lang::Brx | Lang::Sa | Lang::As | Lang::Sd) { Quality::I } else { Quality::U };
                        out.push(Phone { sound: Sound::V { q, long: false, nasal: false, inherent: false }, at });
                    } else if lang == Lang::Mni && matches!(off, 0x48 | 0x4C) {
                        // "ei" and "ou" are the inherent vowel and i or u, and can be written as those two.
                        for q in [Quality::Round, if off == 0x48 { Quality::I } else { Quality::U }] {
                            out.push(Phone { sound: Sound::V { q, long: false, nasal: false, inherent: false }, at });
                        }
                    } else {
                        let (q, long) = vowel(off, lang);
                        out.push(Phone { sound: Sound::V { q, long, nasal: false, inherent: false }, at });
                    }
                }
                Class::Mark => match l.off {
                    ANUSVARA | CANDRABINDU | TIPPI | 0x00 => nasal_due = Some((at, l.off)),
                    ADDAK => double_due = true,
                    // Sanskrit says the two dots at the end of a word as an h.
                    0x03 if lang == Lang::Sa => {
                        settle_nasal(&mut out, nasal_due.take(), None, lang);
                        out.push(Phone { sound: consonant(0x39, false, lang), at });
                    }
                    _ => {}
                },
                _ => {}
            }
            i += 1;
        }
    }
    settle_nasal(&mut out, nasal_due, None, lang);
    if lang == Lang::Sat {
        glides_to_vowels(&mut out);
    }
    out
}

/// Santali writes the end of "au" and "ai" with w and y, or with u and i.
fn glides_to_vowels(ps: &mut [Phone]) {
    let vowel_at = |ps: &[Phone], i: usize| matches!(ps.get(i).map(|p| p.sound), Some(Sound::V { .. }));
    for i in 1..ps.len() {
        let Sound::C { manner: Manner::Glide, place, .. } = ps[i].sound else { continue };
        if vowel_at(ps, i - 1) && !vowel_at(ps, i + 1) {
            let q = if place == Place::Labial { Quality::U } else { Quality::I };
            ps[i].sound = Sound::V { q, long: false, nasal: false, inherent: false };
        }
    }
}

/// Adds a consonant. The same consonant twice becomes one long consonant.
fn push_consonant(out: &mut Vec<Phone>, sound: Sound, at: u32, doubled: bool) {
    let Sound::C { place, manner, voiced, puff, .. } = sound else { return };
    if let Some(Phone { sound: Sound::C { place: p, manner: m, voiced: v, long, .. }, at: a }) = out.last_mut() {
        if (*p, *m, *v) == (place, manner, voiced) {
            *long = true;
            *a = at;
            if let Some(Phone { sound: Sound::C { puff: q, .. }, .. }) = out.last_mut() {
                *q |= puff;
            }
            return;
        }
        // n before a palatal stop is said in the palatal place, however it is written.
        if *m == Manner::Nasal && *p == Place::Dental && manner == Manner::Stop && place == Place::Palatal {
            *p = Place::Palatal;
        }
    }
    out.push(Phone { sound: Sound::C { place, manner, voiced, puff, long: doubled }, at });
}

/// Turns an anusvara into the nasal it stands for: the place of the stop that
/// follows, or a nasal vowel in the north, or m in the south.
fn settle_nasal(out: &mut Vec<Phone>, due: Option<(u32, u8)>, next: Option<Sound>, lang: Lang) {
    let Some((at, mark)) = due else { return };
    // The dot of Bodo and of Manipuri is "ng" everywhere, before a b too: "phongbai".
    if matches!(lang, Lang::Brx | Lang::Mni) && mark == ANUSVARA {
        out.push(Phone { sound: cons(Place::Velar, Manner::Nasal, true, false), at });
        return;
    }
    if let Some(Sound::C { place, manner: Manner::Stop, .. }) = next {
        out.push(Phone { sound: cons(place, Manner::Nasal, true, false), at });
        return;
    }
    // Before m or n, tippi and anusvara only double the nasal.
    if let Some(Sound::C { place, manner: Manner::Nasal, .. }) = next {
        out.push(Phone { sound: cons(place, Manner::Nasal, true, false), at });
        return;
    }
    // Nepali and Maithili write संसार and सन्सार, संविधान and सम्विधान. The sign stands for
    // no place of its own here: compare.rs takes it for any nasal.
    if matches!(lang, Lang::Ne | Lang::Mai) && matches!(next, Some(Sound::C { .. })) {
        out.push(Phone { sound: cons(Place::Velar, Manner::Nasal, true, false), at });
        return;
    }
    let nasal_place = match lang {
        _ if is_dravidian(lang) => Some(Place::Labial),
        Lang::Sa if mark == ANUSVARA => Some(Place::Labial),
        Lang::Bn | Lang::Od | Lang::As if mark == ANUSVARA => Some(Place::Velar),
        _ => None,
    };
    match nasal_place {
        Some(place) => out.push(Phone { sound: cons(place, Manner::Nasal, true, false), at }),
        None => {
            if let Some(Phone { sound: Sound::V { nasal, .. }, .. }) = out.last_mut() {
                *nasal = true;
            }
        }
    }
}

pub(crate) fn starts_with_stop(word: &str, lang: Lang) -> bool {
    matches!(phones(word, lang).first().map(|p| p.sound), Some(Sound::C { manner: Manner::Stop, .. }))
}

pub(crate) fn starts_with_vowel(word: &str, lang: Lang) -> bool {
    matches!(phones(word, lang).first().map(|p| p.sound), Some(Sound::V { .. }))
}

/// "anna" and "nuura": the last consonant of the one is the first sound of the other, long or short.
pub(crate) fn ends_as_next_starts(word: &str, next: &str, lang: Lang) -> bool {
    let place = |p: &Phone| match p.sound {
        Sound::C { place, manner, voiced, .. } => Some((place, manner, voiced)),
        Sound::V { .. } => None,
    };
    let last = phones(word, lang).iter().rev().find_map(place);
    last.is_some() && last == phones(next, lang).first().and_then(place)
}

/// A small y or v slides in before a word that starts with a vowel: "aDugege avu" is said "aDugegeyavu". That is how the
/// languages of the south are spoken, so it is never held against the speaker.
pub(crate) fn slides_in(meant: &str, heard: &str, lang: Lang) -> bool {
    is_dravidian(lang)
        && starts_with_vowel(meant, lang)
        && matches!(phones(heard, lang).first().map(|p| p.sound), Some(Sound::C { manner: Manner::Glide, .. }))
}

/// How long each akshara of a word lasts, as shares that add up to 1.
///
/// Rough lengths of sounds in slow, clear speech: a long vowel lasts about twice
/// as long as a short one, and so does a doubled consonant.
pub(crate) fn shares(word: &str, lang: Lang) -> Vec<f32> {
    let mut lengths = vec![0f32; group(word, lang).len()];
    for p in phones(word, lang) {
        let length = match p.sound {
            Sound::V { q: Quality::Ai | Quality::Au, .. } => 1.8,
            Sound::V { long: true, .. } => 1.9,
            Sound::V { inherent: true, .. } => 0.9,
            Sound::V { .. } => 1.0,
            Sound::C { long: true, .. } => 1.5,
            Sound::C { manner: Manner::Tap | Manner::Glide, .. } => 0.5,
            Sound::C { .. } => 0.8,
        };
        if let Some(l) = lengths.get_mut(p.at as usize) {
            *l += length;
        }
    }
    // Digits and Latin letters have no known sounds: they count as one syllable.
    lengths.iter_mut().filter(|l| **l == 0.0).for_each(|l| *l = 1.5);
    let all: f32 = lengths.iter().sum();
    lengths.iter().map(|l| l / all.max(f32::MIN_POSITIVE)).collect()
}
