//! strict-ear for JavaScript, and for every other language through `plain`. Each function takes and gives JSON text in the shapes of `strict_ear::api`.
//!
//! JSON text, not JS objects: it keeps the module small, and the caller's own `JSON.parse` is the fastest way in.
//! The typed functions that a developer calls are in `packages/strict-ear`.

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use strict_ear::{Lang, Plan, ProbeResult, Report, Verdict};
#[cfg(feature = "js")]
use wasm_bindgen::prelude::*;

#[cfg(not(feature = "js"))]
pub mod plain;

fn lang(code: &str) -> Result<Lang, String> {
    serde_json::from_value(code.into()).map_err(|_| format!("the ear does not know the language \"{code}\". Use a code like kn-IN"))
}

fn read<T: DeserializeOwned>(what: &str, json: &str) -> Result<T, String> {
    serde_json::from_str(json).map_err(|e| format!("{what}: {e}"))
}

fn write<T: Serialize>(value: &T) -> Result<String, String> {
    serde_json::to_string(value).map_err(|e| e.to_string())
}

/// The plan for a line. Gives a `Plan`.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn plan(meant: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::plan(meant, lang(code)?))
}

/// The listens to run now. Takes a `Plan` and a list of `ProbeResult`, gives a list of `Probe`. Empty means done.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn next(plan: &str, heard: &str) -> Result<String, String> {
    write(&strict_ear::next(&read::<Plan>("plan", plan)?, &read::<Vec<ProbeResult>>("heard", heard)?))
}

/// Meant against heard. Takes a `Plan` and a list of `ProbeResult`, gives a `Report`.
///
/// A listen that failed comes back with an empty text and `"failed": true`. A word that lost all of its close listens
/// is then in doubt.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn report(plan: &str, heard: &str) -> Result<String, String> {
    let (plan, answers) = (read::<Plan>("plan", plan)?, read::<Vec<ProbeResult>>("heard", heard)?);
    let mut report = strict_ear::report(&plan, &answers);
    let failed: Vec<u32> = read::<Vec<Failed>>("heard", heard)?.iter().filter(|a| a.failed).map(|a| a.id).collect();
    if !failed.is_empty() {
        let (lost, close) = spans(&plan, &answers).into_iter().partition(|(id, _)| failed.contains(id));
        doubt(&mut report, lost, close);
    }
    write(&report)
}

#[derive(Deserialize)]
struct Failed {
    id: u32,
    #[serde(default)]
    failed: bool,
}

type Spans = Vec<(u32, (f32, f32))>;

/// The part of the clip of each close listen. It runs the rounds of the caller again, with the answers at hand.
fn spans(plan: &Plan, answers: &[ProbeResult]) -> Spans {
    let mut known: Vec<ProbeResult> = answers.iter().filter(|a| a.id == 0).cloned().collect();
    let mut all = vec![];
    loop {
        let before = known.len();
        for probe in strict_ear::next(plan, &known.clone()) {
            known.extend(answers.iter().find(|a| a.id == probe.id).cloned());
            all.extend(probe.span.map(|s| (probe.id, s)));
        }
        if known.len() == before {
            return all;
        }
    }
}

/// A word with no close listen, because each one was lost, is in doubt: the whole line alone hides slips, and it must
/// not blame either.
fn doubt(report: &mut Report, lost: Spans, close: Spans) {
    for w in &mut report.words {
        let middle = (w.start + w.end) / 2.0;
        let over = |spans: &Spans| spans.iter().any(|(_, (from, to))| (*from..=*to).contains(&middle));
        if w.end > 0.0 && over(&lost) && !over(&close) {
            w.verdict = Verdict::Unsure;
            w.slip = None;
            w.aksharas.iter_mut().for_each(|a| a.ok = true);
        }
    }
    let sure: Vec<bool> = report.words.iter().filter(|w| w.verdict != Verdict::Unsure).flat_map(|w| w.aksharas.iter().map(|a| a.ok)).collect();
    report.score = if sure.is_empty() { 50 } else { (100 * sure.iter().filter(|ok| **ok).count() / sure.len()) as u8 };
    let with = |v: Verdict| (0..).zip(&report.words).filter(|(_, w)| w.verdict == v).map(|(i, _)| i).collect::<Vec<u32>>();
    let marks = &mut report.reading;
    (marks.in_doubt, marks.skipped, marks.changed) = (with(Verdict::Unsure), with(Verdict::Missing), with(Verdict::Slip));
    marks.correct = (report.words.len() - marks.skipped.len() - marks.changed.len()) as u32;
    marks.correct_per_minute = if marks.seconds > 0.0 { (marks.correct as f32 * 60.0 / marks.seconds).round() as u32 } else { 0 };
}

/// The near words of one word. Gives a list of `Rival`, the most likely slip first.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn rivals(word: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::rivals(word.trim(), lang(code)?))
}

/// The written syllables of a text, as a list of strings.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn aksharas(text: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::aksharas(text, lang(code)?))
}

/// The text in Roman letters. Plain text, not JSON.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn roman(text: &str, code: &str) -> Result<String, String> {
    Ok(strict_ear::roman(text, lang(code)?))
}
