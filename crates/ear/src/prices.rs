//! Prices: reads "ನೂರ ಐವತ್ತು", "डेढ़ सौ", "one fifty" and "₹150" as 150.
//!
//! The number words were collected from Saaras itself: every number from 1 to 100
//! was spoken in each language and the verbatim answer kept (`lab/bench/say_numbers.py`).
//! Common spoken variants were added by hand. No native speaker has checked them.

use std::sync::OnceLock;

use crate::roman::roman;
use crate::script::{read, Class};
use crate::sound::is_dravidian;
use crate::Lang;

/// A price said in a line, in rupees.
///
/// Reads digits of every script, number words of the language, and English number
/// words. When the line holds several numbers, the last one next to a word for
/// rupees wins, then the last one of 10 or more. A smaller number counts only when
/// it is the only thing said ("ಐದು"), or when it stands next to a word for rupees.
///
/// The function reads numbers, not intent: "I will not pay 220" gives 220.
pub fn rupees(text: &str, lang: Lang) -> Option<u32> {
    let found = numbers(text, lang);
    let last = |keep: &dyn Fn(&Number) -> bool| found.iter().rev().find(|n| keep(n)).map(|n| n.value);
    last(&|n| n.with_rupees).or_else(|| last(&|n| n.value >= 10)).or_else(|| last(&|n| n.alone))
}

#[derive(Clone, Copy, Debug)]
struct Number {
    value: u32,
    with_rupees: bool,
    /// Nothing else was said.
    alone: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Part {
    Num(f32),
    /// A number written in digits.
    Digits(f32),
    /// An English number word. "one fifty" is 150, "ಒಂದು ಐವತ್ತು" is not.
    English(f32),
    /// Hundred, thousand.
    Times(f32),
    /// "Plus a half", "plus a quarter", "less a quarter".
    Shift(f32),
    Rupees,
    /// Anything else: it ends a number.
    Other,
    /// "And", in English numbers.
    And,
}

fn numbers(text: &str, lang: Lang) -> Vec<Number> {
    let book = Book::of(lang);
    let mut parts = vec![];
    let tokens = tokens(text, lang);
    for (i, token) in tokens.iter().enumerate() {
        let beside = |j: Option<usize>| j.and_then(|j| tokens.get(j)).map(String::as_str);
        if book.says_this_one(token, beside(i.checked_sub(1)), beside(Some(i + 1))) {
            parts.push(Part::Other);
        } else {
            book.read(token, &mut parts);
        }
    }
    let said = parts.iter().filter(|p| !matches!(p, Part::Rupees | Part::And)).count();
    let mut out: Vec<Number> = vec![];
    let mut sum = Sum::default();
    let mut close = |sum: &mut Sum, with_rupees: bool, used: usize| {
        if let Some(value) = std::mem::take(sum).value() {
            out.push(Number { value, with_rupees, alone: used == said });
        }
    };
    let (mut used, mut rupees_before) = (0, false);
    for p in &parts {
        match p {
            Part::Rupees => {
                if sum.started() {
                    close(&mut sum, true, used);
                    rupees_before = false;
                } else {
                    // "₹150", "Rs 150": the sign stands first.
                    rupees_before = true;
                }
                used = 0;
            }
            Part::Other => {
                close(&mut sum, rupees_before, used);
                (used, rupees_before) = (0, false);
            }
            Part::And if sum.takes_and() => {}
            Part::And => {
                close(&mut sum, rupees_before, used);
                (used, rupees_before) = (0, false);
            }
            p => {
                if !sum.add(*p) {
                    close(&mut sum, rupees_before, used);
                    (used, rupees_before) = (0, false);
                    sum.add(*p);
                }
                used += 1;
            }
        }
    }
    close(&mut sum, rupees_before, used);
    out
}

/// A number that was said in English inside a line of another language: "one fifty", "ಒನ್ ಫಿಫ್ಟಿ".
#[derive(Clone, Debug, PartialEq)]
pub struct EnglishNumber {
    pub value: u32,
    /// The bytes of the line that hold it.
    pub start: usize,
    pub end: usize,
    /// As a person writes it in Latin letters: "one fifty".
    pub latin: String,
}

/// The numbers of 10 or more that a line says in English, in Latin letters or in the script of the language, in order.
/// A smaller one is left out: Hindi "van" is one, and it is a forest.
pub fn english_numbers(text: &str, lang: Lang) -> Vec<EnglishNumber> {
    let book = Book::of(lang);
    let mut out = vec![];
    let mut sum = Sum::default();
    let mut now = EnglishNumber { value: 0, start: 0, end: 0, latin: String::new() };
    let mut close = |sum: &mut Sum, now: &mut EnglishNumber| {
        let latin = std::mem::take(&mut now.latin);
        if let Some(value) = std::mem::take(sum).value().filter(|v| *v >= 10) {
            out.push(EnglishNumber { value, latin, ..*now });
        }
    };
    let words = letters(text, lang);
    let mut last = 0;
    for (i, &(start, word)) in words.iter().enumerate() {
        // Only a space or a hyphen stands inside a number.
        if !text[last..start].chars().all(|c| c.is_whitespace() || c == '-') {
            close(&mut sum, &mut now);
        }
        last = start + word.len();
        let beside = |j: Option<usize>| j.and_then(|j| words.get(j)).map(|w| w.1);
        let native = book.says_this_one(word, beside(i.checked_sub(1)), beside(Some(i + 1)));
        let Some((parts, tail)) = book.english(word).filter(|_| !native) else {
            let and = word.eq_ignore_ascii_case("and") && sum.takes_and();
            if and { now.latin.push_str(" and") } else { close(&mut sum, &mut now) }
            continue;
        };
        for p in parts {
            if !sum.add(p) {
                close(&mut sum, &mut now);
                sum.add(p);
            }
            let first = now.latin.is_empty();
            if first {
                now.start = start;
            }
            now.latin.push_str(if first { "" } else { " " });
            now.latin.push_str(latin(p));
            now.end = last;
        }
        if !tail.is_empty() {
            now.latin.push('-');
            now.latin.push_str(&tail);
            close(&mut sum, &mut now);
        }
    }
    close(&mut sum, &mut now);
    out
}

/// One word that is an English number word, in Latin letters: "ಫಿಫ್ಟಿ" is "fifty". Use it for a word that stands for a number
/// in its line. Alone, a small one can be a word of the language.
pub fn english_number_word(word: &str, lang: Lang) -> Option<String> {
    let (parts, tail) = Book::of(lang).english(word)?;
    let said = parts.into_iter().map(latin).collect::<Vec<_>>().join(" ");
    Some(if tail.is_empty() { said } else { format!("{said}-{tail}") })
}

fn latin(p: Part) -> &'static str {
    ENGLISH.iter().find(|(_, q)| *q == p).and_then(|(w, _)| w.split(' ').next()).unwrap_or_default()
}

/// Is this one word a part of a price: a number, or a word for rupees?
pub(crate) fn is_price(word: &str, lang: Lang) -> bool {
    let mut parts = vec![];
    tokens(word, lang).iter().for_each(|t| Book::of(lang).read(t, &mut parts));
    !parts.is_empty() && !parts.contains(&Part::Other)
}

/// Every price of a line, in any way to say or write it.
pub(crate) fn values(text: &str, lang: Lang) -> Vec<u32> {
    numbers(text, lang).into_iter().map(|n| n.value).collect()
}

