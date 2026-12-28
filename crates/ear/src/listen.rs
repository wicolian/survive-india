//! The method: which listens to run, and what their answers mean together.

use crate::compare::{compare, compare_seams, Comparison};
use crate::known::known;
use crate::prices::{english_number_word, english_numbers, holds_number_word, rupees, values};
use crate::rivals::rivals;
use crate::script::{group, read, words, Akshara, Class};
use crate::settings::settings;
use crate::sound::{shares, ends_as_next_starts, slides_in, starts_with_stop, starts_with_vowel};
use crate::*;

/// Words of a line that the ear follows. Speech-to-text takes 30 seconds at
/// most, and nobody says more words than this in that time.
const MOST_WORDS: usize = 80;
/// Seconds added at both ends of a cut.
const PADDING: f32 = 0.06;
/// Listen 0 is the whole line. After it, `ROUND + i` belongs to word `i`.
/// Round 1: word `i` with the word after it, one listen for two words. To hear each
/// word with both of its neighbours takes twice as many and finds hardly more
/// (`lab/bench/fewer.py`).
const TWO_WORDS: u32 = 1;
/// Round 2, only for a word in doubt: the word alone, written in two ways.
const ALONE: u32 = 101;
const ALONE_PLAIN: u32 = 201;
/// Round 2, for a word with a known near word: alone once more, cut without padding.
const ALONE_TIGHT: u32 = 301;
/// Two words with a longer silence between them are not cut together.
const LONGEST_GAP: f32 = 0.8;
/// Two words closer than this are said in one go.
const NO_PAUSE: f32 = 0.12;
/// Listens that must tell the same story before a word is called a slip.
const AGREE: usize = 3;
/// Listens that say the word was right settle it, when there is no slip.
const ENOUGH_RIGHT: usize = 2;
/// Aksharas in a short word. A longer word has more room for another spelling, so
/// there not one listen may take the side of the speaker.
const SHORT: usize = 3;

/// Reads a line before any audio exists: its words, and the near words of each.
pub fn plan(meant: &str, lang: Lang) -> Plan {
    let words = words(meant, lang)
        .into_iter()
        .take(MOST_WORDS)
        .map(|w| PlanWord { rivals: rivals(&w, lang), meant: w })
        .collect();
    Plan { lang, meant: meant.trim().to_string(), words }
}

/// Words `from..to` of the line say one number in English. Nobody is taught how to say "fifty", and speech-to-text writes it
/// in many ways ("150", "one fifty", "ಒನ್ ಫಿಫ್ಟಿ"), so such a word is never a slip: it was heard, or it is in doubt.
#[derive(Clone, Copy)]
struct English {
    from: usize,
    to: usize,
    value: u32,
}

/// For each word of the line: the English number that it belongs to.
fn english(plan: &Plan) -> Vec<Option<English>> {
    let mut out = vec![None; plan.words.len()];
    let mut starts = vec![];
    let mut line = String::new();
    for w in &plan.words {
        starts.push(line.len());
        line.push_str(&w.meant);
        line.push(' ');
    }
    for n in english_numbers(&line, plan.lang) {
        let from = starts.partition_point(|s| *s <= n.start) - 1;
        let to = starts.partition_point(|s| *s < n.end);
        out[from..to].fill(Some(English { from, to, value: n.value }));
    }
    // The player can say one word of the line again, and then "one" stands alone. In the south no word sounds like it.
    if let ([word], None) = (&plan.words[..], out.first().copied().flatten()) {
        let value = Some(&word.meant).filter(|w| crate::sound::is_dravidian(plan.lang) && english_number_word(w, plan.lang).is_some());
        out[0] = value.and_then(|w| rupees(w, plan.lang)).map(|value| English { from: 0, to: 1, value });
    }
    out
}

/// Each word of the plan that is part of a number said in English, as a person writes it in Latin letters: "one", "fifty".
/// `None` for every other word.
pub fn number_words(plan: &Plan) -> Vec<Option<String>> {
    plan.words.iter().zip(english(plan)).map(|(w, e)| e.and_then(|_| english_number_word(&w.meant, plan.lang))).collect()
}

/// Does this text hold the English number, or at least this word of it?
fn says_number(e: &English, word: &str, text: &str, lang: Lang) -> bool {
    values(text, lang).contains(&e.value) || holds_number_word(text, word, lang)
}

/// The listens to run now, from the answers so far. An empty list means done.
///
/// A span can end a little after the end of the clip: the caller cuts it there.
/// A listen that failed counts as heard with an empty text. Give it back that
/// way, or the ear asks for it again.
pub fn next(plan: &Plan, heard: &[ProbeResult]) -> Vec<Probe> {
    to_run(plan, heard, false)
}

/// The same as [`next`], and each word with a known near word (village and
/// lizard) is also heard alone, from the start.
///
/// A neighbour can hide a slip: "namma halli", our lizard, comes back as "namma
/// haLLi", our village, because people say the second one. This takes one more
/// listen for each such word. Use it when a missed slip is worse than a listen.
pub fn next_careful(plan: &Plan, heard: &[ProbeResult]) -> Vec<Probe> {
    to_run(plan, heard, true)
}

