//! Urdu and Kashmiri. The Arabic script writes no short vowel, and three of its
//! letters are a vowel or a consonant by their place in the word. This file reads
//! a word from left to right in the order it is said, and gives each letter its
//! place in the shared layout, so that the rest of the crate needs no second road.
//!
//! What the letters do not show, the ear cannot judge: "is" and "us" are one word
//! here, and so are "sher" (lion) and "shiir" (milk), both شیر.

use crate::script::{Class, Letter, CANDRABINDU, PUFF, SMALL_ALEF, VIRAMA};
use crate::Lang;

pub(crate) fn reads(lang: Lang) -> bool {
    matches!(lang, Lang::Ur | Lang::Ks)
}

/// What a letter is before anybody looks at its neighbours.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Consonant(u8),
    /// ا: a long a inside a word, the seat of a short vowel at the start.
    Alif,
    /// آ
    LongAlif,
    /// ع: nobody says it. It makes the vowel beside it long.
    Ain,
    /// و and ی: w and y, or the vowels o, u and i, e.
    Waw,
    Yeh,
    /// ے, and the letters of Kashmiri that are vowels only.
    Vowel(u8),
    /// ئ: a step between two vowels.
    Hamza,
    /// ہ: an h, or a vowel at the end of a word.
    Heh,
    Puff,
    Nasal,
    Silent,
    /// The small alef over a consonant: رحمٰن is said like رحمان, and mostly written رحمن.
    SmallAlef,
    /// A vowel mark of Kashmiri, only when somebody asks for the marks.
    Short(u8),
    /// The mark that joins a consonant to the one before it: د, ر and this mark are "dr".
    Joined,
    Digit(u8),
}

fn kind(ch: char, lang: Lang) -> Option<Kind> {
    use Kind::*;
    let ks = lang == Lang::Ks;
    Some(match ch {
        'ک' | 'ك' => Consonant(0x15),
        'ق' => Consonant(0x58),
        'خ' => Consonant(0x59),
        'گ' => Consonant(0x17),
        'غ' => Consonant(0x5A),
        'چ' => Consonant(0x1A),
        // Kashmiri says ts. The shared table has no such sound, and ch is the nearest one.
        'ژ' if ks => Consonant(0x1A),
        'ج' => Consonant(0x1C),
        // Four letters for z, three for s, two for t, two for h: one sound each.
        'ز' | 'ذ' | 'ض' | 'ظ' | 'ژ' => Consonant(0x5B),
        'س' | 'ص' | 'ث' => Consonant(0x38),
        'ت' | 'ط' => Consonant(0x24),
        'ح' => Consonant(0x39),
        'ٹ' => Consonant(0x1F),
        'ڈ' => Consonant(0x21),
        'ڑ' => Consonant(0x5C),
        'د' => Consonant(0x26),
        'ن' => Consonant(0x28),
        'پ' => Consonant(0x2A),
        'ف' => Consonant(0x5E),
        'ب' => Consonant(0x2C),
        'م' => Consonant(0x2E),
        'ر' => Consonant(0x30),
        'ل' => Consonant(0x32),
        'ش' => Consonant(0x36),
        'ا' | 'أ' | 'إ' | 'ٱ' => Alif,
        'آ' => LongAlif,
        'ع' => Ain,
        'و' => Waw,
        'ی' | 'ي' | 'ى' => Yeh,
        'ے' | 'ۓ' => Vowel(0x47),
        'ؤ' => Vowel(0x4B),
        'ئ' => Hamza,
        'ہ' | 'ه' | 'ۂ' | 'ۀ' | 'ۃ' | 'ة' => Heh,
        'ھ' => Puff,
        'ں' => Nasal,
        'ٲ' | 'ٳ' if ks => Vowel(0x3E),
        'ۄ' | 'ۅ' | 'ۆ' if ks => Vowel(0x4B),
        'ۇ' if ks => Vowel(0x41),
        'ٮ' | 'ێ' if ks => Vowel(0x47),
        // The last two make the consonant before them soft in Kashmiri.
        'ء' | 'ـ' | 'ؠ' | 'ۍ' => Silent,
        '\u{0670}' if !ks => SmallAlef,
        // The marks for short vowels, for a double letter and for no vowel. Most text leaves them out.
        '\u{0610}'..='\u{061A}' | '\u{064B}'..='\u{065F}' | '\u{0670}' | '\u{06D6}'..='\u{06ED}' => Silent,
        '۰'..='۹' => Digit(ch as u8 - 0xF0),
        '٠'..='٩' => Digit(ch as u8 - 0x60),
        _ => return None,
    })
}