/// Does `text` hold the number word `word`, in any way to say or write it: "ಫಿಫ್ಟಿ", "fifty", "50", "ಐವತ್ತು"?
pub(crate) fn holds_number_word(text: &str, word: &str, lang: Lang) -> bool {
    let book = Book::of(lang);
    let read = |t: &str| {
        let mut parts = vec![];
        book.read(t, &mut parts);
        parts.into_iter().filter_map(|p| match p {
            Part::Num(v) | Part::Digits(v) | Part::English(v) | Part::Times(v) => Some(v),
            _ => None,
        }).collect::<Vec<f32>>()
    };
    let meant = read(word);
    let heard: Vec<f32> = tokens(text, lang).iter().flat_map(|t| read(t)).collect();
    !meant.is_empty() && heard.windows(meant.len()).any(|w| w == meant)
}

/// The runs of letters of a line, each with the byte where it starts.
fn letters(text: &str, lang: Lang) -> Vec<(usize, &str)> {
    let mut out: Vec<(usize, &str)> = vec![];
    let mut from = None;
    for (i, c) in text.char_indices().take(2000).chain([(text.len(), ' ')]) {
        let part = !matches!(read(c, lang).class, Class::Space | Class::Digit) && !c.is_ascii_digit() && c != '₹';
        match from {
            None if part => from = Some(i),
            Some(start) if !part => {
                out.push((start, &text[start..i]));
                from = None;
            }
            _ => {}
        }
    }
    out
}

/// A number while it is being said: "two", "two hundred", "two hundred fifty".
#[derive(Default)]
struct Sum {
    thousands: f32,
    now: f32,
    shift: Option<f32>,
    english: bool,
    any: bool,
    /// The last piece came in digits. Only "hundred" and "thousand" can follow.
    digits: bool,
}

impl Sum {
    fn started(&self) -> bool {
        self.any
    }

    fn takes_and(&self) -> bool {
        self.any && self.now >= 100.0 && self.now % 100.0 == 0.0
    }

    /// False when `p` cannot continue this number, so a new one starts.
    fn add(&mut self, p: Part) -> bool {
        match p {
            Part::Shift(s) => {
                if self.any || self.shift.is_some() {
                    return false;
                }
                self.shift = Some(s);
                self.any = true;
                true
            }
            Part::Times(t) => {
                let base = if self.now == 0.0 { 1.0 } else { self.now };
                let base = match self.shift.take() {
                    // "पौन सौ" is 75, "सवा सौ" is 125.
                    Some(s) => base + s,
                    None => base,
                };
                if t >= 1000.0 {
                    if self.thousands > 0.0 {
                        return false;
                    }
                    (self.thousands, self.now) = (base * t, 0.0);
                } else {
                    if base >= 100.0 {
                        return false;
                    }
                    self.now = base * t;
                }
                (self.any, self.digits) = (true, false);
                true
            }
            Part::Digits(v) => {
                // "One 50": one word and two digits of one price.
                if self.english && self.thousands == 0.0 && (1.0..10.0).contains(&self.now) && (10.0..100.0).contains(&v) {
                    self.now *= 100.0;
                    self.now += v;
                    self.digits = true;
                    return true;
                }
                if self.shift.is_some() || self.now > 0.0 || (self.thousands > 0.0 && v >= 1000.0) {
                    return false;
                }
                self.now = v;
                (self.any, self.digits) = (true, true);
                true
            }
            Part::Num(v) | Part::English(v) => {
                let english = matches!(p, Part::English(_));
                let (tail, ten) = (self.now % 100.0, self.now % 10.0);
                let fits = if !self.any || self.now == 0.0 {
                    true
                } else if self.digits || self.shift.is_some() || v.fract() != 0.0 {
                    false
                } else if self.now >= 100.0 && tail == 0.0 {
                    v < 100.0
                } else if self.now >= 20.0 && ten == 0.0 && tail != 0.0 {
                    // Nobody says "one fifty" and then a five of the language. Telugu "okee" (okay) sounds like its "oka" (one).
                    v < 10.0 && english == self.english
                } else if english && self.english && self.now < 10.0 && (10.0..100.0).contains(&v) {
                    self.now *= 100.0;
                    true
                } else {
                    false
                };
                if !fits {
                    return false;
                }
                self.now += v;
                self.english = english;
                self.any = true;
                true
            }
            _ => false,
        }
    }

    fn value(self) -> Option<u32> {
        let v = self.thousands + self.now;
        let whole = self.any && self.shift.is_none() && v.fract() == 0.0;
        (whole && (1.0..=9_999_999.0).contains(&v)).then_some(v as u32)
    }
}

/// Splits a line into words and digits. Punctuation is a token, because it ends
/// a number.
fn tokens(text: &str, lang: Lang) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let chars: Vec<char> = text.chars().take(2000).collect();
    #[derive(PartialEq, Clone, Copy)]
    enum Kind { Letters, Digits, Space }
    let kind = |c: char| match read(c, lang).class {
        Class::Digit => Kind::Digits,
        _ if c.is_ascii_digit() => Kind::Digits,
        Class::Space | Class::Foreign if !c.is_alphabetic() => Kind::Space,
        _ => Kind::Letters,
    };
    let mut before = Kind::Space;
    for (i, &c) in chars.iter().enumerate() {
        let k = kind(c);
        if k == Kind::Space {
            let inside = before == Kind::Digits && chars.get(i + 1).is_some_and(|&n| kind(n) == Kind::Digits);
            if inside && (c == ',' || c == '.') {
                // "1,500" is one number. "99.50" stays in the token as "99.50".
                if c == '.' {
                    out.last_mut().into_iter().for_each(|t| t.push('.'));
                }
                continue;
            }
            if c == '₹' {
                out.push("₹".into());
            } else if !c.is_whitespace() && !matches!(c, '-' | '\'' | '’' | '"') {
                out.push(",".into());
            }
        } else {
            let ch = match read(c, lang) {
                l if l.class == Class::Digit => char::from(b'0' + (l.off - 0x66).min(9)),
                _ => c,
            };
            match out.last_mut() {
                Some(t) if before == k => t.push(ch),
                _ => out.push(ch.to_string()),
            }
        }
        before = k;
    }
    out
}

/// A rough spelling: length, doubling and curled sounds are gone, because a
/// learner gets them wrong and speech-to-text spells them in more than one way.
fn fold(word: &str, lang: Lang) -> String {
    fold_sound(&roman(word, lang))
}

fn fold_sound(roman: &str) -> String {
    let mut out = String::new();
    for c in roman.to_lowercase().replace("ph", "f").chars() {
        if c.is_alphanumeric() && !out.ends_with(c) {
            out.push(c);
        }
    }
    out
}

struct Book {
    lang: Lang,
    /// Keyed by the exact sound. Folding makes a few words equal: Bengali 7 and 60.
    exact: Vec<(String, Part)>,
    entries: Vec<(String, Part)>,
    /// English number words in the letters of the language, folded. Longer words first.
    english: Vec<(String, Part)>,
    /// The letters that a word of `english` can start with, as it is written.
    first: Vec<char>,
    endings: &'static [&'static str],
}

