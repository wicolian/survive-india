//! Near words: what an outsider can say in place of the meant word.

use crate::compare::compare;
use crate::script::*;
use crate::{Lang, Rival, SlipKind};

/// More key terms than this are refused by speech-to-text.
const MOST: usize = 40;

/// Every word that is one slip away from `word`, the most likely slips first.
///
/// These are forms, not dictionary words: most of them mean nothing.
pub fn rivals(word: &str, lang: Lang) -> Vec<Rival> {
    if block_of(lang).is_none() || word.chars().count() > 60 {
        return vec![];
    }
    let ls: Vec<Letter> = word.chars().map(read).collect();
    if ls.iter().any(|l| matches!(l.class, Class::Foreign | Class::Digit)) {
        return vec![];
    }
    let mut out: Vec<Rival> = vec![];
    let mut offer = |text: String| {
        let c = compare(word, &text, lang);
        if c.same() || out.iter().any(|r| r.text == text) {
            return;
        }
        if let Some((kind, at)) = c.slip() {
            out.push(Rival { text, kind, at });
        }
    };
    let with = |from: usize, to: usize, put: &[Option<char>]| -> Option<String> {
        let mut s: String = ls[..from].iter().map(|l| l.ch).collect();
        for c in put {
            s.push((*c)?);
        }
        s.extend(ls[to..].iter().map(|l| l.ch));
        Some(s)
    };
    let ch = |off: u8| letter(lang, off);
    for i in 0..ls.len() {
        let l = ls[i];
        let next = ls.get(i + 1);
        let class_at = |j: usize| ls.get(j).map(|l| l.class);
        match l.class {
            Class::Consonant => {
                let doubled = class_at(i + 1) == Some(Class::Virama)
                    && ls.get(i + 2).is_some_and(|n| n.class == Class::Consonant && n.off == l.off);
                let second = i >= 2 && ls[i - 1].class == Class::Virama && ls[i - 2].off == l.off;
                if second {
                    continue;
                }
                for &off in neighbours(l.off, lang) {
                    let text = if doubled { with(i, i + 3, &[ch(off), ch(VIRAMA), ch(off)]) } else { with(i, i + 1, &[ch(off)]) };
                    text.into_iter().for_each(&mut offer);
                }
                if doubled {
                    with(i, i + 2, &[]).into_iter().for_each(&mut offer);
                } else if i > 0
                    && !matches!(ls[i - 1].class, Class::Virama | Class::Mark)
                    && next.is_none_or(|n| n.class != Class::Virama)
                    && !matches!(l.off, 0x16 | 0x18 | 0x1B | 0x1D | 0x20 | 0x22 | 0x25 | 0x27 | 0x2B | 0x2D | 0x30 | 0x31 | 0x34 | 0x39)
                {
                    let text = if lang == Lang::Pa {
                        with(i, i, &[ch(ADDAK)])
                    } else {
                        with(i, i, &[ch(l.off), ch(VIRAMA)])
                    };
                    text.into_iter().for_each(&mut offer);
                }
                // The inherent vowel said long.
                let bare = next.is_none_or(|n| !matches!(n.class, Class::Sign | Class::Virama) && n.off != NUKTA);
                let last = i + 1 == ls.len();
                if bare && !(last && !crate::sound::is_dravidian(lang) && lang != Lang::Od) {
                    with(i + 1, i + 1, &[ch(0x3E)]).into_iter().for_each(&mut offer);
                }
            }
            Class::Sign if l.off == 0x3E => {
                with(i, i + 1, &[]).into_iter().for_each(&mut offer);
            }
            Class::Sign | Class::Vowel => {
                if let Some(off) = other_length(l.off) {
                    with(i, i + 1, &[ch(off)]).into_iter().for_each(&mut offer);
                }
            }
            Class::Mark if l.off == ADDAK || l.off == ANUSVARA || l.off == TIPPI => {
                with(i, i + 1, &[]).into_iter().for_each(&mut offer);
            }
            _ => {}
        }
    }
    // The slips that outsiders make most come first.
    out.sort_by_key(|r| match r.kind {
        SlipKind::Retroflex => 0,
        SlipKind::Double => 1,
        SlipKind::Length => 2,
        SlipKind::Aspiration => 3,
        SlipKind::Sibilant => 4,
        SlipKind::Voicing => 5,
        SlipKind::Nasal => 6,
        _ => 7,
    });
    out.truncate(MOST);
    out
}

/// Consonants that differ from this one by one feature.
fn neighbours(off: u8, lang: Lang) -> &'static [u8] {
    let tamil = lang == Lang::Ta;
    match off {
        0x15 => &[0x16, 0x17],
        0x16 => &[0x15],
        0x17 => &[0x18, 0x15],
        0x18 => &[0x17],
        0x1A => &[0x1B, 0x1C],
        0x1B => &[0x1A],
        0x1C => &[0x1D, 0x1A],
        0x1D => &[0x1C],
        0x1F if tamil => &[0x24],
        0x1F => &[0x24, 0x20, 0x21],
        0x20 => &[0x25, 0x1F],
        0x21 => &[0x26, 0x22, 0x1F],
        0x22 => &[0x27, 0x21],
        0x23 if tamil => &[0x29],
        0x23 => &[0x28],
        0x24 if tamil => &[0x1F],
        0x24 => &[0x1F, 0x25, 0x26],
        0x25 => &[0x20, 0x24],
        0x26 => &[0x21, 0x27, 0x24],
        0x27 => &[0x22, 0x26],
        0x28 | 0x29 => &[0x23, 0x2E],
        0x2A => &[0x2B, 0x2C],
        0x2B => &[0x2A],
        0x2C => &[0x2D, 0x2A],
        0x2D => &[0x2C],
        0x2E => &[0x28],
        0x31 if lang == Lang::Ml => &[0x30],
        0x30 if lang == Lang::Ml => &[0x31],
        0x32 => &[0x33],
        0x33 => &[0x32, 0x34],
        0x34 => &[0x33, 0x32],
        0x36 => &[0x38],
        0x37 => &[0x38, 0x36],
        0x38 => &[0x36],
        _ => &[],
    }
}

/// The long partner of a short vowel, and the short one of a long vowel.
fn other_length(off: u8) -> Option<u8> {
    Some(match off {
        0x05 => 0x06,
        0x06 => 0x05,
        0x07 | 0x09 | 0x3F | 0x41 => off + 1,
        0x08 | 0x0A | 0x40 | 0x42 => off - 1,
        0x0E | 0x12 | 0x46 | 0x4A => off + 1,
        0x0F | 0x13 | 0x47 | 0x4B => off - 1,
        _ => return None,
    })
}