fn to_run(plan: &Plan, heard: &[ProbeResult], careful: bool) -> Vec<Probe> {
    if plan.words.is_empty() {
        return vec![];
    }
    let Some(whole) = heard.iter().find(|r| r.id == 0) else {
        return vec![Probe { id: 0, span: None, mode: Mode::Transcribe, keyterms: vec![], times: true }];
    };
    let Located { words: found, english, .. } = locate(plan, whole);
    let probe = |id: u32, part: (f32, f32), mode: Mode| Probe {
        id,
        span: Some(cut(id, part)),
        mode,
        keyterms: vec![],
        times: false,
    };
    let asked = |round: u32| heard.iter().any(|r| (round..round + 100).contains(&r.id));
    if !asked(TWO_WORDS) {
        let mut two = windows(plan, &found);
        // The whole line has the English number right: a closer listen to it has nothing to find.
        let clear = |i: usize| found.get(i).zip(english.get(i)).is_some_and(|(f, e)| e.is_some() && f.listen.as_ref().is_some_and(|l| l.with.same()));
        for i in 0..two.len() {
            if clear(i) && (two[i] == found[i].span || clear(i + 1)) {
                two[i] = None;
            }
        }
        let alone = (0..).zip(plan.words.iter().zip(&found)).filter_map(|(i, (word, f))| {
            let already = two[i as usize] == f.span;
            let careful = careful && english[i as usize].is_none();
            (careful && !already && known(&word.meant, plan.lang).into_iter().any(|near| hides(&word.meant, near, plan.lang))).then_some(probe(ALONE + i, f.span?, Mode::Verbatim))
        });
        let alone: Vec<Probe> = alone.collect();
        return (TWO_WORDS..).zip(two).filter_map(|(id, span)| Some(probe(id, span?, Mode::Verbatim))).chain(alone).collect();
    }
    if asked(ALONE_PLAIN) {
        return vec![];
    }
    (0..)
        .zip(plan.words.iter().zip(&found))
        .filter(|(i, _)| english[*i as usize].is_none())
        .filter(|(i, (word, f))| in_doubt(f, &cuts_of(plan, *i, word, heard, None)))
        .filter_map(|(i, (_, f))| Some((i, f.span?)))
        .flat_map(|(i, span)| {
            let second = if heard.iter().any(|r| r.id == ALONE + i) { ALONE_TIGHT } else { ALONE };
            [probe(second + i, span, Mode::Verbatim), probe(ALONE_PLAIN + i, span, Mode::Transcribe)]
        })
        .collect()
}

/// Where listen `id` cuts the clip, for a part that holds its words.
fn cut(id: u32, (start, end): (f32, f32)) -> (f32, f32) {
    if id >= ALONE_TIGHT { (start, end) } else { ((start - PADDING).max(0.0), end + PADDING) }
}

/// The part of the clip for each listen of round 1, at the first word that it
/// holds. A word that has no neighbour close by, or a neighbour that sounds like
/// it, is cut alone.
fn windows(plan: &Plan, found: &[Found]) -> Vec<Option<(f32, f32)>> {
    let n = found.len();
    let together = |i: usize| -> Option<(f32, f32)> {
        let (a, b) = (found.get(i)?.span?, found.get(i + 1)?.span?);
        let alike = compare(&plan.words[i].meant, &plan.words[i + 1].meant, plan.lang).distance < 0.4;
        (b.0 - a.1 < LONGEST_GAP && b.1 > a.0 && !alike).then_some((a.0, b.1))
    };
    let mut spans = vec![None; n];
    let mut i = 0;
    while i < n {
        if let Some(span) = together(i) {
            spans[i] = Some(span);
            i += 2;
        } else {
            // The last word of an odd line shares a listen with the word before it.
            match i.checked_sub(1).and_then(|b| Some((b, together(b)?))) {
                Some((b, span)) => spans[b] = Some(span),
                None => spans[i] = found[i].span,
            }
            i += 1;
        }
    }
    spans
}

/// Does this listen hold word `i`? Not the first one, which holds all words.
fn about(i: u32, id: u32) -> bool {
    [TWO_WORDS + i, ALONE + i, ALONE_PLAIN + i, ALONE_TIGHT + i].contains(&id) || i > 0 && id == TWO_WORDS + i - 1
}

/// What all listens but the first gave for word `i`, with their ids.
fn cuts_of(plan: &Plan, i: u32, word: &PlanWord, heard: &[ProbeResult], number: Option<English>) -> Vec<(u32, WordHeard)> {
    if let Some(e) = number {
        let right = |t: &str| says_number(&e, &word.meant, t, plan.lang).then(|| WordHeard { text: word.meant.clone(), with: Comparison::same_as_meant() });
        return heard.iter().filter(|r| about(i, r.id)).filter_map(|r| Some((r.id, right(&r.text).or_else(|| hear_word(&word.meant, &r.text, plan.lang))?))).collect();
    }
    let listens: Vec<_> = heard.iter().filter(|r| about(i, r.id)).map(|r| (r, hear_word(&word.meant, &r.text, plan.lang))).collect();
    // "2" is another way to write "do". When one listen wrote the near word and another
    // one its number in digits, both heard the same word.
    let in_digits = |text: &str| {
        let written = words(text, plan.lang);
        let [number] = &written[..] else { return None };
        listens.iter().filter_map(|(_, l)| l.as_ref()).find(|l| l.with.near() && same_number(&[&l.text], &[number], plan.lang) == Some(true))
    };
    listens.iter().filter_map(|(r, l)| Some((r.id, l.as_ref().or_else(|| in_digits(&r.text))?.clone()))).collect()
}