impl Book {
    /// The book of a language, made on its first use.
    fn of(lang: Lang) -> &'static Book {
        // One for each language: `Ks` is the last one in the list.
        const ALL: usize = Lang::Ks as usize + 1;
        static BOOKS: [OnceLock<Book>; ALL] = [const { OnceLock::new() }; ALL];
        BOOKS[lang as usize].get_or_init(|| Book::new(lang))
    }

    fn new(lang: Lang) -> Self {
        let words = words_of(lang);
        let mut entries: Vec<(String, Part)> = vec![];
        let mut exact: Vec<(String, Part)> = vec![];
        let mut put = |w: &str, p: Part| {
            exact.push((roman(w, lang), p));
            let key = fold(w, lang);
            if !key.is_empty() && !entries.iter().any(|(k, _)| *k == key) {
                entries.push((key, p));
            }
        };
        // These two also join ("five hundred"), so they come before the plain 100 of the count.
        words.hundred.split_whitespace().for_each(|w| put(w, Part::Times(100.0)));
        words.thousand.split_whitespace().for_each(|w| put(w, Part::Times(1000.0)));
        for (i, group) in words.count.split_whitespace().enumerate() {
            for w in group.split('/') {
                put(w, Part::Num((i + 1) as f32));
            }
        }
        for (value, ws) in words.more {
            ws.split_whitespace().for_each(|w| put(w, Part::Num(*value)));
        }
        for (shift, ws) in words.shifts {
            ws.split_whitespace().for_each(|w| put(w, Part::Shift(*shift)));
        }
        words.rupees.split_whitespace().for_each(|w| put(w, Part::Rupees));
        // Longer words first, so that a compound is not read as its first piece.
        entries.sort_by_key(|(k, _)| std::cmp::Reverse(k.len()));
        // English words in the letters of the language. They are written once, in
        // Devanagari, and moved to the block of the language.
        let (mut english, mut first): (Vec<(String, Part)>, Vec<char>) = (vec![], vec![]);
        if let Some(block) = crate::script::block_of(lang) {
            for (w, p) in ENGLISH_BY_SOUND {
                for w in w.split(' ') {
                    let mut moved: String = w.chars().filter_map(|c| char::from_u32(c as u32 - 0x0900 + block)).collect();
                    first.extend(moved.chars().next());
                    english.push((fold(&moved, lang), *p));
                    // The south marks a final consonant with a virama: "ಒನ್".
                    moved.extend(char::from_u32(block + 0x4D));
                    english.push((fold(&moved, lang), *p));
                }
            }
            for (w, p) in english_of(lang) {
                first.extend(w.split(' ').filter_map(|w| w.chars().next()));
                english.extend(w.split(' ').map(|w| (fold(w, lang), *p)));
            }
            english.retain(|(k, _)| !k.is_empty());
            english.sort_by_key(|(k, _)| std::cmp::Reverse(k.len()));
        }
        first.sort_unstable();
        first.dedup();
        Book { lang, exact, entries, english, first, endings: words.endings }
    }

    fn read(&self, token: &str, out: &mut Vec<Part>) {
        if token == "₹" {
            return out.push(Part::Rupees);
        }
        if token.starts_with(|c: char| c.is_ascii_digit()) {
            // Paise are dropped. A number that is too long is not a price.
            let whole = token.split('.').next().unwrap_or("");
            return match whole.parse::<u32>() {
                Ok(v) if v <= 9_999_999 => out.push(Part::Digits(v as f32)),
                _ => out.push(Part::Other),
            };
        }
        if token.is_ascii() {
            let low = token.to_ascii_lowercase();
            if let Some((_, p)) = ENGLISH.iter().find(|(w, _)| w.split(' ').any(|w| w == low)) {
                return out.push(*p);
            }
            return if !self.read_english(token, out) { out.push(Part::Other) };
        }
        let sound = roman(token, self.lang);
        if let Some((_, p)) = self.exact.iter().find(|(k, _)| *k == sound) {
            return out.push(*p);
        }
        let key = fold(token, self.lang);
        if let Some((_, p)) = self.entries.iter().find(|(k, _)| *k == key) {
            return out.push(*p);
        }
        if self.read_english(token, out) {
            return;
        }
        let mut parts = vec![];
        if key.len() <= 60 && (self.split(&key, &mut parts, 0, false) || self.split(&key, &mut parts, 0, true)) {
            return out.extend(parts);
        }
        // A long number word with one letter off, when only one word is that close.
        if key.len() >= 6 {
            let mut near = self.entries.iter().filter(|(k, p)| k.len() >= 6 && matches!(p, Part::Num(_)) && one_edit(k, &key));
            if let (Some((_, p)), None) = (near.next(), near.next()) {
                return out.push(*p);
            }
        }
        out.push(Part::Other)
    }

    /// Bengali and Odia "eiTi" is eighty, and far more often it is "this one". It is a number only next to another one, or
    /// next to a word for rupees.
    fn says_this_one(&self, word: &str, before: Option<&str>, after: Option<&str>) -> bool {
        let this = matches!(self.lang, Lang::Bn | Lang::Od) && !word.is_ascii() && matches!(fold(word, self.lang).as_str(), "eti" | "eiti");
        let number = before.and_then(|w| self.english(w)).is_some();
        let rupees = after.is_some_and(|w| {
            let mut parts = vec![];
            self.read(w, &mut parts);
            parts == [Part::Rupees]
        });
        this && !number && !rupees
    }

    fn read_english(&self, token: &str, out: &mut Vec<Part>) -> bool {
        let Some((parts, tail)) = self.english(token) else { return false };
        out.extend(parts);
        if self.entries.iter().any(|(k, p)| *k == tail && *p == Part::Rupees) {
            out.push(Part::Rupees);
        } else if !tail.is_empty() && !self.ends_a_number(&tail) {
            out.push(Part::Other);
        }
        true
    }

    fn ends_a_number(&self, tail: &str) -> bool {
        self.endings.contains(&tail) || CASES.contains(&tail)
    }

    /// The English number words that one written word holds, and what is joined to them: a case ending ("ಫಿಫ್ಟಿಗೆ") or the
    /// next word ("ಫಿಫ್ಟಿಕೊಡ್ತೀನಿ"). `None` for a word that is a number of the language itself.
    fn english(&self, word: &str) -> Option<(Vec<Part>, String)> {
        let mut parts = vec![];
        if word.is_ascii() {
            let low = word.to_ascii_lowercase();
            let mut list: Vec<(&str, Part)> = ENGLISH.iter().filter(|(_, p)| matches!(p, Part::English(_) | Part::Times(_)))
                .flat_map(|(w, p)| w.split(' ').map(|w| (w, *p))).collect();
            list.sort_by_key(|(w, _)| std::cmp::Reverse(w.len()));
            let tail = [false, true].into_iter().find_map(|open| self.pieces(&low, &list, &mut parts, open))?;
            return Some((parts, tail));
        }
        if !word.starts_with(&self.first[..]) {
            return None;
        }
        let sound = roman(word, self.lang);
        let key = fold_sound(&sound);
        // Most words are out here. The last sound of a number word can melt into what is joined to it.
        let starts = |k: &str| key.as_bytes().starts_with(&k.as_bytes()[..k.len() - 1]);
        if !self.english.iter().any(|(k, _)| starts(k)) {
            return None;
        }
        if self.exact.iter().any(|(k, _)| *k == sound) || self.entries.iter().any(|(k, _)| *k == key) {
            return None;
        }
        // Without a curled T these are other words: Tamil "ten" is south, Malayalam "teen" is honey.
        let curled = sound.contains('T');
        let list: Vec<(&str, Part)> = self.english.iter().filter(|(k, _)| curled || !matches!(k.as_str(), "ten" | "tu" | "eti")).map(|(k, p)| (k.as_str(), *p)).collect();
        if let Some(tail) = self.pieces(&key, &list, &mut parts, false) {
            return Some((parts, tail));
        }
        // "ಒನ್‌ನೈಂಟಿ" in one word: at the seam the sounds run together, so the letters are cut and not the sounds.
        let one_first = list.iter().any(|(k, p)| matches!(p, Part::English(v) if *v < 10.0) && starts(k));
        for (at, _) in word.char_indices().skip(1).filter(|_| one_first) {
            let first = fold(&word[..at], self.lang);
            let small = |(k, p): &&(&str, Part)| *k == first && matches!(p, Part::English(v) if *v < 10.0);
            let Some((_, one)) = list.iter().find(small) else { continue };
            let rest = word[at..].trim_start_matches(['\u{200C}', '\u{200D}']);
            match self.english(rest) {
                Some((more, tail)) if matches!(more[0], Part::Times(_)) || matches!(more[0], Part::English(v) if v >= 10.0) => {
                    return Some(([vec![*one], more].concat(), tail));
                }
                _ => {}
            }
        }
        let tail = self.pieces(&key, &list, &mut parts, true)?;
        Some((parts, tail))
    }

    /// Takes number words off the front of `key`, and gives what is left. Only with `open` may something be left.
    fn pieces(&self, key: &str, list: &[(&str, Part)], parts: &mut Vec<Part>, open: bool) -> Option<String> {
        for (word, p) in list {
            let joins = match (parts.last(), p) {
                (None, _) => true,
                (Some(Part::English(a)), Part::English(b)) => *a < 10.0 && *b >= 10.0 || *a >= 20.0 && *b < 10.0,
                (Some(Part::English(a)), Part::Times(_)) => *a < 10.0,
                (Some(Part::Times(_)), Part::English(_)) => true,
                _ => false,
            };
            let Some(rest) = key.strip_prefix(word).filter(|_| joins) else { continue };
            parts.push(*p);
            if rest.is_empty() {
                return Some(String::new());
            }
            if let Some(tail) = self.pieces(rest, list, parts, open) {
                return Some(tail);
            }
            // "Fifty" and an n is the start of "fifteen".
            let long = word.len() >= 5 && !rest.starts_with('n');
            let big = !matches!(p, Part::English(v) if *v < 10.0);
            if open && big && (long || self.ends_a_number(rest)) {
                return Some(rest.into());
            }
            parts.pop();
        }
        None
    }

    /// Reads a joined number word such as "ನೂರೈವತ್ತು" or "दीडशे". Every letter
    /// must belong to a piece, a joining vowel, or a known ending. Only a `loose`
    /// split lets the last vowel of a piece change: Gujarati 500 is 85 with another
    /// last vowel.
    fn split(&self, key: &str, parts: &mut Vec<Part>, depth: usize, loose: bool) -> bool {
        if key.is_empty() {
            return !parts.is_empty();
        }
        if depth > 0 && self.endings.contains(&key) {
            return true;
        }
        if depth == 5 {
            return false;
        }
        let south = is_dravidian(self.lang);
        for (word, p) in &self.entries {
            // Two plain numbers join only in the south ("ಇಪ್ಪತ್ತೈದು"), tens first.
            let joins = match (parts.last(), p) {
                (None, Part::Num(_) | Part::Times(_) | Part::Shift(_)) => true,
                (Some(Part::Shift(_)), Part::Num(b)) => *b < 100.0,
                (Some(Part::Shift(_)), Part::Times(_)) => true,
                (Some(Part::Num(a)), Part::Num(b)) if south => *a >= 20.0 && a % 10.0 == 0.0 && *b < if *a >= 100.0 { 100.0 } else { 10.0 },
                (Some(Part::Num(_)), Part::Times(_)) => true,
                (Some(Part::Times(_)), Part::Num(b)) => *b < 100.0,
                (Some(Part::Num(_) | Part::Times(_)), Part::Rupees) => true,
                _ => false,
            };
            if !joins || word.len() < 2 {
                continue;
            }
            // The last vowel of a piece can change or drop when the next one starts.
            let stem = word.trim_end_matches(['u', 'a', 'i', 'o', 'e']);
            let whole = (word.as_str(), &["", "a", "y", "v", "l"][..]);
            for (piece, links) in [whole, (stem, &["", "u", "a", "i", "iy", "uv", "av", "e", "o"][..])].into_iter().take(if loose { 2 } else { 1 }) {
                if piece.len() < 2 {
                    continue;
                }
                let Some(rest) = key.strip_prefix(piece) else { continue };
                for link in links {
                    let Some(rest) = rest.strip_prefix(link) else { continue };
                    parts.push(*p);
                    if self.split(rest, parts, depth + 1, loose) {
                        return true;
                    }
                    parts.pop();
                }
            }
        }
        false
    }
}

