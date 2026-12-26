//! The public shape of the crate. Callers (the edge worker, the lab) code to this.
//! Add fields freely. Do not remove or rename one without telling the lead.

use serde::{Deserialize, Serialize};

/// The languages the ear knows. The names are Sarvam language codes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Lang {
    #[serde(rename = "kn-IN")] Kn,
    #[serde(rename = "hi-IN")] Hi,
    #[serde(rename = "ta-IN")] Ta,
    #[serde(rename = "te-IN")] Te,
    #[serde(rename = "ml-IN")] Ml,
    #[serde(rename = "mr-IN")] Mr,
    #[serde(rename = "bn-IN")] Bn,
    #[serde(rename = "gu-IN")] Gu,
    #[serde(rename = "pa-IN")] Pa,
    #[serde(rename = "od-IN")] Od,
    #[serde(rename = "en-IN")] En,
    // These twelve came later. Their sound rules come from reference pages, and
    // no speaker has checked them.
    #[serde(rename = "ne-IN")] Ne,
    #[serde(rename = "kok-IN")] Kok,
    #[serde(rename = "mai-IN")] Mai,
    #[serde(rename = "doi-IN")] Doi,
    #[serde(rename = "brx-IN")] Brx,
    #[serde(rename = "sa-IN")] Sa,
    #[serde(rename = "as-IN")] As,
    #[serde(rename = "sd-IN")] Sd,
    #[serde(rename = "sat-IN")] Sat,
    #[serde(rename = "mni-IN")] Mni,
    #[serde(rename = "ur-IN")] Ur,
    #[serde(rename = "ks-IN")] Ks,
}

impl Lang {
    /// True for the ten languages that the lab scored on recordings of real
    /// people. In the others the ear hears, and nobody knows how often it is right.
    pub fn measured(self) -> bool {
        use Lang::*;
        matches!(self, Kn | Hi | Ta | Te | Ml | Mr | Bn | Gu | Pa | Od)
    }
}

/// How speech-to-text is asked to write what it hears.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode { Transcribe, Verbatim, Translit, Codemix }

/// The kind of slip between the word that was meant and the word that was heard.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SlipKind {
    /// ಳ said as ಲ, ಣ as ನ, ಟ as ತ, ಡ as ದ: the tongue did not curl back.
    Retroflex,
    /// A long vowel said short, or a short one said long.
    Length,
    /// A doubled consonant said single, or a single one doubled.
    Double,
    /// ಖ said as ಕ, ಭ as ಬ: the puff of air is missing or added.
    Aspiration,
    /// ಕ said as ಗ, ತ as ದ.
    Voicing,
    /// A different vowel.
    Vowel,
    /// A different nasal, or a missing one.
    Nasal,
    /// ಶ, ಷ and ಸ mixed up.
    Sibilant,
    Other,
}

/// A near word that an outsider can say in place of the meant word.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Rival {
    pub text: String,
    pub kind: SlipKind,
    /// Indexes of the syllables (aksharas) of the meant word that differ.
    pub at: Vec<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PlanWord {
    pub meant: String,
    pub rivals: Vec<Rival>,
}

/// Made once for a line, before any audio.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Plan {
    pub lang: Lang,
    pub meant: String,
    pub words: Vec<PlanWord>,
}

/// One listen the caller must run against speech-to-text.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Probe {
    pub id: u32,
    /// The part of the audio to send, in seconds. `None` is the whole clip.
    pub span: Option<(f32, f32)>,
    pub mode: Mode,
    /// Words to give speech-to-text as key terms. Empty means none.
    pub keyterms: Vec<String>,
    /// Ask for word times in the answer.
    pub times: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HeardWord {
    pub text: String,
    pub start: f32,
    pub end: f32,
}

/// What speech-to-text gave back for one probe.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ProbeResult {
    pub id: u32,
    pub text: String,
    /// Empty when the probe did not ask for times.
    pub words: Vec<HeardWord>,
}