/// The word that the speaker said in place of `word`, when it is a known near word.
///
/// Three listens must write it, as for each slip. But here only a listen to the word
/// alone can take the side of the speaker. The others hold a neighbour, and speech to
/// text repairs a known word to the one that makes sense next to it. It repairs a small
/// change only. When the near word is far away in sound, a listen with a neighbour that
/// heard the right word takes the side of the speaker too.
///
/// When the next word starts with a vowel, the last vowel melts into it, for a right speaker
/// too: "veelai irukku" (there is work) sounds like "veeli irukku" (there is a fence), and so do
/// all cuts of the word alone, because they end at that place. There the last vowel needs a
/// witness: the whole line, or the listen with the word before, wrote the near word too.
fn said_known(plan: &Plan, i: u32, word: &PlanWord, found: &Found, heard: &[ProbeResult], runs_on: bool) -> Option<WordHeard> {
    let cuts = cuts_of(plan, i, word, heard, None);
    let listens = |alone: bool| cuts.iter().filter(move |(id, _)| (*id >= ALONE) == alone).map(|(_, l)| l.clone());
    if listens(true).any(|l| l.with.same()) {
        return None;
    }
    // Where a cut runs on into the next word, the last vowel is forgiven, so "saalu" can pass for
    // "saala" there. Such a listen wrote the near word: it does not clear the speaker.
    let clears = |near: &str| listens(false).any(|l| l.with.same() && !compare(near, &l.text, plan.lang).same());
    known(&word.meant, plan.lang).into_iter().filter(|near| hides(&word.meant, near, plan.lang) || !clears(near)).find_map(|near| {
        let wrote = |l: &WordHeard| l.with.near() && compare(near, &l.text, plan.lang).same();
        let alone: Vec<WordHeard> = listens(true).filter(|l| wrote(l)).collect();
        let melts = runs_on && last_vowel_only(&word.meant, near, plan.lang);
        let beside = cuts.iter().filter(|(id, _)| *id < ALONE && !(melts && *id == TWO_WORDS + i)).map(|(_, l)| l);
        let others = beside.chain(&found.listen).filter(|l| wrote(l)).count();
        (alone.len() >= 2 && alone.len() + others >= AGREE && (!melts || others > 0)).then(|| alone[0].clone())
    })
}

/// The last consonant of the heard word is the first one of the next word, and nothing else differs. "aNNa, nuura" (brother,
/// hundred) said in one go: the tongue is on its way to the n of "nuura", and each cut writes "anna" (cooked rice). So when the
/// whole line has the word right, the ear asks for it once more and blames nobody.
fn takes_the_next_sound(meant: &str, heard: &str, next: &str, lang: Lang) -> bool {
    let differs = compare(meant, heard, lang).differences;
    let last = group(meant, lang).len().saturating_sub(1) as u32;
    let one_place = matches!(&differs[..], [d] if d.at == last && d.kind == SlipKind::Retroflex);
    one_place && ends_as_next_starts(heard, next, lang)
}

/// The two words differ in the last vowel and in nothing else.
fn last_vowel_only(meant: &str, near: &str, lang: Lang) -> bool {
    let last = group(meant, lang).len().saturating_sub(1) as u32;
    let differs = compare(meant, near, lang).differences;
    !differs.is_empty() && differs.iter().all(|d| d.at == last && matches!(d.kind, SlipKind::Vowel | SlipKind::Length))
}

fn in_doubt(found: &Found, cuts: &[(u32, WordHeard)]) -> bool {
    cuts.is_empty() || !cuts.iter().all(|(_, c)| c.with.same()) || found.listen.as_ref().is_some_and(|w| w.with.near())
}

/// Joins all answers into "meant against heard".
pub fn report(plan: &Plan, heard: &[ProbeResult]) -> Report {
    report_with_lost(plan, heard, &[])
}

/// The same, when some listens failed. `lost` holds their ids. Give them in
/// `heard` too, with an empty text.
///
/// A word that lost all of its close listens is in doubt. The whole line alone
/// hides slips, so it cannot clear the word, and it must not blame either.
pub fn report_with_lost(plan: &Plan, heard: &[ProbeResult], lost: &[u32]) -> Report {
    let empty = ProbeResult { id: 0, text: String::new(), words: vec![] };
    let whole = heard.iter().find(|r| r.id == 0).unwrap_or(&empty);
    let Located { words: found, added, english } = locate(plan, whole);
    let two = windows(plan, &found);
    // A listen of round 1 can hold one word only, when there is a pause around it.
    let beside = |id: u32| id < ALONE && id.checked_sub(TWO_WORDS).is_some_and(|w| two[w as usize] != found[w as usize].span);
    let mut reports = vec![];
    for (i, (word, f)) in plan.words.iter().zip(&found).enumerate() {
        let number = english[i];
        let i = i as u32;
        let mut cuts = cuts_of(plan, i, word, heard, number);
        let asked = heard.iter().any(|r| about(i, r.id));
        let lost = cuts.is_empty() && lost.iter().any(|id| about(i, *id));
        if number.is_some() {
            // Only a listen that heard the number counts. No other one is held against the speaker.
            cuts.retain(|(_, l)| l.with.same());
            let clear = f.listen.as_ref().is_some_and(|l| l.with.same());
            reports.push(judge(word, f, &cuts, true, lost && !clear, None, plan.lang));
            continue;
        }
        // Said without a pause, and the next word starts with a vowel.
        let after = i as usize + 1;
        let close = f.span.zip(found.get(after).and_then(|n| n.span)).is_some_and(|(a, b)| b.0 - a.1 < LONGEST_GAP);
        let runs_on = close && starts_with_vowel(&plan.words[after].meant, plan.lang);
        let known = said_known(plan, i, word, f, heard, runs_on);
        let mut done = judge(word, f, &cuts, asked, lost, known.as_ref(), plan.lang);
        if done.verdict == Verdict::Slip {
            let others = cuts.iter().filter(|(id, _)| beside(*id)).map(|(_, l)| l).chain(&f.listen);
            let shown = others.into_iter().any(|l| compare(&done.heard, &l.text, plan.lang).same());
            // "ki" said fast is "ke" for every close listen, and the person said it right.
            let tiny = settings(plan.lang).judge_tiny_words && group(&word.meant, plan.lang).len() == 1;
            let only_a_question = tiny && f.listen.as_ref().is_some_and(|l| l.with.same());
            let borrowed = f.listen.as_ref().is_some_and(|l| l.with.same())
                && f.span.zip(found.get(after).and_then(|n| n.span)).is_some_and(|(a, b)| b.0 - a.1 < NO_PAUSE)
                && takes_the_next_sound(&word.meant, &done.heard, &plan.words[after].meant, plan.lang);
            done.proof = Some(if shown && !only_a_question && !borrowed { Proof::Together } else { Proof::Alone });
        }
        reports.push(done);
    }
    Report {
        lang: plan.lang,
        meant: plan.meant.clone(),
        heard: whole.text.trim().to_string(),
        score: score(&reports),
        reading: reading(&reports, added),
        measured: plan.lang.measured(),
        words: reports,
    }
}

