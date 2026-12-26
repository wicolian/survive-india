//! strict-ear for JavaScript, and for every other language through `plain`. Each function takes and gives JSON text in the shapes of `strict_ear::api`.
//!
//! JSON text, not JS objects: it keeps the module small, and the caller's own `JSON.parse` is the fastest way in.
//! The typed functions that a developer calls are in `packages/strict-ear`.

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use strict_ear::{Lang, Plan, ProbeResult};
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
    write(&strict_ear::next_careful(&read::<Plan>("plan", plan)?, &read::<Vec<ProbeResult>>("heard", heard)?))
}

/// Meant against heard. Takes a `Plan` and a list of `ProbeResult`, gives a `Report`.
///
/// A listen that failed comes back with an empty text and `"failed": true`. A word that lost all of its close listens
/// is then in doubt.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn report(plan: &str, heard: &str) -> Result<String, String> {
    let (plan, answers) = (read::<Plan>("plan", plan)?, read::<Vec<ProbeResult>>("heard", heard)?);
    write(&strict_ear::report_with_lost(&plan, &answers, &failed(heard)?))
}

/// Every listen behind the report. Takes a `Plan`, a list of `ProbeResult` with `"failed": true` as in [`report`], and the
/// length of the clip in seconds. Gives a list of `Listen`.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn listens(plan: &str, heard: &str, seconds: f32) -> Result<String, String> {
    let (plan, answers) = (read::<Plan>("plan", plan)?, read::<Vec<ProbeResult>>("heard", heard)?);
    write(&strict_ear::listens(&plan, &answers, &failed(heard)?, seconds))
}

/// What the whole line alone wrote for each word. Takes a `Plan` and a list of `ProbeResult`, gives a list of strings,
/// with null for a word that is not in the line.
#[cfg_attr(feature = "js", wasm_bindgen)]
pub fn plain_words(plan: &str, heard: &str) -> Result<String, String> {
    write(&strict_ear::plain_words(&read::<Plan>("plan", plan)?, &read::<Vec<ProbeResult>>("heard", heard)?))
}

#[derive(Deserialize)]
struct Failed {
    id: u32,
    #[serde(default)]
    failed: bool,
}

fn failed(heard: &str) -> Result<Vec<u32>, String> {
    Ok(read::<Vec<Failed>>("heard", heard)?.iter().filter(|a| a.failed).map(|a| a.id).collect())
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
