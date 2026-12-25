//! Letters. The Indian scripts sit in Unicode blocks with one shared layout, so
//! one table of offsets serves all of them. This file turns text into
//! [`Letter`]s and groups the letters into aksharas (written syllables).

use crate::Lang;

pub(crate) const VIRAMA: u8 = 0x4D;
pub(crate) const ANUSVARA: u8 = 0x02;
pub(crate) const CANDRABINDU: u8 = 0x01;
pub(crate) const NUKTA: u8 = 0x3C;
pub(crate) const TIPPI: u8 = 0x70;
pub(crate) const ADDAK: u8 = 0x71;

/// First code point of each script block that the crate reads.
const BLOCKS: [u32; 9] = [0x0900, 0x0980, 0x0A00, 0x0A80, 0x0B00, 0x0B80, 0x0C00, 0x0C80, 0x0D00];
const BENGALI: u32 = 0x0980;
const GURMUKHI: u32 = 0x0A00;
const ODIA: u32 = 0x0B00;
const MALAYALAM: u32 = 0x0D00;

/// The block that a language is written in. English has none.
pub(crate) fn block_of(lang: Lang) -> Option<u32> {
    Some(match lang {
        Lang::Hi | Lang::Mr | Lang::Ne | Lang::Kok | Lang::Mai | Lang::Doi | Lang::Brx | Lang::Sa | Lang::Sd => 0x0900,
        Lang::Bn | Lang::As => BENGALI,
        Lang::Pa => GURMUKHI,
        Lang::Gu => 0x0A80,
        Lang::Od => ODIA,
        Lang::Ta => 0x0B80,
        Lang::Te => 0x0C00,
        Lang::Kn => 0x0C80,
        Lang::Ml => MALAYALAM,
        Lang::En => return None,
    })
}