/// The same report after a verdict changed: its score and its marks are counted again.
pub(crate) fn marks_again(report: Report) -> Report {
    Report { score: score(&report.words), reading: reading(&report.words, report.reading.added), ..report }
}

fn reading(words: &[WordReport], added: Vec<AddedWord>) -> Reading {
    let with = |v: Verdict| (0..).zip(words).filter(|(_, w)| w.verdict == v).map(|(i, _)| i).collect::<Vec<u32>>();
    let (in_doubt, skipped, changed) = (with(Verdict::Unsure), with(Verdict::Missing), with(Verdict::Slip));
    let correct = (words.len() - skipped.len() - changed.len()) as u32;
    let times = || words.iter().map(|w| (w.start, w.end)).chain(added.iter().map(|w| (w.start, w.end))).filter(|t| t.1 > t.0);
    let first = times().map(|t| t.0).fold(f32::MAX, f32::min);
    let last = times().map(|t| t.1).fold(0.0, f32::max);
    let seconds = (last - first).max(0.0);
    let correct_per_minute = if seconds > 0.0 { (correct as f32 * 60.0 / seconds).round() as u32 } else { 0 };
    Reading { correct, in_doubt, skipped, changed, added, seconds, correct_per_minute }
}

/// What one listen gave for one word.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct WordHeard {
    /// The part of the answer that stands for the word.
    pub text: String,
    /// How it compares with the meant word.
    pub with: Comparison,
}

fn judge(word: &PlanWord, found: &Found, cuts: &[(u32, WordHeard)], asked: bool, lost: bool, known: Option<&WordHeard>, lang: Lang) -> WordReport {
    let whole = found.listen.as_ref();
    let same = |l: &&WordHeard| l.with.same();
    let near = |l: &&WordHeard| l.with.near();
    let right = cuts.iter().map(|(_, l)| l).filter(same).count();
    // The tight cut is nearly the same sound as the first cut of the word alone. A sound
    // that came in from the word before is in both. So when both wrote the same word,
    // that is one opinion and not two. A known near word has its own rule, `said_known`.
    let first = cuts.iter().find(|(id, _)| (ALONE..ALONE_PLAIN).contains(id)).map(|(_, l)| l);
    let again = |id: u32, l: &WordHeard| id >= ALONE_TIGHT && first.is_some_and(|f| compare(&f.text, &l.text, lang).same());
    let votes = || cuts.iter().filter(|(id, l)| !again(*id, l)).map(|(_, l)| l);
    // The near word that most listens wrote. The whole line has a vote here: it
    // hides slips, but it does not make them up.
    let stories: Vec<&WordHeard> = votes().chain(whole).filter(near).collect();
    let agree = |a: &WordHeard| stories.iter().filter(|b| compare(&a.text, &b.text, lang).same()).count();
    let story = stories.iter().map(|s| (agree(s), *s)).reduce(|a, b| if b.0 > a.0 { b } else { a });
    let against = if group(&word.meant, lang).len() <= SHORT { 1 } else { 0 };
    // Another word altogether: the whole line wrote it, and so did the listens.
    let other = whole.filter(|w| {
        w.with.distance >= 0.5 && right == 0 && votes().filter(|c| compare(&w.text, &c.text, lang).same()).count() >= 2
    });
    let (verdict, by) = match (whole, story) {
        _ if lost => (Verdict::Unsure, whole),
        _ if known.is_some() => (Verdict::Slip, known),
        (None, _) if cuts.is_empty() => (Verdict::Missing, None),
        (Some(w), _) if cuts.is_empty() && w.with.same() => (Verdict::Ok, Some(w)),
        // The caller stopped after the first listen. Then the line is all there is.
        (Some(w), _) if !asked && w.with.near() => (Verdict::Slip, Some(w)),
        (_, Some((n, s))) if n >= AGREE && right <= against && to_blame(&word.meant, s, lang) => (Verdict::Slip, Some(s)),
        _ if other.is_some() => (Verdict::Slip, other),
        (_, None) if right > 0 => (Verdict::Ok, None),
        // The listens are split: only two wrote the right word, and as many wrote one and the same likely slip.
        // Nobody can tell which side is right, so this must not pass as "understood".
        (_, Some((n, s))) if n >= right && right == ENOUGH_RIGHT && to_blame(&word.meant, s, lang) => (Verdict::Unsure, Some(s)),
        _ if right >= ENOUGH_RIGHT => (Verdict::Ok, None),
        (_, Some((_, s))) => (Verdict::Unsure, Some(s)),
        _ => (Verdict::Unsure, cuts.first().map(|(_, l)| l).or(whole)),
    };
    let slip = match (verdict, by) {
        (Verdict::Slip, Some(l)) => l.with.slip().map(|(kind, at)| Slip {
            kind,
            at,
            rival: word.rivals.iter().any(|r| compare(&r.text, &l.text, lang).same()),
        }),
        _ => None,
    };
    let (start, end) = found.span.unwrap_or((0.0, 0.0));
    let mut done = 0.0;
    let mut until = |share: f32| {
        done += share;
        start + (end - start) * done.min(1.0)
    };
    let mut from = start;
    let aksharas = group(&word.meant, lang)
        .into_iter()
        .zip(shares(&word.meant, lang))
        .enumerate()
        .map(|(i, (a, share))| AksharaReport {
            text: a.text,
            start: from,
            end: {
                from = until(share);
                from
            },
            ok: match (&slip, verdict) {
                (Some(s), _) => !s.at.contains(&(i as u32)),
                (None, v) => v != Verdict::Missing,
            },
        })
        .collect();
    WordReport {
        meant: word.meant.clone(),
        heard: match (verdict, by) {
            (Verdict::Ok, _) => word.meant.clone(),
            (_, Some(l)) => l.text.clone(),
            _ => String::new(),
        },
        verdict,
        start,
        end,
        slip,
        proof: None,
        aksharas,
    }
}