fn one_edit(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    let start = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    let (ra, rb) = (&a[start..], &b[start..]);
    let end = ra.iter().rev().zip(rb.iter().rev()).take_while(|(x, y)| x == y).count();
    ra.len().max(rb.len()) - end <= 1
}

const ENGLISH: &[(&str, Part)] = &[
    ("one", Part::English(1.0)), ("two", Part::English(2.0)), ("three", Part::English(3.0)), ("four", Part::English(4.0)),
    ("five", Part::English(5.0)), ("six", Part::English(6.0)), ("seven", Part::English(7.0)), ("eight", Part::English(8.0)),
    ("nine", Part::English(9.0)), ("ten", Part::English(10.0)), ("eleven", Part::English(11.0)), ("twelve", Part::English(12.0)),
    ("thirteen", Part::English(13.0)), ("fourteen", Part::English(14.0)), ("fifteen", Part::English(15.0)),
    ("sixteen", Part::English(16.0)), ("seventeen", Part::English(17.0)), ("eighteen", Part::English(18.0)),
    ("nineteen", Part::English(19.0)), ("twenty", Part::English(20.0)), ("thirty", Part::English(30.0)),
    ("forty fourty", Part::English(40.0)), ("fifty", Part::English(50.0)), ("sixty", Part::English(60.0)),
    ("seventy", Part::English(70.0)), ("eighty", Part::English(80.0)), ("ninety", Part::English(90.0)),
    ("hundred", Part::Times(100.0)), ("thousand k", Part::Times(1000.0)), ("and", Part::And),
    ("rupees rupee rs inr bucks", Part::Rupees),
];

/// English number words as Indian scripts write them.
const ENGLISH_BY_SOUND: &[(&str, Part)] = &[
    ("वन वान ओन", Part::English(1.0)), ("टू टु", Part::English(2.0)), ("थ्री त्री", Part::English(3.0)), ("फोर", Part::English(4.0)),
    ("फाइव फैव फाईव", Part::English(5.0)), ("सिक्स", Part::English(6.0)), ("सेवन", Part::English(7.0)), ("एट एइट", Part::English(8.0)),
    ("नाइन नैन", Part::English(9.0)), ("टेन", Part::English(10.0)), ("फिफ्टीन", Part::English(15.0)),
    ("ट्वेंटी ट्वेन्टि", Part::English(20.0)), ("थर्टी तर्टी", Part::English(30.0)), ("फोर्टी फार्टी", Part::English(40.0)),
    ("फिफ्टी", Part::English(50.0)), ("सिक्सटी सिक्स्टी", Part::English(60.0)), ("सेवेंटी सेवन्टी", Part::English(70.0)),
    ("एटी एइटी", Part::English(80.0)), ("नाइंटी नैंटी", Part::English(90.0)),
    ("हंड्रेड हंड्रेड् हन्ड्रड", Part::Times(100.0)), ("थाउजेंड थौसंड", Part::Times(1000.0)),
];

/// Endings that people put on an English number too: "for fifty", "in fifty".
const CASES: &[&str] = &["ke", "ku", "ki", "ge", "ko", "ka", "la", "ma", "te", "re", "inu", "me", "men"];