/// The vowel marks of Kashmiri. The ear does not judge them, because speech to text
/// often leaves them out. The Roman text shows them.
fn mark(ch: char) -> Option<Kind> {
    Some(match ch {
        '\u{064E}' | '\u{0654}' => Kind::Short(0x05),
        '\u{0650}' | '\u{0655}' => Kind::Short(0x3F),
        '\u{064F}' => Kind::Short(0x41),
        '\u{0656}' => Kind::Short(0x40),
        '\u{0657}' => Kind::Short(0x42),
        '\u{065A}' => Kind::Short(0x47),
        '\u{065B}' => Kind::Joined,
        _ => return None,
    })
}

/// One letter alone, for a caller that only asks if it is a letter of the language.
pub(crate) fn read(ch: char, lang: Lang) -> Option<Letter> {
    let make = |off, class| Some(Letter { ch, off, class });
    match kind(ch, lang)? {
        Kind::Consonant(off) => make(off, Class::Consonant),
        Kind::Alif | Kind::Ain => make(0x05, Class::Vowel),
        Kind::LongAlif => make(0x06, Class::Vowel),
        Kind::Waw => make(0x35, Class::Consonant),
        Kind::Yeh | Kind::Hamza => make(0x2F, Class::Consonant),
        Kind::Vowel(off) => make(off - 0x38, Class::Vowel),
        Kind::Heh => make(0x39, Class::Consonant),
        Kind::Puff => make(PUFF, Class::Mark),
        Kind::Nasal => make(CANDRABINDU, Class::Mark),
        Kind::Silent | Kind::SmallAlef | Kind::Short(_) | Kind::Joined => make(0, Class::Silent),
        Kind::Digit(d) => make(0x66 + d, Class::Digit),
    }
}

/// The letter of Urdu for a place in the shared layout, for near words.
pub(crate) fn letter(lang: Lang, off: u8) -> Option<char> {
    "کگچجٹڈتدنپبمرلسشاآ".chars().find(|c| read(*c, lang).is_some_and(|l| l.off == off))
}

