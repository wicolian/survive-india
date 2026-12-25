//! One line for the person with the phone, in their own language: what to do next. The words are in `agents/i18n`, one
//! file for each language, and the app uses the same files.

use crate::{code, Error};
use serde_json::Value;
use std::cell::RefCell;
use std::collections::HashMap;
use strict_ear::Lang;

fn file(player: Lang) -> &'static str {
    match player {
        Lang::Hi => include_str!("../../../agents/i18n/hi.json"),
        Lang::Kn => include_str!("../../../agents/i18n/kn.json"),
        Lang::Ta => include_str!("../../../agents/i18n/ta.json"),
        Lang::Te => include_str!("../../../agents/i18n/te.json"),
        Lang::Ml => include_str!("../../../agents/i18n/ml.json"),
        Lang::Mr => include_str!("../../../agents/i18n/mr.json"),
        Lang::Bn => include_str!("../../../agents/i18n/bn.json"),
        Lang::Gu => include_str!("../../../agents/i18n/gu.json"),
        Lang::Pa => include_str!("../../../agents/i18n/pa.json"),
        Lang::Od => include_str!("../../../agents/i18n/od.json"),
        // English, and every language that has no file.
        _ => include_str!("../../../agents/i18n/en.json"),
    }
}

/// The line `key` ("advice.silent", "tip.stay") for this player. `lang` is the language of the street, `seen` the other
/// language that the line is about. Empty when there is no such line.
pub fn line(key: &str, player: Lang, lang: Lang, seen: Option<Lang>) -> String {
    thread_local! {
        static FILES: RefCell<HashMap<&'static str, Value>> = RefCell::default();
    }
    FILES.with_borrow_mut(|files| {
        let all = files.entry(code(player)).or_insert_with(|| serde_json::from_str(file(player)).unwrap_or_default());
        let text = |key: &str| all[key].as_str().unwrap_or_default();
        let name = |l: Lang| text(&format!("name.{}", code(l)));
        text(key).replace("{lang}", name(lang)).replace("{seen}", seen.map_or("", name))
    })
}

impl Error {
    /// A name for the app: it picks the screen and the next action from it.
    pub fn reason(&self) -> &'static str {
        match self {
            Error::File(_) => "file",
            Error::NoWords { seen: None } => "no_words",
            Error::NoWords { seen: Some(_) } => "other_language",
            Error::Unclear => "two_columns",
            Error::Silent => "silent",
            Error::Sarvam(sarvam::Error::NoCredit) => "used_up",
            Error::Sarvam(_) => "try_again",
        }
    }

    /// What the person can do about it. `lang` is the language of the street.
    pub fn advice(&self, lang: Lang, player: Lang) -> String {
        let seen = match self {
            Error::NoWords { seen } => *seen,
            _ => None,
        };
        line(&format!("advice.{}", self.reason()), player, lang, seen)
    }
}