/// The letter at `off` in the block of `lang`, if the block has one there.
pub(crate) fn letter(lang: Lang, off: u8) -> Option<char> {
    let block = block_of(lang)?;
    // Letters that the shared layout has and one script does not.
    let gap = match block {
        0x0B80 => matches!(off, 0x16..=0x18 | 0x1B | 0x1D | 0x20..=0x22 | 0x25..=0x27 | 0x2B..=0x2D),
        BENGALI => matches!(off, 0x29 | 0x31 | 0x33..=0x35 | 0x0E | 0x12 | 0x46 | 0x4A),
        GURMUKHI => matches!(off, 0x29 | 0x31 | 0x33 | 0x34 | 0x36 | 0x37 | 0x0B | 0x43 | 0x0E | 0x12 | 0x46 | 0x4A),
        0x0A80 => matches!(off, 0x29 | 0x31 | 0x34 | 0x0E | 0x12 | 0x46 | 0x4A),
        ODIA => matches!(off, 0x29 | 0x31 | 0x34 | 0x0E | 0x12 | 0x46 | 0x4A),
        0x0900 => matches!(off, 0x0E | 0x12 | 0x46 | 0x4A | 0x29 | 0x31 | 0x34),
        0x0C00 | 0x0C80 => matches!(off, 0x29 | 0x34),
        _ => false,
    };
    if gap { None } else { char::from_u32(block + off as u32) }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Class {
    Consonant,
    /// A consonant that never carries a vowel: Malayalam chillu, Bengali khanda ta.
    Final,
    Vowel,
    Sign,
    Virama,
    /// Anusvara, candrabindu, visarga, addak, nukta.
    Mark,
    Digit,
    /// Letters and digits outside the Indian blocks, such as "bus" or "150".
    Foreign,
    /// Zero width non-joiner: ends a cluster.
    Break,
    /// Zero width joiner, and signs that carry no sound.
    Silent,
    Space,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Letter {
    pub ch: char,
    pub off: u8,
    pub class: Class,
}

pub(crate) fn read(ch: char, lang: Lang) -> Letter {
    let cp = ch as u32;
    let make = |off, class| Letter { ch, off, class };
    if let Some(block) = BLOCKS.iter().copied().find(|b| (*b..*b + 0x80).contains(&cp)) {
        let off = (cp - block) as u8;
        let class = match off {
            0x00 if block != 0x0900 => Class::Mark,
            0x00..=0x03 => Class::Mark,
            0x05..=0x14 => Class::Vowel,
            0x15..=0x39 => Class::Consonant,
            NUKTA => Class::Mark,
            0x3E..=0x4C => Class::Sign,
            VIRAMA => Class::Virama,
            0x4E if block == BENGALI || block == MALAYALAM => Class::Final,
            0x54..=0x56 if block == MALAYALAM => Class::Final,
            0x55..=0x57 => Class::Sign,
            0x58..=0x5F => Class::Consonant,
            0x60 | 0x61 => Class::Vowel,
            0x62 | 0x63 => Class::Sign,
            0x64 | 0x65 => Class::Space,
            0x66..=0x6F => Class::Digit,
            0x70 | 0x71 if block == GURMUKHI => Class::Mark,
            0x70 | 0x71 if block == BENGALI => Class::Consonant,
            0x71 if block == ODIA => Class::Consonant,
            0x72 if block == 0x0900 => Class::Vowel,
            // Four letters that only Sindhi has.
            0x7B | 0x7C | 0x7E | 0x7F if block == 0x0900 && lang == Lang::Sd => Class::Consonant,
            0x72 | 0x73 if block == GURMUKHI => Class::Vowel,
            0x7A..=0x7F if block == MALAYALAM => Class::Final,
            _ => Class::Silent,
        };
        return make(off, class);
    }
    match ch {
        '\u{200C}' => make(0, Class::Break),
        '\u{200D}' | '\u{FEFF}' | '\u{2060}' => make(0, Class::Silent),
        // Dogri, Bodo, Maithili and Assamese write an apostrophe in a word, and this is its other code.
        '\u{02BC}' if matches!(lang, Lang::Ne | Lang::Kok | Lang::Mai | Lang::Doi | Lang::Brx | Lang::Sa | Lang::As | Lang::Sd) => make(0, Class::Space),
        '₹' => make(0, Class::Foreign),
        c if c.is_alphanumeric() => make(0, Class::Foreign),
        _ => make(0, Class::Space),
    }
}

/// One written syllable: the letters, and the text they came from.
#[derive(Clone, Debug)]
pub(crate) struct Akshara {
    pub text: String,
    pub letters: Vec<Letter>,
}

/// Groups text into aksharas. A cluster such as `ಳ್ಳಿ` is one akshara. A final
/// consonant such as `ಕ್` is one of its own. A run of Latin letters or digits is
/// one unit. Spaces and punctuation are dropped.
pub(crate) fn group(text: &str, lang: Lang) -> Vec<Akshara> {
    let mut out: Vec<Akshara> = vec![];
    // `open`: the last akshara can still take a sign. `joined`: it ends in a virama.
    let (mut open, mut joined) = (false, false);
    let mut foreign = false;
    for ch in text.chars() {
        let l = read(ch, lang);
        let attach = match l.class {
            Class::Consonant => joined,
            Class::Sign | Class::Virama | Class::Mark => open,
            Class::Silent => open && !out.is_empty(),
            Class::Foreign | Class::Digit => foreign,
            Class::Break => {
                if let (true, Some(a)) = (open, out.last_mut()) {
                    a.text.push(ch);
                }
                joined = false;
                continue;
            }
            Class::Vowel | Class::Final => false,
            Class::Space => {
                // A comma or a point does not split a number such as "1,500".
                (open, joined) = (false, false);
                foreign &= matches!(ch, ',' | '.' | '\'' | '’');
                continue;
            }
        };
        if l.class == Class::Silent && !attach {
            continue;
        }
        match out.last_mut() {
            Some(a) if attach => {
                a.text.push(ch);
                a.letters.push(l);
            }
            _ => out.push(Akshara { text: ch.to_string(), letters: vec![l] }),
        }
        foreign = matches!(l.class, Class::Foreign | Class::Digit);
        open = !foreign && l.class != Class::Final;
        if l.class != Class::Silent && l.class != Class::Mark {
            joined = l.class == Class::Virama;
        }
    }
    out
}

/// Letters of a word that the ear reads. No real word is this long, and without a
/// limit one bad line could keep the caller busy for seconds.
const LONGEST_WORD: usize = 64;

/// Splits a line into words. Drops punctuation at the ends, and words that hold
/// no letter and no digit.
pub(crate) fn words(line: &str, lang: Lang) -> Vec<String> {
    line.split(|c: char| c.is_whitespace() || matches!(c, '।' | '॥' | '-' | '/' | '…' | '\u{2013}' | '\u{2014}'))
        .map(|w| w.trim_matches(|c| read(c, lang).class == Class::Space || matches!(c, '\u{200C}' | '\u{200D}' | '\u{FEFF}')))
        .map(|w| w.chars().take(LONGEST_WORD).collect::<String>())
        .filter(|w| !group(w, lang).is_empty())
        .collect()
}