/// All letters of a text, each with the sound it has in its place. With `marks`,
/// the vowel marks of Kashmiri have a sound too.
pub(crate) fn letters(text: &str, lang: Lang, marks: bool, plain: impl Fn(char) -> Letter) -> Vec<Letter> {
    use Kind::*;
    let chars: Vec<char> = text.chars().collect();
    // آ, ئ and ؤ can come as a letter and a mark.
    let marked = |i: usize| mark(*chars.get(i)?).filter(|_| marks && lang == Lang::Ks);
    let kind_at = |i: usize| marked(i).or_else(|| match (kind(*chars.get(i)?, lang)?, chars.get(i + 1)) {
        (Alif, Some('\u{0653}')) => Some(LongAlif),
        (Yeh, Some('\u{0654}')) if lang == Lang::Ur => Some(Hamza),
        (Waw, Some('\u{0654}')) if lang == Lang::Ur => Some(Vowel(0x4B)),
        // ن٘ is another way to write ں.
        (Consonant(0x28), Some('\u{0658}')) => Some(Nasal),
        // Over و and ی it only says which vowel the letter is: موسیٰ. A double sign can stand between: اللّٰہ.
        (SmallAlef, _) => {
            let under = |back: usize| i.checked_sub(back).map(|j| chars[j]);
            let letter = if under(1) == Some('\u{0651}') { under(2) } else { under(1) };
            let sits = letter.and_then(|c| kind(c, lang)).is_some_and(|k| matches!(k, Consonant(_) | Heh));
            Some(if sits { SmallAlef } else { Silent })
        }
        (k, _) => Some(k),
    });
    let kinds: Vec<Option<Kind>> = (0..chars.len()).map(kind_at).collect();
    // For each place, the next letter of the same word that has a sound, and the place it is in.
    // One walk from the right: a text can hold thousands of silent marks in a row.
    let mut nexts = vec![(chars.len(), None); chars.len()];
    for i in (1..chars.len()).rev() {
        nexts[i - 1] = if kinds[i] == Some(Silent) { nexts[i] } else { (i, kinds[i]) };
    }
    let next = |i: usize| nexts.get(i).copied().unwrap_or((chars.len(), None));
    let is_vowel_letter = |k: Option<Kind>| matches!(k, Some(Alif | LongAlif | Waw | Yeh | Vowel(_) | Short(_)));
    /// The sound just before a letter.
    #[derive(Clone, Copy, PartialEq)]
    enum Before { Start, Consonant, Vowel }
    let mut before = Before::Start;
    let mut consonants = 0;
    // The place of a letter that the one before it has already spoken for.
    let mut spoken = None;
    // The last sound was a small alef.
    let mut small = false;
    // The last consonant: its letter in the layout, and where it is in `out`.
    let mut last: Option<(u8, usize)> = None;
    let mut out: Vec<Letter> = vec![];
    for (i, &ch) in chars.iter().enumerate() {
        let Some(k) = kinds[i] else {
            let l = plain(ch);
            if l.class != Class::Silent {
                (before, consonants, last, small) = (Before::Start, 0, None, false);
            }
            out.push(l);
            continue;
        };
        let (j, after) = next(i);
        let on = last.map(|(off, _)| off).filter(|_| before == Before::Consonant);
        // After n, m, l and r the puff is an h: منھ and منہ, تمھارا and تمہارا.
        let k = if k == Puff && matches!(on, Some(0x28 | 0x2E | 0x30 | 0x32)) { Heh } else { k };
        // Signs sit 0x38 above the vowel letters.
        let vowel = |sign: u8| if before == Before::Consonant { (sign, Class::Sign) } else { (sign - 0x38, Class::Vowel) };
        // In و and ی the place decides: at the start, before a vowel, and after a vowel they are w and y.
        let glide = |off: u8, sign: u8| {
            if before != Before::Consonant || is_vowel_letter(after) { (off, Class::Consonant) } else { vowel(sign) }
        };
        let (off, class) = match k {
            _ if spoken == Some(i) => (0, Class::Silent),
            Consonant(off) => (off, Class::Consonant),
            Alif | Ain if before == Before::Start => {
                // ایک, اور and عید: the first letter is only the seat of the second. عام is said like آم.
                let two = match after {
                    Some(Yeh) if !is_vowel_letter(next(j).1) => Some(0x08),
                    Some(Waw) if !is_vowel_letter(next(j).1) => Some(0x13),
                    Some(Vowel(sign)) => Some(sign - 0x38),
                    Some(Alif) if k == Ain => Some(0x06),
                    _ => None,
                };
                spoken = two.map(|_| j);
                (two.unwrap_or(0x05), Class::Vowel)
            }
            Alif | LongAlif => vowel(0x3E),
            // بعد is "baad", and معاف is "maaf".
            Ain if before == Before::Consonant && !is_vowel_letter(after) => vowel(0x3E),
            Ain => (0, Class::Silent),
            // The mark says which vowel the letter is: وٗ is "uu".
            Waw if after == Some(Short(0x42)) => (0, Class::Silent),
            Yeh if after == Some(Short(0x40)) => (0, Class::Silent),
            Waw => glide(0x35, 0x4B),
            // کیئے and کیے are one word.
            Yeh if before == Before::Consonant && after == Some(Hamza) => (0, Class::Silent),
            // شکریہ and شکریا are one word. After و the ending is another one: رویہ is no رویا.
            Yeh if before == Before::Consonant && on != Some(0x35) && after == Some(Heh) && next(j).1.is_none() => (0x2F, Class::Consonant),
            Yeh => glide(0x2F, 0x40),
            Vowel(sign) => vowel(sign),
            Hamza => (0x2F, Class::Consonant),
            // The small alef is the long a that the last letter stands for in اللہ, most often written without it.
            Heh if after.is_none() && small => (0, Class::Silent),
            // At the end of a word the letter only carries the mark: یہِ is "yi".
            Heh if matches!(after, Some(Short(_))) && next(j).1.is_none() && before == Before::Consonant => (0, Class::Silent),
            // The short a has no sign in the shared layout.
            Short(0x05) => (0x05, if before == Before::Consonant { Class::Sign } else { Class::Vowel }),
            Short(sign) => vowel(sign),
            Joined => {
                // Once for each consonant, however often the mark stands there.
                if let Some((off, at)) = last.filter(|(_, at)| *at > 0 && out[*at - 1].class != Class::Virama) {
                    out.insert(at, Letter { ch, off: VIRAMA, class: Class::Virama });
                    last = Some((off, at + 1));
                }
                (0, Class::Silent)
            }
            // بچہ is said like بچا. The short words have a vowel of their own: "ke" and "ye", "vo", "na".
            Heh if after.is_none() && before == Before::Consonant => match on {
                _ if consonants > 1 => vowel(0x3E),
                Some(0x15 | 0x2F) => vowel(0x47),
                Some(0x35) => vowel(0x4B),
                _ => (0x05, Class::Sign),
            },
            Heh => (0x39, Class::Consonant),
            Puff => (PUFF, Class::Mark),
            Nasal => (CANDRABINDU, Class::Mark),
            SmallAlef => (SMALL_ALEF, Class::Sign),
            Silent => (0, Class::Silent),
            Digit(d) => (0x66 + d, Class::Digit),
        };
        if class != Class::Silent {
            small = off == SMALL_ALEF;
        }
        match class {
            Class::Consonant => (before, consonants, last) = (Before::Consonant, consonants + 1, Some((off, out.len()))),
            Class::Vowel | Class::Sign => before = Before::Vowel,
            Class::Digit => before = Before::Start,
            _ => {}
        }
        out.push(Letter { ch, off, class });
    }
    out
}