/// Can a neighbour hide `near`, a known near word of `meant`? Speech-to-text repairs a
/// small change. A big one, "kaaka" and "kaaki", shows in the line, so the word is in
/// doubt and gets its listens without this.
fn hides(meant: &str, near: &str, lang: Lang) -> bool {
    to_blame(meant, &WordHeard { text: near.into(), with: compare(meant, near, lang) }, lang)
}

/// Only a change that a learner makes is held against the speaker: one feature of a
/// sound is off. Other small changes happen too, but they come from spelling, from
/// the cut, or from the listener. Those are "not sure".
fn to_blame(meant: &str, heard: &WordHeard, lang: Lang) -> bool {
    let aksharas = group(meant, lang);
    let last = aksharas.len().saturating_sub(1) as u32;
    let tiny = aksharas.len() == 1 && settings(lang).judge_tiny_words;
    let borrowed = borrowed(&aksharas, lang);
    heard.with.near()
        && !slides_in(meant, &heard.text, lang)
        && heard.with.differences.iter().all(|d| match d.kind {
            SlipKind::Double | SlipKind::Length => !borrowed,
            // "biiga" for "beega". The last vowel of a word is grammar, and long
            // words have many spellings.
            SlipKind::Vowel => d.cost <= 0.35 || d.cost <= 0.5 && (d.at != last || tiny) && aksharas.len() <= SHORT,
            SlipKind::Other => d.cost <= 0.35,
            _ => d.cost <= 0.5,
        })
}

/// Words from English and other languages. Nobody agrees on their long and double
/// sounds: "Tenis" and "Tennis", "Shangaay" and "Shaangaay".
fn borrowed(word: &[Akshara], lang: Lang) -> bool {
    let has = |offs: &[u8]| word.iter().flat_map(|a| &a.letters).any(|l| offs.contains(&l.off));
    // The vowels of "doctor" and "bat" have signs of their own in most scripts.
    let english_vowel = matches!(lang, Lang::Hi | Lang::Mr | Lang::Gu | Lang::Ne | Lang::Kok | Lang::Mai | Lang::Doi | Lang::Brx | Lang::Sd) && has(&[0x0D, 0x11, 0x45, 0x49]);
    // Kannada and Telugu words end in a vowel.
    let bare_end = matches!(lang, Lang::Kn | Lang::Te) && word.last().is_some_and(|a| a.letters.last().is_some_and(|l| l.class == Class::Virama));
    // Tamil has letters that only such words use: j, sh, s, h.
    let grantha = lang == Lang::Ta && has(&[0x1C, 0x36, 0x37, 0x38, 0x39]);
    english_vowel || bare_end || grantha
}

/// The share of aksharas heard as meant. Words in doubt do not count at all, so
/// they neither help nor harm. When every word is in doubt the score is 50.
fn score(words: &[WordReport]) -> u8 {
    let (mut good, mut all) = (0usize, 0usize);
    for w in words.iter().filter(|w| w.verdict != Verdict::Unsure) {
        all += w.aksharas.len();
        good += w.aksharas.iter().filter(|a| a.ok).count();
    }
    match (all, words.is_empty()) {
        (0, true) => 0,
        (0, false) => 50,
        _ => (good * 100 / all) as u8,
    }
}