/// The same words as each script writes them by itself. A model wrote the list, and no native speaker has checked it.
fn english_of(lang: Lang) -> &'static [(&'static str, Part)] {
    use Part::{English as E, Times};
    match lang {
        Lang::Kn => &[
            ("ಒನ್ ವನ್ ಓನ್ ವಾನ್", E(1.0)), ("ಟೂ ಟು", E(2.0)), ("ತ್ರೀ ಥ್ರೀ", E(3.0)), ("ಫೋರ್ ಫೊರ್", E(4.0)), ("ಫೈವ್ ಫಾಯಿವ್", E(5.0)),
            ("ಸಿಕ್ಸ್", E(6.0)), ("ಸೆವೆನ್ ಸೆವನ್", E(7.0)), ("ಎಯ್ಟ್ ಏಟ್ ಎಯಿಟ್", E(8.0)), ("ನೈನ್", E(9.0)), ("ಟೆನ್", E(10.0)),
            ("ಟ್ವೆಂಟಿ ಟ್ವಂಟಿ ಟ್ವೆನ್ಟಿ", E(20.0)), ("ಥರ್ಟಿ ತರ್ಟಿ", E(30.0)), ("ಫಾರ್ಟಿ ಫೋರ್ಟಿ", E(40.0)), ("ಫಿಫ್ಟಿ ಫಿಪ್ಟಿ ಪಿಫ್ಟಿ", E(50.0)),
            ("ಸಿಕ್ಸ್ಟಿ ಸಿಕ್ಸಟಿ", E(60.0)), ("ಸೆವೆಂಟಿ ಸೆವಂಟಿ", E(70.0)), ("ಎಯ್ಟಿ ಏಟಿ ಎಯಿಟಿ", E(80.0)), ("ನೈಂಟಿ ನೈನ್ಟಿ", E(90.0)),
            ("ಹಂಡ್ರೆಡ್ ಹಂಡ್ರಡ್", Times(100.0)),
        ],
        Lang::Te => &[
            ("వన్", E(1.0)), ("టూ టు", E(2.0)), ("త్రీ థ్రీ", E(3.0)), ("ఫోర్", E(4.0)), ("ఫైవ్", E(5.0)), ("సిక్స్", E(6.0)), ("సెవెన్ సెవన్", E(7.0)),
            ("ఎయిట్ ఎయ్ట్", E(8.0)), ("నైన్", E(9.0)), ("టెన్", E(10.0)), ("ట్వెంటీ ట్వంటీ", E(20.0)), ("థర్టీ తర్టీ", E(30.0)),
            ("ఫార్టీ ఫోర్టీ", E(40.0)), ("ఫిఫ్టీ", E(50.0)), ("సిక్స్టీ సిక్స్‌టీ", E(60.0)), ("సెవెంటీ సెవంటీ", E(70.0)), ("ఎయిటీ ఎయ్టీ", E(80.0)),
            ("నైంటీ", E(90.0)), ("హండ్రెడ్ హండ్రడ్", Times(100.0)),
        ],
        Lang::Ta => &[
            ("ஒன் வன்", E(1.0)), ("டூ டு", E(2.0)), ("த்ரீ", E(3.0)), ("ஃபோர்", E(4.0)), ("ஃபைவ் பைவ்", E(5.0)), ("சிக்ஸ்", E(6.0)), ("செவன்", E(7.0)),
            ("எயிட் எய்ட்", E(8.0)), ("நைன்", E(9.0)), ("டென்", E(10.0)), ("ட்வென்டி ட்வெண்டி ட்வென்ட்டி ட்வெண்ட்டி டுவென்டி ட்வன்டி", E(20.0)),
            ("தர்ட்டி தேர்ட்டி தர்டி", E(30.0)), ("ஃபார்ட்டி ஃபோர்ட்டி ஃபார்டி ஃபோர்டி", E(40.0)), ("ஃபிஃப்டி ஃபிஃப்ட்டி பிஃப்டி பிப்டி ஃபிப்டி", E(50.0)),
            ("சிக்ஸ்டி சிக்ஸ்ட்டி", E(60.0)), ("செவன்டி செவென்டி செவன்ட்டி செவண்டி", E(70.0)), ("எயிட்டி எய்ட்டி எயிடி எய்டி", E(80.0)),
            ("நைன்டி நைண்டி நைன்ட்டி", E(90.0)), ("ஹண்ட்ரட் ஹண்ட்ரெட் ஹன்ட்ரட் ஹண்ட்ரட்", Times(100.0)),
        ],
        Lang::Ml => &[
            ("വൺ വൻ ഒൺ", E(1.0)), ("ടു ടൂ", E(2.0)), ("ത്രീ", E(3.0)), ("ഫോർ", E(4.0)), ("ഫൈവ്", E(5.0)), ("സിക്സ്", E(6.0)), ("സെവൻ സെവൺ", E(7.0)),
            ("എയ്റ്റ് എയ്ട്ട്", E(8.0)), ("നൈൻ നയൻ", E(9.0)), ("ടെൻ", E(10.0)), ("ട്വന്റി ട്വെന്റി ട്വൻ്റി ട്വന്റീ", E(20.0)), ("തേർട്ടി തർട്ടി", E(30.0)),
            ("ഫോർട്ടി ഫോർടി ഫോർറ്റി", E(40.0)), ("ഫിഫ്റ്റി ഫിഫ്ടി ഫിഫ്ട്ടി", E(50.0)), ("സിക്സ്റ്റി സിക്സ്ടി", E(60.0)), ("സെവന്റി സെവൻ്റി സെവെന്റി", E(70.0)),
            ("എയ്റ്റി എയിറ്റി എയ്ട്ടി", E(80.0)), ("നയന്റി നൈന്റി നയൻ്റി", E(90.0)), ("ഹണ്ട്രഡ് ഹൺഡ്രഡ് ഹൻഡ്രഡ് ഹണ്ട്രെഡ്", Times(100.0)),
        ],
        Lang::Hi | Lang::Mr => &[
            ("वन वॅन", E(1.0)), ("सेवेन", E(7.0)), ("ट्वेंटी ट्वेन्टी ट्वंटी", E(20.0)), ("फिफ्टी फ़िफ़्टी", E(50.0)), ("फोर्टी फ़ोर्टी फॉर्टी", E(40.0)),
            ("सेवंटी सेवेंटी", E(70.0)), ("एट्टी एइटी एटी", E(80.0)), ("नाइंटी नाइन्टी नाईंटी", E(90.0)), ("हंड्रेड हंड्रड", Times(100.0)),
            ("फाइव्ह फाईव्ह", E(5.0)), ("सेव्हन", E(7.0)), ("सेव्हंटी सेव्हन्टी", E(70.0)),
        ],
        Lang::Bn => &[
            ("ওয়ান ওয়ন", E(1.0)), ("টু", E(2.0)), ("থ্রি থ্রী", E(3.0)), ("ফোর", E(4.0)), ("ফাইভ", E(5.0)), ("সিক্স", E(6.0)), ("সেভেন", E(7.0)), ("এইট", E(8.0)),
            ("নাইন", E(9.0)), ("টেন", E(10.0)), ("টোয়েন্টি টুয়েন্টি টোয়েনটি টুয়েনটি", E(20.0)), ("থার্টি", E(30.0)), ("ফোর্টি ফরটি ফর্টি", E(40.0)),
            ("ফিফটি ফিফ্টি", E(50.0)), ("সিক্সটি", E(60.0)), ("সেভেন্টি সেভেনটি", E(70.0)), ("এইটটি এইটি", E(80.0)), ("নাইনটি নাইন্টি", E(90.0)),
            ("হান্ড্রেড হানড্রেড", Times(100.0)),
        ],
        Lang::Gu => &[
            ("વન", E(1.0)), ("ફાઇવ ફાઈવ", E(5.0)), ("ટ્વેન્ટી ટ્વેંટી", E(20.0)), ("થર્ટી", E(30.0)), ("ફોર્ટી ફૉર્ટી", E(40.0)), ("ફિફ્ટી", E(50.0)),
            ("સિક્સ્ટી સિક્સટી", E(60.0)), ("સેવન્ટી સેવેન્ટી સેવંટી", E(70.0)), ("એઇટી એઈટી એટી", E(80.0)), ("નાઇન્ટી નાઈન્ટી", E(90.0)), ("હન્ડ્રેડ હંડ્રેડ", Times(100.0)),
        ],
        Lang::Pa => &[
            ("ਵਨ ਵੰਨ", E(1.0)), ("ਟੂ", E(2.0)), ("ਥ੍ਰੀ", E(3.0)), ("ਫੋਰ ਫ਼ੋਰ", E(4.0)), ("ਫਾਈਵ ਫਾਇਵ", E(5.0)), ("ਸਿਕਸ", E(6.0)), ("ਸੈਵਨ ਸੇਵਨ", E(7.0)), ("ਏਟ", E(8.0)),
            ("ਨਾਈਨ ਨਾਇਨ", E(9.0)), ("ਟੈਨ ਟੇਨ", E(10.0)), ("ਟਵੰਟੀ ਟਵੈਂਟੀ ਟਵੇਂਟੀ", E(20.0)), ("ਥਰਟੀ", E(30.0)), ("ਫੋਰਟੀ ਫੌਰਟੀ ਫਾਰਟੀ", E(40.0)), ("ਫਿਫਟੀ ਫ਼ਿਫ਼ਟੀ", E(50.0)),
            ("ਸਿਕਸਟੀ", E(60.0)), ("ਸੈਵਨਟੀ ਸੈਵੰਟੀ ਸੇਵੰਟੀ", E(70.0)), ("ਏਟੀ ਐਟੀ", E(80.0)), ("ਨਾਈਂਟੀ ਨਾਇਨਟੀ ਨਾਈਨਟੀ", E(90.0)), ("ਹੰਡਰਡ ਹੰਡਰੇਡ ਹੰਡ੍ਰੇਡ", Times(100.0)),
        ],
        Lang::Od => &[
            ("ୱାନ ଓ୍ବାନ ଓ୍ୱାନ", E(1.0)), ("ଟୁ", E(2.0)), ("ଥ୍ରି", E(3.0)), ("ଫୋର", E(4.0)), ("ଫାଇଭ", E(5.0)), ("ସିକ୍ସ", E(6.0)), ("ସେଭେନ", E(7.0)), ("ଏଇଟ", E(8.0)),
            ("ନାଇନ", E(9.0)), ("ଟେନ", E(10.0)), ("ଟ୍ୱେଣ୍ଟି ଟୁଏଣ୍ଟି ଟ୍ବେଣ୍ଟି", E(20.0)), ("ଥାର୍ଟି ଥର୍ଟି", E(30.0)), ("ଫୋର୍ଟି ଫର୍ଟି", E(40.0)), ("ଫିଫ୍ଟି ଫିଫଟି", E(50.0)),
            ("ସିକ୍ସଟି ସିକ୍ସ୍ଟି", E(60.0)), ("ସେଭେଣ୍ଟି", E(70.0)), ("ଏଇଟି", E(80.0)), ("ନାଇଣ୍ଟି", E(90.0)), ("ହଣ୍ଡ୍ରେଡ ହଣ୍ଡ୍ରେଡ୍", Times(100.0)),
        ],
        _ => &[],
    }
}

