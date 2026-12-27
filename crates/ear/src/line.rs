//! Is this the line that was asked for, or another sentence? The one place that decides it, for a ride, for a talk of the
//! player's own and for the clip of one line. A sentence that is not the line says nothing about how its words sound, so
//! nobody may be told that a word of the line was wrong.

use crate::compare::compare;
use crate::prices::is_price;
use crate::script::words;
use crate::listen::marks_again;
use crate::{Lang, Report, Verdict, WordReport};

/// So close is still a try at the word. It is a little wider than a slip.
const TRY: f32 = 0.35;
/// So far off is a word of another sentence. Between the two nobody can tell, and it counts for neither side.
const ELSE: f32 = 0.4;
/// Two words that were written as one, or one as two. They must fit better, or they swallow a wrong word.
const JOINED: f32 = 0.25;
/// A word in so many of the other lines ("brother", the name of the place) does not show which line it was.
const EVERYWHERE: usize = 3;
/// Another line has to hold clearly more of what was said, by about one word.
const BETTER: f32 = 0.75;
const MOST_WORDS: usize = 60;

/// How two sentences fit, word by word. Each word counts once.
struct Fit {
    /// For each word of the line: is it there?
    there: Vec<bool>,
    /// For each word that was said: how far the nearest word of the line is. 0 is the same word.
    far: Vec<f32>,
}

fn fit(line: &[String], said: &[String], lang: Lang) -> Fit {
    let mut pairs: Vec<(f32, (usize, usize), (usize, usize))> = vec![];
    let mut far = vec![1.0f32; said.len()];
    for (a, b) in [(1, 1), (2, 1), (1, 2)] {
        for i in 0..(line.len() + 1).saturating_sub(a) {
            for j in 0..(said.len() + 1).saturating_sub(b) {
                let d = compare(&line[i..i + a].concat(), &said[j..j + b].concat(), lang).distance.min(1.0);
                if a + b == 2 {
                    far[j] = far[j].min(d);
                }
                if d <= if a + b == 2 { TRY } else { JOINED } {
                    pairs.push((d, (i, a), (j, b)));
                }
            }
        }
    }
    pairs.sort_by(|x, y| x.0.total_cmp(&y.0));
    let (mut there, mut used) = (vec![false; line.len()], vec![false; said.len()]);
    for (d, (i, a), (j, b)) in pairs {
        if there[i..i + a].iter().chain(&used[j..j + b]).any(|x| *x) {
            continue;
        }
        there[i..i + a].fill(true);
        used[j..j + b].fill(true);
        far[j..j + b].fill(d);
    }
    // The nearest word of the line was taken by a better one: then this word is one too many.
    for (j, d) in far.iter_mut().enumerate() {
        if !used[j] && *d <= TRY {
            *d = 1.0;
        }
    }
    Fit { there, far }
}

/// Did they say something else than `line`? `said` is what the listen to the whole clip wrote, and `others` are the other
/// lines that they were offered.
///
/// It takes words that are not in the line to say yes. Silence, a cough, half of the line and the line said badly are not
/// another sentence. A price and the words that stand in most lines are no sign: "brother, 150 rupees" is in all of them.
pub fn other_line(line: &str, said: &str, others: &[&str], lang: Lang) -> bool {
    let cut = |text: &str| words(text, lang).into_iter().take(MOST_WORDS).collect::<Vec<_>>();
    let (meant, heard) = (cut(line), cut(said));
    if heard.is_empty() || (meant.len() < 2 && heard.len() < 2) {
        return false;
    }
    let mut others: Vec<Vec<String>> = others.iter().map(|o| cut(o)).filter(|o| *o != meant).collect();
    others.dedup();
    let shared = |w: &String| is_price(w, lang) || others.iter().filter(|o| o.contains(w)).count() >= EVERYWHERE;
    let mut own: Vec<bool> = meant.iter().map(|w| !shared(w)).collect();
    // "Take 70 rupees" has only words that stand in other lines too. Then they are all there is to go by, and the price is not.
    if !own.contains(&true) {
        own = meant.iter().map(|w| !is_price(w, lang)).collect();
    }
    let fits = fit(&meant, &heard, lang);
    let new = heard.iter().zip(&fits.far).filter(|(w, far)| **far > ELSE && !shared(w)).count();
    if new == 0 {
        return false;
    }
    let there = own.iter().zip(&fits.there).filter(|(own, there)| **own && **there).count();
    if new > there && there < own.iter().filter(|o| **o).count() {
        return true;
    }
    let holds = |far: &[f32]| far.iter().map(|d| 1.0 - d).sum::<f32>();
    let here = holds(&fits.far);
    others.iter().any(|o| holds(&fit(o, &heard, lang).far) >= here + BETTER)
}

/// The report of a clip that was another sentence: no word of the line was wrong or doubtful, it was only not said.
pub fn not_this_line(report: Report) -> Report {
    left_out(report, |w| w.verdict != Verdict::Ok)
}

/// A word in doubt, where a word of another kind was heard in its place, was not said: "for milk I need" ends before "brother",
/// and its "need" is no bad "brother". Only a try at a word can be in doubt.
pub fn without_far_guesses(report: Report) -> Report {
    let lang = report.lang;
    left_out(report, |w| w.verdict == Verdict::Unsure && !w.heard.is_empty() && compare(&w.meant, &w.heard, lang).distance > ELSE)
}

fn left_out(mut report: Report, which: impl Fn(&WordReport) -> bool) -> Report {
    let mut changed = false;
    for w in report.words.iter_mut().filter(|w| which(w)) {
        (w.verdict, w.slip, w.proof) = (Verdict::Missing, None, None);
        w.heard.clear();
        w.aksharas.iter_mut().for_each(|a| a.ok = false);
        changed = true;
    }
    if changed { marks_again(report) } else { report }
}