/// One listen that was made, to show next to the report: see [`crate::listens`]. Nothing in it is corrected or left out.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Listen {
    /// The words that this listen was cut for: indexes of `Report::words`. The first listen holds all of them.
    pub words: Vec<u32>,
    /// Its place in the clip, in seconds, to a hundredth.
    pub from: f32,
    pub to: f32,
    pub mode: Mode,
    /// What speech-to-text wrote. Empty: it wrote nothing, or the listen failed.
    pub text: String,
    /// `text` in Roman letters.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub roman: String,
    /// What it wrote for each of `words`, as the ear reads it. The same as `WordReport::meant` when it wrote the word that
    /// was meant, also in another spelling. `None`: nothing in the text can be this word.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub wrote: Vec<Option<String>>,
    /// The listen got no answer. The JSON has the field only then, and then it has no `roman` and no `wrote`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub failed: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Verdict {
    /// Heard as meant.
    Ok,
    /// Heard as something else, and the listens agree.
    Slip,
    /// The listens do not agree. Do not blame the speaker.
    Unsure,
    /// Not heard at all.
    Missing,
}

/// What kind of proof a slip has.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Proof {
    /// Only listens to the word cut out alone wrote the near word. In the sentence it
    /// passes. A right word said fast can look the same: ask for the word once more,
    /// alone, and blame nobody until then. A Hindi word of one syllable that the whole
    /// line wrote right is always of this kind.
    Alone,
    /// The whole line, or a listen that holds a neighbour too, also wrote the near word.
    Together,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Slip {
    pub kind: SlipKind,
    pub at: Vec<u32>,
    /// True when the heard form is one of the plan's rivals, a known near word.
    pub rival: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct AksharaReport {
    pub text: String,
    pub ok: bool,
    /// Seconds in the clip, for a highlight that moves with the voice. An
    /// estimate from the times of the word. Both 0 when the word was not found.
    #[serde(default)]
    pub start: f32,
    #[serde(default)]
    pub end: f32,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct WordReport {
    pub meant: String,
    pub heard: String,
    pub verdict: Verdict,
    /// Seconds in the clip. Both 0 when the word was not found.
    pub start: f32,
    pub end: f32,
    pub slip: Option<Slip>,
    /// How strong the proof is. `Some` for each slip, `None` for every other verdict.
    #[serde(default)]
    pub proof: Option<Proof>,
    pub aksharas: Vec<AksharaReport>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Report {
    pub lang: Lang,
    pub meant: String,
    /// The whole line as speech-to-text wrote it.
    pub heard: String,
    /// 0 to 100. The share of the line that was heard as meant.
    pub score: u8,
    pub words: Vec<WordReport>,
    /// The same answers, counted the way a teacher marks a passage read aloud.
    #[serde(default)]
    pub reading: Reading,
    /// False when the ear was never scored on real speech in this language:
    /// treat each slip as a question. The JSON has the field only when it is false.
    #[serde(default = "yes", skip_serializing_if = "Clone::clone")]
    pub measured: bool,
}

fn yes() -> bool {
    true
}

/// Marks for reading aloud. The numbers in the lists are indexes of `Report::words`.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Reading {
    /// Words read right. A word in doubt counts as right: the reader gets the benefit.
    pub correct: u32,
    /// Words the listens did not agree on. Play these to a person.
    pub in_doubt: Vec<u32>,
    /// Words of the text that were not said.
    pub skipped: Vec<u32>,
    /// Words that were said as something else.
    pub changed: Vec<u32>,
    /// Words that were said and are not in the text. A word said twice is one of these.
    pub added: Vec<AddedWord>,
    /// From the start of the first word to the end of the last. 0 when the
    /// whole-line listen gave no times.
    pub seconds: f32,
    /// Words correct per minute, the usual measure of reading aloud. 0 when
    /// there are no times.
    pub correct_per_minute: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct AddedWord {
    pub text: String,
    /// How many words of the text come before it.
    pub at: u32,
    /// Seconds in the clip. Both 0 without times.
    pub start: f32,
    pub end: f32,
}
