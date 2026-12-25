//! strict-ear for JavaScript. Each function takes and gives JSON text in the shapes of `strict_ear::api`.
//!
//! JSON text, not JS objects: it keeps the module small, and the caller's own `JSON.parse` is the fastest way in.
//! The typed functions that a developer calls are in `packages/strict-ear`.

use serde::{de::DeserializeOwned, Serialize};
use strict_ear::{Lang, Plan, ProbeResult};
use wasm_bindgen::prelude::*;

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
#[wasm_bindgen]
pub fn plan(meant: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::plan(meant, lang(code)?))
}

/// The listens to run now. Takes a `Plan` and a list of `ProbeResult`, gives a list of `Probe`. Empty means done.
#[wasm_bindgen]
pub fn next(plan: &str, heard: &str) -> Result<String, String> {
    write(&strict_ear::next(&read::<Plan>("plan", plan)?, &read::<Vec<ProbeResult>>("heard", heard)?))
}

/// Meant against heard. Takes a `Plan` and a list of `ProbeResult`, gives a `Report`.
#[wasm_bindgen]
pub fn report(plan: &str, heard: &str) -> Result<String, String> {
    write(&strict_ear::report(&read::<Plan>("plan", plan)?, &read::<Vec<ProbeResult>>("heard", heard)?))
}

/// The near words of one word. Gives a list of `Rival`, the most likely slip first.
#[wasm_bindgen]
pub fn rivals(word: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::rivals(word.trim(), lang(code)?))
}

/// The written syllables of a text, as a list of strings.
#[wasm_bindgen]
pub fn aksharas(text: &str, code: &str) -> Result<String, String> {
    write(&strict_ear::aksharas(text, lang(code)?))
}

/// The text in Roman letters. Plain text, not JSON.
#[wasm_bindgen]
pub fn roman(text: &str, code: &str) -> Result<String, String> {
    Ok(strict_ear::roman(text, lang(code)?))
}