/// Reads the answer of a listen to one word.
///
/// A cut can hold a piece of the word before or after it. So the run of heard
/// words that is closest to the meant word counts, and one extra akshara at
/// either end is taken off when that makes the match better. `None`: silence.
pub fn hear_word(meant: &str, heard: &str, lang: Lang) -> Option<WordHeard> {
    // Taking an akshara off must pay for itself: it could be a real difference.
    const TRIM: f32 = 0.06;
    let tokens = words(heard, lang);
    let mut best: Option<(f32, WordHeard)> = None;
    let size = group(meant, lang).len();
    // Speech-to-text writes some numbers in digits. That is a way of writing, not
    // a way of saying: the same number is right, and another one proves nothing
    // about how this word was said.
    for from in 0..tokens.len().min(6) {
        for to in from + 1..=tokens.len().min(from + MOST_NUMBER_WORDS) {
            let run: Vec<&str> = tokens[from..to].iter().map(String::as_str).collect();
            if same_number(&[meant], &run, lang) == Some(true) {
                return Some(WordHeard { text: run.join(" "), with: Comparison::same_as_meant() });
            }
        }
    }
    let written_apart = |t: &String| has_digit(t) != has_digit(meant);
    // A word that ends in a bare consonant shares an akshara with the word that is
    // joined to it: தமிழ் and நாடு give த, மி, ழ்நா, டு. So look for its letters.
    let bare = |w: &str| w.chars().last().is_some_and(|c| read(c, lang).class == Class::Virama) && group(w, lang).len() > 1;
    let shared = |t: &String| {
        bare(meant) && t.strip_prefix(meant).is_some_and(|after| group(after, lang).len() > 1) || t.strip_suffix(meant).is_some_and(bare)
    };
    if tokens.iter().any(shared) {
        return Some(WordHeard { text: meant.to_string(), with: Comparison::same_as_meant() });
    }
    let mut offer = |text: String, cost: f32, before: bool, after: bool| {
        if text.is_empty() {
            return;
        }
        let with = compare_seams(meant, &text, lang, before, after);
        let rank = with.distance + cost;
        if best.as_ref().is_none_or(|(r, _)| rank < *r) {
            best = Some((rank, WordHeard { text, with }));
        }
    };
    // "Kyuun ke" is two words or one, and in one the nasal vowel is written with an n: کیوں کہ, کیونکہ.
    // A mark that has no sound can stand on the n: کیونْکہ.
    let nasal_seam = |kept: &str, rest: &str| {
        let bare = kept.trim_end_matches(|c| read(c, lang).class == Class::Silent);
        (lang == Lang::Ur && starts_with_stop(rest, lang)).then(|| bare.strip_suffix('ن').map(|k| format!("{k}ں"))).flatten()
    };
    for from in 0..tokens.len().min(6) {
        for to in from + 1..=tokens.len().min(from + 3) {
            if tokens[from..to].iter().any(written_apart) {
                continue;
            }
            let text = tokens[from..to].concat();
            let parts = group(&text, lang);
            let n = parts.len();
            // Only a longer word can hold a piece of its neighbour.
            if n > size && n <= size + 3 {
                let joined = |r: std::ops::Range<usize>| parts[r].iter().map(|a| a.text.as_str()).collect::<String>();
                if let Some(kept) = nasal_seam(&joined(0..n - 1), &joined(n - 1..n)) {
                    offer(kept, TRIM, false, true);
                }
                offer(joined(0..n - 1), TRIM, false, true);
                offer(joined(1..n), TRIM, true, false);
                if n > size + 1 {
                    offer(joined(0..n - 2), 2.0 * TRIM, false, true);
                }
            }
            // Speech-to-text can join the word with a neighbour. Finding the word
            // inside clears the speaker. A near word in there proves nothing.
            if n > size + 1 && n <= size + LONGEST_NEIGHBOUR {
                let cut = |r: std::ops::Range<usize>| parts[r].iter().map(|a| a.text.as_str()).collect::<String>();
                for (part, before, after) in [(cut(0..size), false, true), (cut(n - size..n), true, false)] {
                    let with = compare_seams(meant, &part, lang, before, after);
                    if with.same() {
                        return Some(WordHeard { text: part, with });
                    }
                }
            }
            offer(text, 0.0, false, false);
        }
    }
    // The word can be hidden in the digits. Then the other words say nothing about it.
    let hidden = tokens.iter().any(written_apart);
    best.map(|(_, w)| w).filter(|w| !hidden || w.with.same() || w.with.near())
}

/// The longest number in words: "two thousand five hundred and sixty".
const MOST_NUMBER_WORDS: usize = 5;

/// Aksharas that a joined neighbour can add.
const LONGEST_NEIGHBOUR: usize = 8;

fn has_digit(word: &str) -> bool {
    word.chars().any(char::is_numeric)
}

/// Compares a number in digits on one side with number words on the other.
/// `None` when that is not what the two sides are.
fn same_number(a: &[&str], b: &[&str], lang: Lang) -> Option<bool> {
    let (digits, spoken) = match (a, b) {
        ([d], w) if has_digit(d) => (*d, w),
        (w, [d]) if has_digit(d) => (*d, w),
        _ => return None,
    };
    if spoken.iter().any(|w| has_digit(w) || rupees(w, lang).is_none()) {
        return None;
    }
    Some(rupees(digits, lang)? == rupees(&spoken.join(" "), lang)?)
}

/// Where a meant word sits in the whole-line answer.
#[derive(Clone, Debug, Default)]
struct Found {
    listen: Option<WordHeard>,
    span: Option<(f32, f32)>,
}

/// What the whole line alone, listen 0, wrote for each word of the plan. That is
/// what a normal ear heard: it hides slips. Show it next to `WordReport::heard`.
/// `None`: nothing in the line can be this word, or a number was written in digits.
pub fn plain_words(plan: &Plan, heard: &[ProbeResult]) -> Vec<Option<String>> {
    let Some(whole) = heard.iter().find(|r| r.id == 0) else {
        return vec![None; plan.words.len()];
    };
    locate(plan, whole).words.into_iter().map(|f| f.listen.map(|l| l.text)).collect()
}

/// For each word of the plan: did the whole line alone, listen 0, write another word in its place? The close listens can still say
/// that the meant word was there. Then the transcript and the verdict tell two stories, and nobody may show both as true.
pub fn written_as_another(plan: &Plan, heard: &[ProbeResult]) -> Vec<bool> {
    let Some(whole) = heard.iter().find(|r| r.id == 0) else {
        return vec![false; plan.words.len()];
    };
    locate(plan, whole).words.iter().map(|f| f.listen.as_ref().is_some_and(|l| !l.with.same())).collect()
}