struct Words {
    /// 1, 2, 3 ... in order. A slash parts two forms of one number.
    count: &'static str,
    more: &'static [(f32, &'static str)],
    hundred: &'static str,
    thousand: &'static str,
    shifts: &'static [(f32, &'static str)],
    rupees: &'static str,
    /// Case endings after a number, in the folded spelling ("ನೂರಕ್ಕೆ", for 100).
    endings: &'static [&'static str],
}

fn words_of(lang: Lang) -> Words {
    match lang {
        Lang::Kn => Words {
            count: "ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು/ನಾಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು",
            more: &[
                (20.0, "ಇಪ್ಪತ್ತು"), (30.0, "ಮೂವತ್ತು"), (40.0, "ನಲವತ್ತು ನಲ್ವತ್ತು"), (50.0, "ಐವತ್ತು"), (60.0, "ಅರವತ್ತು ಅರ್ವತ್ತು"),
                (70.0, "ಎಪ್ಪತ್ತು"), (80.0, "ಎಂಬತ್ತು"), (90.0, "ತೊಂಬತ್ತು"),
                (200.0, "ಇನ್ನೂರು"), (300.0, "ಮುನ್ನೂರು"), (400.0, "ನಾನೂರು ನಾನ್ನೂರು"), (500.0, "ಐನೂರು ಐನ್ನೂರು"), (600.0, "ಆರ್ನೂರು"),
                (700.0, "ಏಳ್ನೂರು"), (800.0, "ಎಂಟ್ನೂರು"), (900.0, "ಒಂಬೈನೂರು ಒಂಭೈನೂರು"),
            ],
            hundred: "ನೂರು", thousand: "ಸಾವಿರ", shifts: &[],
            rupees: "ರೂಪಾಯಿ ರೂಪಾಯಿಗೆ ರೂಪಾಯಿಗಳು ರೂಪಾಯಿಗಳಿಗೆ ರೂ",
            endings: &["ke", "ge", "ne", "kene", "e", "aste", "kinta", "da"],
        },
        Lang::Te => Words {
            count: "ఒకటి/ఒక/ఒక్క రెండు మూడు నాలుగు ఐదు/అయిదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు/పధ్నాలుగు పదిహేను/పదహైదు పదహారు పదిహేడు పద్దెనిమిది పందొమ్మిది/పంతొమ్మిది",
            more: &[
                (20.0, "ఇరవై"), (30.0, "ముప్పై ముప్ఫై"), (40.0, "నలభై"), (50.0, "యాభై"), (60.0, "అరవై"), (70.0, "డెబ్బై డెబ్భై"),
                (80.0, "ఎనభై"), (90.0, "తొంభై తొంబై"),
            ],
            hundred: "వంద వందలు వందల నూట నూరు", thousand: "వెయ్యి వేలు వేల వెయ్యిన్ని", shifts: &[],
            rupees: "రూపాయలు రూపాయల రూపాయలకు రూపాయలకి రూపాయి రూపాయిలు రూ",
            endings: &["ki", "ku", "ke", "e"],
        },
        Lang::Ta => Words {
            count: "ஒன்று/ஒண்ணு இரண்டு/ரெண்டு மூன்று/மூணு நான்கு/நாலு ஐந்து/அஞ்சு ஆறு ஏழு எட்டு ஒன்பது/ஒம்பது பத்து பதினொன்று/பதினொண்ணு பன்னிரண்டு/பன்னெண்டு பதிமூன்று/பதிமூணு பதினான்கு/பதினாலு பதினைந்து/பதினஞ்சு பதினாறு பதினேழு பதினெட்டு பத்தொன்பது/பத்தொம்பது",
            more: &[
                (20.0, "இருபது இருபத்து இருபத்தி இருவது"), (30.0, "முப்பது முப்பத்து முப்பத்தி"), (40.0, "நாற்பது நாற்பத்து நாற்பத்தி நாப்பது"),
                (50.0, "ஐம்பது ஐம்பத்து ஐம்பத்தி அம்பது அம்பத்தி"), (60.0, "அறுபது அறுபத்து அறுபத்தி"), (70.0, "எழுபது எழுபத்து எழுபத்தி"),
                (80.0, "எண்பது எண்பத்து எண்பத்தி"), (90.0, "தொண்ணூறு தொண்ணூற்று தொண்ணூற்றி தொண்ணூத்தி"),
                (200.0, "இருநூறு இருநூற்று இருநூற்றி இருநூத்தி இரநூறு"), (300.0, "முந்நூறு முன்னூறு முந்நூற்று முந்நூற்றி முன்னூற்று முன்னூற்றி முன்னூத்தி"),
                (400.0, "நானூறு நானூற்று நானூற்றி நானூத்தி"), (500.0, "ஐநூறு ஐந்நூறு ஐநூற்று ஐநூற்றி ஐநூத்தி"),
                (600.0, "அறுநூறு அறுநூற்று அறுநூற்றி"), (700.0, "எழுநூறு எழுநூற்று எழுநூற்றி"), (800.0, "எண்ணூறு எண்ணூற்று எண்ணூற்றி"),
                (900.0, "தொள்ளாயிரம் தொள்ளாயிரத்து"),
            ],
            hundred: "நூறு நூற்று நூற்றி நூத்தி நூத்து", thousand: "ஆயிரம் ஆயிரத்து ஆயிரத்தி", shifts: &[],
            rupees: "ரூபாய் ரூபாய்க்கு ரூபா ரூபாவுக்கு ரூ",
            endings: &["ku", "uku", "kudan", "dan"],
        },
        Lang::Ml => Words {
            count: "ഒന്ന്/ഒരു രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്/ഒൻപത് പത്ത് പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊമ്പത്/പത്തൊൻപത്",
            more: &[
                (20.0, "ഇരുപത് ഇരുപത്തി"), (30.0, "മുപ്പത് മുപ്പത്തി"), (40.0, "നാൽപ്പത് നാൽപ്പത്തി നാല്പത് നാല്പത്തി"),
                (50.0, "അമ്പത് അമ്പത്തി അൻപത് അൻപത്തി"), (60.0, "അറുപത് അറുപത്തി"), (70.0, "എഴുപത് എഴുപത്തി"), (80.0, "എൺപത് എൺപത്തി എണ്പത്"),
                (90.0, "തൊണ്ണൂറ് തൊണ്ണൂറ്റി"), (200.0, "ഇരുന്നൂറ് ഇരുനൂറ് ഇരുന്നൂറ്റി"), (300.0, "മുന്നൂറ് മുന്നൂറ്റി"), (400.0, "നാനൂറ് നാന്നൂറ് നാനൂറ്റി"),
                (500.0, "അഞ്ഞൂറ് അഞ്ഞൂറ്റി അഞ്ചൂറ്"), (600.0, "അറുനൂറ് അറുന്നൂറ്"), (700.0, "എഴുനൂറ് എഴുന്നൂറ്"), (800.0, "എണ്ണൂറ് എണ്ണൂറ്റി"),
                (900.0, "തൊള്ളായിരം"),
            ],
            hundred: "നൂറ് നൂറ്റി", thousand: "ആയിരം ആയിരത്തി", shifts: &[],
            rupees: "രൂപ രൂപയ്ക്ക് രൂപക്ക് രൂപയാണ്",
            endings: &["inu", "nu", "in"],
        },
        Lang::Hi => Words {
            count: "एक दो तीन चार पाँच/पांच छः/छह/छे/छै/छ सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह/अट्ठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस/उन्तीस तीस इकतीस बत्तीस तेतीस/तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस/उनचालीस चालीस इकतालीस बयालीस तैंतालीस/तैतालीस चौंतालीस/चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन/तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ/तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी/उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी/सतासी अट्ठासी/अठासी नवासी नब्बे/नब्बै इक्यानवे/इक्यानबे बानवे/बानबे तिरानवे/तिरानबे चौरानवे/चौरानबे पंचानवे/पचानवे/पंचानबे छियानवे/छियानबे सत्तानवे/सत्तानबे अट्ठानवे/अट्ठानबे निन्यानवे/निन्यानबे",
            more: &[(1.5, "डेढ़ डेढ"), (2.5, "ढाई ढ़ाई अढ़ाई")],
            hundred: "सौ", thousand: "हज़ार हजार",
            shifts: &[(0.5, "साढ़े साढे"), (0.25, "सवा"), (-0.25, "पौने पौन")],
            rupees: "रुपये रुपए रुपया रुपयों रुपै रूपये रूपए रुपय रु",
            endings: &[],
        },
        Lang::Mr => Words {
            count: "एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा तेरा चौदा पंधरा सोळा सतरा अठरा एकोणीस वीस एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहेतीस/तेहतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस एकेचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस/शेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास एक्कावन्न बावन्न त्रेपन्न चौपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ एकसष्ट बासष्ट त्रेसष्ट चौसष्ट पासष्ट सहासष्ट सदुसष्ट अडुसष्ट एकोणसत्तर सत्तर एकाहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्व्याण्णव",
            more: &[(1.5, "दीड"), (2.5, "अडीच"), (200.0, "दोनशे")],
            hundred: "शे शंभर शंभरला", thousand: "हजार",
            shifts: &[(0.5, "साडे"), (0.25, "सव्वा"), (-0.25, "पावणे पाऊण")],
            rupees: "रुपये रुपयांना रुपयाला रुपया रुपयांत रुपयात रुपए रु",
            endings: &["la", "t", "at"],
        },
        Lang::Bn => Words {
            count: "এক দুই/দু তিন চার পাঁচ ছয়/ছ সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ/চোদ্দ পনেরো ষোল/ষোলো সতেরো আঠারো উনিশ বিশ/কুড়ি একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আঠাশ উনত্রিশ ত্রিশ/তিরিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ উনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ/উনপঞ্চাশ পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন উনষাট ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি উনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর উনআশি আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি অষ্টআশি/আটাশি উননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই",
            more: &[(1.5, "দেড়"), (2.5, "আড়াই")],
            hundred: "শ শো একশো একশ", thousand: "হাজার",
            shifts: &[(0.5, "সাড়ে"), (0.25, "সোয়া"), (-0.25, "পৌনে")],
            rupees: "টাকা টাকায় টাকার টাকাতে",
            endings: &["te", "y", "ta"],
        },
        Lang::Gu => Words {
            count: "એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર/સતર અઢાર ઓગણીસ વીસ એકવીસ બાવીસ ત્રેવીસ/તેવીસ ચોવીસ પચ્ચીસ/પચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ બત્રીસ તેત્રીસ ચોત્રીસ પાંત્રીસ છત્રીસ સાડત્રીસ આડત્રીસ ઓગણચાલીસ ચાલીસ એકતાલીસ બેંતાલીસ તેતાલીસ ચુમાલીસ/ચુંમાલીસ પિસ્તાલીસ છેતાલીસ સુડતાલીસ અડતાલીસ ઓગણપચાસ પચાસ એકાવન બાવન ત્રેપન ચોપન પંચાવન છપ્પન સત્તાવન અઠ્ઠાવન ઓગણસાઠ/ઓગણસાઈઠ સાઠ/સાઈઠ એકસઠ બાસઠ ત્રેસઠ ચોસઠ પાંસઠ છાસઠ સડસઠ અડસઠ અગણોસિત્તેર/ઓગણોસિત્તેર સિત્તેર એકોતેર બોતેર તોતેર ચુમોતેર પંચોતેર છોતેર સિત્યોતેર ઈઠ્યોતેર ઓગણાએંસી/ઓગણએંસી એંસી/એંશી એક્યાસી બ્યાસી ત્યાસી ચોર્યાસી પંચાસી છ્યાસી સત્યાસી અઠ્યાસી નેવ્યાસી નેવું એકાણું બાણું ત્રાણું ચોરાણું પંચાણું છન્નું સત્તાણું અઠ્ઠાણું નવ્વાણું",
            more: &[(1.5, "દોઢ"), (2.5, "અઢી"), (200.0, "બસો")],
            hundred: "સો", thousand: "હજાર",
            shifts: &[(0.5, "સાડા"), (0.25, "સવા"), (-0.25, "પોણા પોણો")],
            rupees: "રૂપિયા રૂપિયામાં રૂપિયાના રૂપિયો રુપિયા રૂ",
            endings: &["ma", "na", "nu"],
        },
        Lang::Pa => Words {
            count: "ਇੱਕ/ਇਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ/ਨੌ ਦਸ ਗਿਆਰਾਂ ਬਾਰਾਂ ਤੇਰਾਂ ਚੌਦਾਂ ਪੰਦਰਾਂ ਸੋਲਾਂ/ਸੋਲਾ ਸਤਾਰਾਂ ਅਠਾਰਾਂ ਉੱਨੀ ਵੀਹ/ਵੀ ਇੱਕੀ ਬਾਈ ਤੇਈ ਚੌਵੀ ਪੱਚੀ/ਪੰਝੀ ਛੱਬੀ ਸਤਾਈ ਅਠਾਈ ਉਨੱਤੀ ਤੀਹ ਇਕੱਤੀ ਬੱਤੀ ਤੇਤੀ ਚੌਂਤੀ ਪੈਂਤੀ ਛੱਤੀ ਸੈਂਤੀ ਅਠੱਤੀ ਉਨਤਾਲੀ ਚਾਲੀ ਇਕਤਾਲੀ ਬਿਆਲੀ ਤਰਤਾਲੀ ਚੁਤਾਲੀ ਪੰਤਾਲੀ/ਪੈਂਤਾਲੀ ਛਿਆਲੀ ਸਨਤਾਲੀ/ਸੰਤਾਲੀ ਅਠਤਾਲੀ ਉਨੰਜਾ ਪੰਜਾਹ ਇਕਵੰਜਾ ਬਵੰਜਾ ਤਰਵੰਜਾ ਚਰਵੰਜਾ/ਚੁਰੰਜਾ ਪਚਵੰਜਾ ਛਪੰਜਾ ਸਤਵੰਜਾ ਅਠਵੰਜਾ ਉਨਾਹਠ ਸੱਠ ਇਕਾਹਠ ਬਾਹਠ ਤਰੇਹਠ ਚੌਂਹਠ ਪੈਂਹਠ ਛਿਆਹਠ ਸਤਾਹਠ ਅਠਾਹਠ ਉਨੱਤਰ ਸੱਤਰ ਇਕੱਤਰ ਬਹੱਤਰ ਤਿਹੱਤਰ ਚੌਹੱਤਰ ਪੰਝੱਤਰ/ਪਚੱਤਰ ਛਿਹੱਤਰ ਸਤੱਤਰ ਅਠੱਤਰ ਉਨਾਸੀ ਅੱਸੀ ਇਕਾਸੀ ਬਿਆਸੀ ਤਰਾਸੀ ਚੌਰਾਸੀ ਪਚਾਸੀ ਛਿਆਸੀ ਸਤਾਸੀ ਅਠਾਸੀ ਉਨਾਨਵੇਂ/ਨਵਾਸੀ ਨੱਬੇ ਇਕਾਨਵੇਂ ਬਾਨਵੇਂ ਤਰਾਨਵੇਂ ਚੌਰਾਨਵੇਂ ਪਚਾਨਵੇਂ/ਪੰਚਾਨਵੇਂ ਛਿਆਨਵੇਂ ਸਤਾਨਵੇਂ ਅਠਾਨਵੇਂ ਨੜਿੰਨਵੇਂ/ਨਿੰਨਾਨਵੇਂ",
            more: &[(1.5, "ਡੇਢ ਡੇੜ੍ਹ"), (2.5, "ਢਾਈ")],
            hundred: "ਸੌ", thousand: "ਹਜ਼ਾਰ ਹਜਾਰ",
            shifts: &[(0.5, "ਸਾਢੇ ਸਾੜ੍ਹੇ"), (0.25, "ਸਵਾ"), (-0.25, "ਪੌਣੇ ਪੌਣਾ")],
            rupees: "ਰੁਪਏ ਰੁਪਈਏ ਰੁਪਿਆ ਰੁਪਈਆ ਰੁਪਿਆਂ ਰੁ",
            endings: &[],
        },
        Lang::Od => Words {
            count: "ଏକ ଦୁଇ/ଦି ତିନି/ତିନ ଚାରି/ଚାର ପାଞ୍ଚ ଛଅ ସାତ ଆଠ ନଅ ଦଶ ଏଗାର ବାର ତେର ଚଉଦ ପନ୍ଦର ଷୋହଳ/ସୋହର ସତର ଅଠର ଉଣେଇଶ/ଊଣେଇଶ କୋଡ଼ିଏ ଏକୋଇଶ ବାଇଶ ତେଇଶ ଚବିଶ ପଚିଶ ଛବିଶ ସତାଇଶ ଅଠାଇଶ ଅଣତିରିଶ ତିରିଶ ଏକତିରିଶ ବତିଶ ତେତିଶ ଚଉତିରିଶ ପଞ୍ଚତିରିଶ/ପଇଁତିରିଶ ଛତିଶ ସଇଁତିରିଶ ଅଠତିରିଶ ଅଣଚାଳିଶ ଚାଳିଶ ଏକଚାଳିଶ ବୟାଳିଶ ତେୟାଳିଶ/ତେୟାଲିସ୍ ଚଉରାଳିଶ ପଇଁଚାଳିଶ ଛୟାଳିଶ ସତଚାଳିଶ ଅଠଚାଳିଶ ଅଣଚାଶ ପଚାଶ ଏକାବନ ବାଉନ ତେପନ ଚଉବନ ପଞ୍ଚାବନ ଛପନ ସତାବନ ଅଠାବନ ଅଣଷଠି ଷାଠିଏ/ଷାଠିଏ ଏକଷଠି ବାଷଠି ତେଷଠି ଚଉଷଠି ପଞ୍ଚଷଠି ଛଅଷଠି ସତଷଠି ଅଠଷଠି ଅଣସ୍ତରି ସତୁରି ଏକସ୍ତରି ବାସ୍ତରି ତେସ୍ତରି ଚଉସ୍ତରି ପଞ୍ଚସ୍ତରି ଛଅସ୍ତରି ସତସ୍ତରି ଅଠସ୍ତରି ଅଣାଅଶୀ ଅଶୀ ଏକାଅଶୀ ବୟାଅଶୀ ତେୟାଅଶୀ ଚଉରାଅଶୀ ପଞ୍ଚାଅଶୀ ଛୟାଅଶୀ ସତାଅଶୀ ଅଠାଅଶୀ ଅଣାନବେ ନବେ ଏକାନବେ ବୟାନବେ ତେୟାନବେ ଚଉରାନବେ ପଞ୍ଚାନବେ ଛୟାନବେ ସତାନବେ ଅଠାନବେ ଅନେଶୋତ",
            more: &[(1.5, "ଦେଢ଼ ଡେଢ଼"), (2.5, "ଅଢ଼େଇ ଅଢ଼ାଇ")],
            hundred: "ଶହ ଶହେ ଶ", thousand: "ହଜାର ହଜାରେ",
            shifts: &[(0.5, "ସାଢ଼େ"), (0.25, "ସୱା"), (-0.25, "ପଉଣେ")],
            rupees: "ଟଙ୍କା ଟଙ୍କାରେ ଟଙ୍କାର ଟଙ୍କାକୁ",
            endings: &["re", "ra", "ku"],
        },
        // No number words yet for the twelve languages at the end: digits work, words do not.
        Lang::En | Lang::Ne | Lang::Kok | Lang::Mai | Lang::Doi | Lang::Brx | Lang::Sa | Lang::As | Lang::Sd | Lang::Sat | Lang::Mni | Lang::Ur | Lang::Ks => Words { count: "", more: &[], hundred: "", thousand: "", shifts: &[], rupees: "", endings: &[] },
    }
}
