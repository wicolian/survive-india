//! POST /v1/street: a photo of a real sign becomes words to say out loud. The reading is in the `reach` crate. Here it gets
//! a voice, and its failures get names.

use crate::contract::{Fail, Failure};
use crate::desk::code;
use crate::sound::{Signer, Sound};
use engine::Library;
use reach::{Item, Lesson, Place};
use serde::Serialize;

/// What the guard keeps for one photo, in micros. A sign costs about 1.3 rupees and a full menu about 2.1.
pub const WORST_CASE: u64 = 3_000_000;
pub const LARGEST_PHOTO: usize = 4_000_000;

#[derive(Clone, Debug, Serialize)]
pub struct StreetOut {
    pub lang: &'static str,
    pub place: Place,
    pub items: Vec<Item>,
    pub say: Vec<SayOut>,
    pub ms: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct SayOut {
    pub text: String,
    pub roman: String,
    pub meaning: String,
    pub about: u32,
    /// Links that work like the links of a play.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slow: Option<String>,
}

/// The lesson in the voice of the person who speaks this language in our street.
pub fn street_out(lesson: Lesson, ms: u32, library: &Library, signer: &Signer) -> StreetOut {
    let voice = library.scenes.iter().find(|s| s.lang == lesson.lang).map(|s| &s.npc.voice);
    let lang = code(lesson.lang);
    let link = |text: &str, slow| voice.map(|v| signer.url(&Sound::new(text, lang, v, slow)));
    let say = lesson.say.into_iter().map(|s| SayOut {
        audio: link(&s.text, false),
        slow: link(&s.text, true),
        text: s.text,
        roman: s.roman,
        meaning: s.meaning,
        about: s.about,
    });
    StreetOut { lang, place: lesson.place, say: say.collect(), items: lesson.items, ms }
}

impl From<reach::Error> for Failure {
    fn from(e: reach::Error) -> Failure {
        match e {
            reach::Error::File(why) => Failure::with(Fail::Input, why),
            reach::Error::NoWords { seen } => Failure { seen: seen.map(code), ..Fail::Words.into() },
            reach::Error::Unclear => Fail::Unclear.into(),
            reach::Error::Sarvam(e) => e.into(),
            // The other errors of that crate are about clips, and grow with it. Its own words go to the log.
            #[allow(unreachable_patterns)]
            other => Failure::with(Fail::Audio, other.to_string()),
        }
    }
}