/// Every listen that was made, in the order of `heard`: which words it held, where, and what it wrote for them. This is the
/// evidence behind [`report`], so a listen that disagrees or failed is in it too.
///
/// Give only the listens that were really sent. `failed` holds the ids of those with no answer, and `seconds` is the length
/// of the clip.
pub fn listens(plan: &Plan, heard: &[ProbeResult], failed: &[u32], seconds: f32) -> Vec<Listen> {
    let Some(whole) = heard.iter().find(|r| r.id == 0) else {
        return vec![];
    };
    let Located { words: found, english, .. } = locate(plan, whole);
    let two = windows(plan, &found);
    let cuts: Vec<_> = (0..).zip(plan.words.iter().zip(english)).map(|(i, (word, number))| cuts_of(plan, i, word, heard, number)).collect();
    let round = |s: f32| (s.min(seconds).max(0.0) * 100.0).round() / 100.0;
    let one = |r: &ProbeResult| {
        let (words, (from, to)) = match r.id {
            0 => ((0..plan.words.len() as u32).collect(), (0.0, seconds)),
            id => {
                let i = (id - TWO_WORDS) % (ALONE - TWO_WORDS);
                let alone = found.get(i as usize)?.span;
                let part = if id < ALONE { two[i as usize] } else { alone }?;
                (if Some(part) == alone { vec![i] } else { vec![i, i + 1] }, cut(id, part))
            }
        };
        let (from, to) = (round(from), round(to));
        // A cut outside the clip was never sent.
        if r.id != 0 && to <= from {
            return None;
        }
        let failed = failed.contains(&r.id);
        let wrote = |i: &u32| {
            let i = *i as usize;
            let heard = if r.id == 0 { found[i].listen.as_ref() } else { cuts[i].iter().find(|(id, _)| *id == r.id).map(|(_, l)| l) };
            heard.map(|l| if l.with.same() { plan.words[i].meant.clone() } else { l.text.clone() })
        };
        let text = r.text.trim().to_string();
        Some(Listen {
            wrote: if failed { vec![] } else { words.iter().map(wrote).collect() },
            words,
            from,
            to,
            mode: if r.id == 0 || (ALONE_PLAIN..ALONE_TIGHT).contains(&r.id) { Mode::Transcribe } else { Mode::Verbatim },
            roman: crate::roman_as_people_write(&text, plan.lang),
            text,
            failed,
        })
    };
    heard.iter().filter_map(one).collect()
}

struct Located {
    /// One for each meant word.
    words: Vec<Found>,
    /// What was said between them.
    added: Vec<AddedWord>,
    /// See [`English`]. One for each meant word.
    english: Vec<Option<English>>,
}

