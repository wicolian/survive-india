//! The JSON of `web/src/contract.ts`.

use crate::budget::Full;
use crate::desk::speaks;
use engine::{Asked, HeardWord, Library, Measured, Mood, Tone};
use sarvam::{Bill, Cost, Product};
use serde::Serialize;
use strict_ear::{Lang, Proof, SlipKind, Verdict};

#[derive(Clone, Debug, Serialize)]
pub struct EarAkshara {
    pub text: String,
    pub roman: String,
    pub ok: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EarSlip {
    pub kind: SlipKind,
    pub at: Vec<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meant_meaning: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard_meaning: Option<String>,
    pub tip: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EarWord {
    pub meant: String,
    pub meant_roman: String,
    pub heard: String,
    pub heard_roman: String,
    pub verdict: Verdict,
    pub start: f32,
    pub end: f32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slip: Option<EarSlip>,
    /// Only for a slip. `Alone`: ask for the word once more, and blame nobody until then.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proof: Option<Proof>,
    pub aksharas: Vec<EarAkshara>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio: Option<String>,
    /// What plain Saaras wrote for this word: the whole clip in one listen, with no hint but the language.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain_roman: Option<String>,
    /// Only in the game, for a word that is `Ok`: the close listens wrote it, and the whole line has another word there, see `plain`.
    /// It counts as before. The app gives it no tick, because the transcript next to it says something else.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub disputed: bool,
    /// Only for a slip in the game: this word in a sentence that is not in the ride, for after it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub again: Option<Line>,
    /// Only on the answer of a drill: a fixed word can lower the price.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub money: Option<Money>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub local: Option<i32>,
    /// Only on the answer of a drill of the word in [`TurnOut::ask`].
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asked: Option<Asked>,
    /// With `asked`, when the character waited for this word: what it says now.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub turn: Option<Box<TurnOut>>,
    /// Only on the answer of a drill: every listen of this one try, as in [`EarReport::listens`].
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub listens: Vec<strict_ear::Listen>,
    /// What this answer used at Sarvam.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

/// How the ear judges a language: see [`Library::strict`].
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EarState {
    Strict,
    Gentle,
}

impl EarState {
    pub fn of(library: &Library, lang: Lang) -> EarState {
        if library.strict(lang) { EarState::Strict } else { EarState::Gentle }
    }
}

/// The one word to say once more, alone.
#[derive(Clone, Debug, Serialize)]
pub struct Ask {
    pub word: String,
    pub roman: String,
}

/// What was heard of a phrase in a language that has no voice. No verdict and no score: see [`engine::HeardLanguage`].
#[derive(Clone, Debug, Serialize)]
pub struct PhraseHeard {
    pub lang: String,
    pub phrase: String,
    pub meant: String,
    pub heard: String,
    pub words: Vec<HeardWord>,
    pub added: Vec<String>,
    pub measured: Vec<Measured>,
    pub ms: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EarReport {
    pub lang: Lang,
    pub state: EarState,
    pub meant: String,
    pub heard: String,
    pub score: u8,
    pub words: Vec<EarWord>,
    pub reading: ReadingMarks,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain_roman: Option<String>,
    /// Close listens that got no answer, also after a second try. Their words are "unsure".
    pub lost: u32,
    pub ms: u32,
    /// Every listen behind this answer, also one that failed or that disagrees.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub listens: Vec<strict_ear::Listen>,
    /// False when the ear was never scored on real people in this language. Only then the JSON has it.
    #[serde(skip_serializing_if = "Clone::clone")]
    pub measured: bool,
    /// The clip was another sentence than the line that was asked for. Then no word is marked wrong or doubtful, and the
    /// other words are "missing". Only then the JSON has it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub other: bool,
    /// The player was rude, insulted the listener or said sorry, by the word lists of the street. Only for a line
    /// that was sent with `lesson=1`, and only then the JSON has it. It never says which word it was.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tone: Option<Tone>,
    /// Only with the tone "angry": the English meaning of a mild word, for example "donkey", or "beep" for a strong one. The word
    /// itself is "****" in every text of this answer, and `listens` is empty.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub insult: Option<String>,
    /// Only for a line that was sent with `lesson=1`: every number of 10 or more that was said, as a whole. "Two hundred twenty"
    /// is 220, also when the line was "two hundred".
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub prices: Vec<u32>,
    /// What this answer used at Sarvam.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadingMarks {
    pub correct: u32,
    pub in_doubt: Vec<u32>,
    pub skipped: Vec<u32>,
    pub changed: Vec<u32>,
    pub added: Vec<strict_ear::AddedWord>,
    pub seconds: f32,
    pub correct_per_minute: u32,
}

impl From<&strict_ear::Reading> for ReadingMarks {
    fn from(r: &strict_ear::Reading) -> ReadingMarks {
        let r = r.clone();
        ReadingMarks {
            correct: r.correct,
            in_doubt: r.in_doubt,
            skipped: r.skipped,
            changed: r.changed,
            added: r.added,
            seconds: r.seconds,
            correct_per_minute: r.correct_per_minute,
        }
    }
}

/// What an answer, or a whole ride, used at Sarvam. The rupees are our estimate by the price list, and never a bill.
#[derive(Clone, Debug, Serialize)]
pub struct SarvamReceipt {
    pub used: Vec<SarvamUse>,
    pub rupees: f64,
    pub ms: u64,
}

#[derive(Clone, Debug, Serialize)]
pub struct SarvamUse {
    pub product: Product,
    pub calls: u32,
    #[serde(skip_serializing_if = "none")]
    pub seconds: u32,
    #[serde(skip_serializing_if = "none")]
    pub characters: u32,
    #[serde(skip_serializing_if = "none")]
    pub tokens: u32,
    pub rupees: f64,
}

fn none(n: &u32) -> bool {
    *n == 0
}

impl SarvamReceipt {
    pub fn new(bill: &Bill, ms: u64) -> SarvamReceipt {
        // Four digits, as in the header with the price.
        let rupees = |cost: Cost| (cost.rupees() * 1e4).round() / 1e4;
        let used = bill.iter().map(|(product, c)| SarvamUse {
            product, calls: c.calls, seconds: c.seconds, characters: c.chars, tokens: c.tokens, rupees: rupees(c),
        });
        SarvamReceipt { used: used.collect(), rupees: rupees(bill.total()), ms }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct Line {
    pub id: String,
    pub text: String,
    pub roman: String,
    pub meaning: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slow: Option<String>,
    /// Only on a line to say: a word that they missed in an earlier ride, or in a first ride a word that they said in it, exactly
    /// as it stands in `text`. The page can leave a gap there.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recall: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Money {
    pub asked: u32,
    pub fair: u32,
    pub outsider: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub paid: Option<u32>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Misheard {
    pub word: String,
    pub meaning: String,
    pub prop: String,
    /// He made his joke and answered the bid too: the line is not said again.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub answered: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct FixedWord {
    pub meant: String,
    pub roman: String,
    pub kind: SlipKind,
}

#[derive(Clone, Debug, Serialize)]
pub struct Receipt {
    pub paid: u32,
    pub outsider: u32,
    pub fair: u32,
    pub fixed: Vec<FixedWord>,
    pub turns: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct NpcInfo {
    pub id: String,
    pub name: String,
    pub role: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct SceneInfo {
    pub id: String,
    pub city: String,
    pub lang: Lang,
    pub ear: EarState,
    pub title: String,
    pub place: String,
    pub goal: String,
    pub npc: NpcInfo,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum StageName {
    Talk,
    Won,
    Lost,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnOut {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub day: Option<engine::Day>,
    pub session: String,
    pub turn: u32,
    pub scene: SceneInfo,
    pub npc: Line,
    pub say: Vec<Line>,
    pub money: Money,
    pub local: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ear: Option<EarReport>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub misheard: Option<Misheard>,
    /// Only the number did not come through: the player says the price, and nothing else.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub ask_price: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ask: Option<Ask>,
    pub mood: Mood,
    pub turns_left: u32,
    pub stage: StageName,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub receipt: Option<Receipt>,
    /// How the player said it, in their own words. Not there on answers that hold no line of the player.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tone: Option<Tone>,
    /// The words of the player that the character acted on. Not there when nothing was heard, and not for an insult.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard: Option<HeardLine>,
    /// Only in a gentle language: words that sounded different, and nobody could tell.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub not_sure: Vec<Ask>,
    /// Every rude word of this play so far, and what to say in its place.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub manners: Vec<Manner>,
    /// What this answer used at Sarvam.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

/// "Manju heard: ..."
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HeardLine {
    pub text: String,
    pub roman: String,
    /// What the line says, in the player's language, when it was a line of ours and all of it. For another line the app asks
    /// `POST /api/means`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meaning: Option<String>,
    /// English, which speech-to-text writes in the letters of the street: "vil yu". It reads like a mistake, so only its meaning is shown.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub english: bool,
    /// The other word in it, when one word sounded like another one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wrong: Option<HeardWrong>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HeardWrong {
    pub text: String,
    pub roman: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meaning: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Manner {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub said: Option<Phrase>,
    pub say: Phrase,
}

/// A word of `content/tone`. The meaning is in the player's language, or in English when we do not have it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Phrase {
    pub text: String,
    pub roman: String,
    pub meaning: String,
}

/// "Practise your own talk": the person, the goal and the three lines.
#[derive(Clone, Debug, Serialize)]
pub struct OwnTalkOut {
    /// The whole talk under a seal. It comes back with each line.
    pub talk: String,
    pub lang: Lang,
    pub ear: EarState,
    /// Who of our street plays the person.
    pub who: String,
    pub scene: String,
    pub city: String,
    pub role: String,
    pub goal: String,
    pub topic: crate::talk::Topic,
    pub place: crate::talk::Place,
    pub opening: Line,
    pub lines: Vec<Line>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

/// A word of an own talk that sounded like another one.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnWord {
    pub text: String,
    pub roman: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meaning: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard_roman: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heard_meaning: Option<String>,
    pub audio: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fixed: Option<bool>,
    /// Our own sentences hold this word, so the account can ask for it on another day.
    pub practice: bool,
}

/// The last instruction is heard before the visitor can read what it means.
#[derive(Clone, Debug, Serialize)]
pub struct OwnSurprise {
    pub audio: String,
    pub actions: [String; 2],
}

#[derive(Clone, Debug, Serialize)]
pub struct OwnResult {
    pub right: bool,
    pub meaning: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub consequence: Option<String>,
    /// Only the first miss returns another turn.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry: Option<String>,
}

/// One turn of an own talk.
#[derive(Clone, Debug, Serialize)]
pub struct OwnTurn {
    pub talk: String,
    pub step: &'static str,
    /// The line to say now, from 0. 3 when the talk is over.
    pub at: u32,
    pub over: bool,
    /// The lines that were not said yet, from 0. When the talk is over, the app can still send the first one of them.
    pub missed: Vec<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub surprise: Option<OwnSurprise>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub npc: Option<Line>,
    /// The one word to say now.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub word: Option<OwnWord>,
    pub watch: Vec<OwnWord>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ear: Option<EarReport>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sarvam: Option<SarvamReceipt>,
}

/// The `error` names of ApiError.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fail {
    Busy,
    Budget,
    Audio,
    Input,
    Gone,
    Server,
    /// A second photo while the first one is still being read, or right after it.
    Photo,
    /// No words in the script of the street on the photo.
    Words,
    /// The photo cannot be read well enough.
    Unclear,
    /// Sarvam refuses the key that the caller brought.
    Key,
    /// The wallet of the key that the caller brought is empty.
    Wallet,
}

impl Fail {
    pub fn name(self) -> &'static str {
        match self {
            Fail::Busy => "busy",
            Fail::Budget => "budget",
            Fail::Audio => "audio",
            Fail::Input => "input",
            Fail::Gone => "gone",
            Fail::Server => "server",
            Fail::Photo => "photo",
            Fail::Words => "words",
            Fail::Unclear => "unclear",
            Fail::Key => "sarvam_key",
            Fail::Wallet => "sarvam_wallet",
        }
    }

    pub fn status(self) -> u16 {
        match self {
            Fail::Audio | Fail::Input => 400,
            Fail::Wallet => 402,
            Fail::Key => 403,
            Fail::Gone => 410,
            Fail::Words | Fail::Unclear => 422,
            Fail::Budget | Fail::Photo => 429,
            Fail::Busy => 503,
            Fail::Server => 500,
        }
    }
}

/// A failure, with a detail in English for a developer when there is one. The person sees the message for `kind`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failure {
    pub kind: Fail,
    pub detail: Option<String>,
    /// For [`Fail::Words`]: the language whose script is on the photo.
    pub seen: Option<&'static str>,
    /// For [`Fail::Budget`]: whose limit it is, and the seconds until midnight in India.
    pub full: Option<(Full, u32)>,
    /// Sarvam refused the key. It is our fault, until [`Failure::for_payer`] knows that the caller brought it.
    pub refused: bool,
}

impl From<Fail> for Failure {
    fn from(kind: Fail) -> Failure {
        Failure { kind, detail: None, seen: None, full: None, refused: false }
    }
}

impl Failure {
    pub fn with(kind: Fail, detail: impl Into<String>) -> Failure {
        Failure { detail: Some(detail.into()), ..kind.into() }
    }

    /// For [`Fail::Budget`]: does the live voice come back by itself? `closed`: yes, at midnight in India. `used_up`: no.
    pub fn why_closed(&self) -> &'static str {
        if matches!(self.full, Some((Full::Ever, _))) { "used_up" } else { "closed" }
    }

    /// What a refusal of Sarvam means depends on whose key it was. The caller can repair an own key and its wallet (`own`).
    /// A refusal of the key of this site stays a fault of the server.
    pub fn for_payer(self, own: bool) -> Failure {
        match (self.kind, self.full) {
            _ if !own => self,
            _ if self.refused => Fail::Key.into(),
            (Fail::Budget, Some((Full::Ever, _))) => Fail::Wallet.into(),
            _ => self,
        }
    }

    /// The body of ApiError.
    pub fn body(&self, library: &engine::Library, ui: &str) -> serde_json::Value {
        let mut v = serde_json::json!({"error": self.kind.name(), "message": library.error(self.kind.name(), ui)});
        if let Some(d) = &self.detail {
            v["detail"] = d.clone().into();
        }
        if let Some(lang) = self.seen {
            v["seen"] = lang.into();
        }
        if let Some((whose, seconds)) = self.full {
            v["full"] = serde_json::json!(whose);
            if whose != Full::Ever {
                v["retryAfter"] = seconds.into();
            }
        }
        match self.kind {
            Fail::Busy => v["retryAfter"] = 3.into(),
            Fail::Photo => v["retryAfter"] = 10.into(),
            Fail::Budget => {
                v["reason"] = self.why_closed().into();
                if v["reason"] == "used_up" {
                    // "Come back tomorrow" would not be true.
                    v["message"] = reach::line("advice.used_up", speaks(ui).unwrap_or(Lang::En), Lang::En, None).into();
                }
            }
            _ => {}
        }
        v
    }
}

impl From<sarvam::Error> for Failure {
    fn from(e: sarvam::Error) -> Failure {
        use sarvam::Error::*;
        match e {
            Busy { .. } | Timeout => Fail::Busy.into(),
            // Our wallet, not theirs. It is empty until somebody fills it, and that is not at midnight.
            NoCredit => Failure { full: Some((Full::Ever, 0)), ..Fail::Budget.into() },
            Key => Failure { refused: true, ..Failure::with(Fail::Server, "sarvam: 403") },
            // It names no key and holds nothing of the player: a status and Sarvam's own message.
            e => Failure::with(Fail::Server, format!("sarvam: {e}")),
        }
    }
}
