//! The street outside the game.
//!
//! [`Reach::read_street`] turns a photo of a real sign into words to say out loud. Sarvam reads and words; this crate
//! decides the shape, checks each line, and marks what it is not sure of.
//!
//! It sends through the `Transport` of the `sarvam` crate. Document AI works with jobs that are asked for again until
//! they are ready, and that needs a GET, so there is one more small trait here: [`Get`].

mod advice;
mod call;
mod glance;
mod habit;
#[cfg(feature = "native")]
pub mod native;
mod phone;
mod review;
mod seal;
mod street;
mod wish;

pub use advice::line;
pub use call::{Error, Get, Reach};
pub use glance::{written, Look};
pub use habit::{notice, Spoken};
pub use phone::{Agent, Answer, Call, Heard, Money, Move, Voice};
pub use review::{Judged, Review, Said, Tip};
pub use seal::Seal;
pub use street::{Item, Lesson, Part, Place, Say, WORST_PHOTO};
pub use wish::Phrase;

use strict_ear::Lang;

/// The Sarvam code: "kn-IN".
pub fn code(lang: Lang) -> &'static str {
    match lang {
        Lang::Kn => "kn-IN",
        Lang::Hi => "hi-IN",
        Lang::Ta => "ta-IN",
        Lang::Te => "te-IN",
        Lang::Ml => "ml-IN",
        Lang::Mr => "mr-IN",
        Lang::Bn => "bn-IN",
        Lang::Gu => "gu-IN",
        Lang::Pa => "pa-IN",
        Lang::Od => "od-IN",
        Lang::En => "en-IN",
    }
}

/// Sarvam hears more languages than the street speaks.
fn lang_of(code: &str) -> Option<Lang> {
    serde_json::from_value(code.into()).ok()
}

/// The name in English, for a prompt.
pub fn name(lang: Lang) -> &'static str {
    match lang {
        Lang::Kn => "Kannada",
        Lang::Hi => "Hindi",
        Lang::Ta => "Tamil",
        Lang::Te => "Telugu",
        Lang::Ml => "Malayalam",
        Lang::Mr => "Marathi",
        Lang::Bn => "Bengali",
        Lang::Gu => "Gujarati",
        Lang::Pa => "Punjabi",
        Lang::Od => "Odia",
        Lang::En => "English",
    }
}

/// The language whose script a letter belongs to. Hindi stands for Marathi too: they share one script.
fn script(ch: char) -> Option<Lang> {
    Some(match ch as u32 {
        // Digits and the danda marks are shared by too many boards to say anything about the language.
        0x0964..=0x096F => return None,
        0x0900..=0x097F => Lang::Hi,
        0x0980..=0x09FF => Lang::Bn,
        0x0A00..=0x0A7F => Lang::Pa,
        0x0A80..=0x0AFF => Lang::Gu,
        0x0B00..=0x0B7F => Lang::Od,
        0x0B80..=0x0BFF => Lang::Ta,
        0x0C00..=0x0C7F => Lang::Te,
        0x0C80..=0x0CFF => Lang::Kn,
        0x0D00..=0x0D7F => Lang::Ml,
        _ if ch.is_ascii_alphabetic() => Lang::En,
        _ => return None,
    })
}

fn writes(lang: Lang) -> Lang {
    if lang == Lang::Mr { Lang::Hi } else { lang }
}