/// Lines up the meant words with the words of the whole-line answer. Writing
/// can join two words or split one, so groups of up to 3 are tried on each side.
fn locate(plan: &Plan, whole: &ProbeResult) -> Located {
    let lang = plan.lang;
    let meant: Vec<&str> = plan.words.iter().map(|w| w.meant.as_str()).collect();
    let mut heard: Vec<(String, Option<(f32, f32)>)> = vec![];
    if whole.words.is_empty() {
        heard.extend(words(&whole.text, lang).into_iter().map(|t| (t, None)));
    }
    for w in &whole.words {
        let span = (w.start.is_finite() && w.end.is_finite() && w.end > w.start && w.start >= 0.0).then_some((w.start, w.end));
        // One timed entry can hold two words ("ಆಟೋ-ರಿಕ್ಷಾ"). They share its time.
        let parts = words(&w.text, lang);
        let n = parts.len();
        for (k, t) in parts.into_iter().enumerate() {
            let part = span.map(|(s, e)| (s + (e - s) * k as f32 / n as f32, s + (e - s) * (k + 1) as f32 / n as f32));
            heard.push((t, part));
        }
    }
    heard.truncate(MOST_WORDS * 2);
    let (n, m) = (meant.len(), heard.len());
    const SKIP_MEANT: f32 = 0.6;
    const SKIP_HEARD: f32 = 0.5;
    const SHAPES: [(usize, usize); 5] = [(1, 1), (2, 1), (1, 2), (3, 1), (1, 3)];
    let w = m + 1;
    let mut cost = vec![f32::MAX; (n + 1) * w];
    let mut from: Vec<(usize, usize)> = vec![(0, 0); (n + 1) * w];
    let join = |j: usize, b: usize| heard[j..j + b].iter().map(|h| h.0.as_str()).collect::<String>();
    cost[0] = 0.0;
    let band = n.abs_diff(m) + 8;
    let digits_meant: Vec<bool> = meant.iter().map(|w| has_digit(w)).collect();
    let digits_heard: Vec<bool> = heard.iter().map(|h| has_digit(&h.0)).collect();
    let numbers = english(plan);
    // The words of an English number, against the same number in any way to say or write it.
    let same_price = |i: usize, a: usize, j: usize, b: usize| {
        let Some(e) = numbers.get(i).copied().flatten().filter(|e| (e.from, e.to) == (i, i + a)) else { return false };
        let run: Vec<&str> = heard[j..j + b].iter().map(|h| h.0.as_str()).collect();
        run.iter().all(|w| w.eq_ignore_ascii_case("and") || !values(w, lang).is_empty()) && values(&run.join(" "), lang) == [e.value]
    };
    for i in 0..=n {
        for j in 0..=m {
            let here = cost[i * w + j];
            if here == f32::MAX || i.abs_diff(j) > band {
                continue;
            }
            let mut offer = |a: usize, b: usize, c: f32| {
                let k = (i + a) * w + j + b;
                if here + c < cost[k] - 1e-6 {
                    cost[k] = here + c;
                    from[k] = (a, b);
                }
            };
            if i < n {
                offer(1, 0, SKIP_MEANT);
            }
            if j < m {
                offer(0, 1, SKIP_HEARD);
            }
            if let Some(e) = numbers.get(i).copied().flatten().filter(|e| e.from == i) {
                for b in (1..=MOST_NUMBER_WORDS).filter(|b| j + b <= m) {
                    if same_price(i, e.to - i, j, b) {
                        offer(e.to - i, b, 0.02);
                    }
                }
            }
            for (a, b) in SHAPES {
                if i + a <= n && j + b <= m {
                    let c = compare(&meant[i..i + a].concat(), &join(j, b), lang).distance.min(1.0);
                    // Joins must be good, or they swallow a wrong word.
                    if a + b == 2 || c < 0.34 {
                        offer(a, b, c * a.max(b) as f32 + 0.05 * (a + b - 2) as f32);
                    }
                }
            }
            // A number written in digits stands for all of its words.
            for (a, b) in (1..=MOST_NUMBER_WORDS).flat_map(|k| [(k, 1), (1, k)]) {
                if i + a <= n && j + b <= m && digits_meant[i] != digits_heard[j] {
                    let run: Vec<&str> = heard[j..j + b].iter().map(|h| h.0.as_str()).collect();
                    match same_number(&meant[i..i + a], &run, lang) {
                        Some(true) => offer(a, b, 0.02),
                        Some(false) => offer(a, b, 0.4 * a.max(b) as f32),
                        None => {}
                    }
                }
            }
        }
    }
    let mut found = vec![Found::default(); n];
    let mut added = vec![];
    let heard_run = |j: usize, b: usize| heard[j..j + b].iter().map(|h| h.0.as_str()).collect::<Vec<_>>();
    let (mut i, mut j) = (n, m);
    while i > 0 || j > 0 {
        let (a, b) = from[i * w + j];
        if (a, b) == (0, 0) {
            break;
        }
        (i, j) = (i - a, j - b);
        if a == 0 {
            let (start, end) = heard[j].1.unwrap_or((0.0, 0.0));
            added.push(AddedWord { text: heard[j].0.clone(), at: i as u32, start, end });
        }
        if a > 0 && b > 0 {
            let group_words = &meant[i..i + a];
            let text = join(j, b);
            let all = match same_number(group_words, &heard_run(j, b), lang) {
                _ if same_price(i, a, j, b) => Comparison::same_as_meant(),
                Some(true) => Comparison::same_as_meant(),
                _ => compare(&group_words.concat(), &text, lang),
            };
            let span = match (heard[j].1, heard[j + b - 1].1) {
                (Some((s, _)), Some((_, e))) if e > s => Some((s, e)),
                _ => None,
            };
            // Share the time and the differences of a joined word by its aksharas.
            let sizes: Vec<usize> = group_words.iter().map(|w| group(w, lang).len().max(1)).collect();
            let total: usize = sizes.iter().sum();
            let mut before = 0;
            for (k, size) in sizes.iter().enumerate() {
                let mut part = if a == 1 { all.clone() } else { share(&all, before as u32, *size as u32) };
                if numbers[i + k].is_some_and(|e| says_number(&e, group_words[k], &heard_run(j, b).join(" "), lang)) {
                    part = Comparison::same_as_meant();
                }
                // A pair with nothing in common only marks the place in the line.
                found[i + k] = Found {
                    listen: Some(WordHeard { text: text.clone(), with: part }),
                    span: span.map(|(s, e)| {
                        let at = |x: usize| s + (e - s) * x as f32 / total as f32;
                        (at(before), at(before + size))
                    }),
                };
                before += size;
            }
        }
    }
    // The number is in the line, joined to something else: "ಒನ್ ಫಿಫ್ಟಿಕೊಡ್ತೀನಿ".
    let whole_line = heard.iter().map(|h| h.0.as_str()).collect::<Vec<_>>().join(" ");
    let said = if numbers.iter().any(Option::is_some) { values(&whole_line, lang) } else { vec![] };
    for (i, f) in found.iter_mut().enumerate() {
        if numbers[i].is_some_and(|e| said.contains(&e.value)) && !f.listen.as_ref().is_some_and(|l| l.with.same()) {
            f.listen = Some(WordHeard { text: meant[i].to_string(), with: Comparison::same_as_meant() });
        }
    }
    // A word that was not written, but has room between its neighbours, is
    // listened to there.
    for i in 0..n {
        if found[i].span.is_none() && found[i].listen.is_none() {
            let left = found[..i].iter().rev().find_map(|f| f.span).map(|s| s.1);
            let right = found[i + 1..].iter().find_map(|f| f.span).map(|s| s.0);
            if let (Some(l), Some(r)) = (left, right) {
                if r - l > 0.15 {
                    found[i].span = Some((l, r));
                }
            }
        }
    }
    added.reverse();
    Located { words: found, added, english: numbers }
}

fn share(all: &Comparison, first: u32, size: u32) -> Comparison {
    let differences: Vec<_> = all
        .differences
        .iter()
        .filter(|d| (first..first + size).contains(&d.at))
        .map(|d| Difference { at: d.at - first, ..d.clone() })
        .collect();
    let cost = differences.iter().map(|d| d.cost).sum();
    Comparison { differences, cost, distance: all.distance }
}
