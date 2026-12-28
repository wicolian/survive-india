use crate::multipart::Form;
use crate::{Bytes, Cost, NetError, Request, Response, Transport};
use futures_util::future::{select, Either};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::Cell;
use std::fmt;
use std::pin::pin;

pub const SARVAM: &str = "https://api.sarvam.ai";
pub const EARS: &str = "saaras:v4";
pub const VOICE: &str = "bulbul:v4-flash";
pub const TALK: &str = "sarvam-105b-conversations";
/// Token Factory, the model service of Sarvam. Every chat goes here.
const TOKEN_FACTORY_CHAT: &str = "/v2/chat/completions";

#[derive(Clone, Debug, PartialEq)]
pub enum Error {
    /// We refused to send it: too long, or empty.
    Input(&'static str),
    /// No answer in the time we gave it.
    Timeout,
    Network(String),
    /// 429, after every try.
    Busy { retry_after: Option<f32> },
    /// 402: the wallet is empty.
    NoCredit,
    /// 401 or 403: the key is missing or wrong.
    Key,
    /// Any other 4xx. The message is Sarvam's own.
    Refused { status: u16, message: String },
    Server { status: u16 },
    /// The model used all of `max_tokens` before its answer was complete.
    Cut,
    /// It answered, but not in the shape of the docs.
    Shape(String),
}

impl Error {
    /// Could Sarvam have charged for this call? When we cannot know, the answer is yes.
    pub fn may_cost(&self) -> bool {
        matches!(self, Error::Timeout | Error::Network(_) | Error::Cut | Error::Shape(_) | Error::Server { .. })
    }

    fn worth_a_retry(&self) -> bool {
        matches!(self, Error::Network(_) | Error::Busy { .. } | Error::Server { .. })
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Input(why) => write!(f, "not sent: {why}"),
            Error::Timeout => write!(f, "no answer in time"),
            Error::Network(e) => write!(f, "network: {e}"),
            Error::Busy { .. } => write!(f, "too many requests (429)"),
            Error::NoCredit => write!(f, "the Sarvam wallet is empty (402)"),
            Error::Key => write!(f, "the Sarvam key is missing or wrong"),
            Error::Refused { status, message } => write!(f, "refused ({status}): {message}"),
            Error::Server { status } => write!(f, "Sarvam had a fault ({status})"),
            Error::Cut => write!(f, "the answer was cut off at its longest length"),
            Error::Shape(what) => write!(f, "an answer in an unknown shape: {what}"),
        }
    }
}

impl std::error::Error for Error {}

/// How long the whole call may take, retries and waits included, and how many times it may be sent.
#[derive(Clone, Copy, Debug)]
pub struct Limit {
    pub ms: u32,
    pub tries: u32,
}

impl Limit {
    pub const fn new(ms: u32, tries: u32) -> Limit {
        Limit { ms, tries }
    }
}

/// An answer, what it cost, and how long it took.
#[derive(Clone, Debug, PartialEq)]
pub struct Reply<T> {
    pub value: T,
    pub cost: Cost,
    pub ms: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    Transcribe,
    Verbatim,
    Translit,
    Codemix,
}

impl Mode {
    pub fn name(self) -> &'static str {
        match self {
            Mode::Transcribe => "transcribe",
            Mode::Verbatim => "verbatim",
            Mode::Translit => "translit",
            Mode::Codemix => "codemix",
        }
    }
}

pub struct Listen<'a> {
    /// A whole WAV file.
    pub wav: Vec<u8>,
    pub seconds: f32,
    /// "kn-IN", or "unknown" to let Sarvam find it.
    pub lang: &'a str,
    pub mode: Mode,
    pub keyterms: &'a [String],
    pub times: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Heard {
    pub text: String,
    pub lang: Option<String>,
    /// Empty when times were not asked for. A word that Sarvam could not time is left out.
    pub words: Vec<TimedWord>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct TimedWord {
    pub text: String,
    pub start: f32,
    pub end: f32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Codec {
    Wav,
    /// 22,050 Hz at 64 kbit/s: small, and nothing above 10 kHz.
    Mp3,
    /// 24,000 Hz, the most that Bulbul streams, at 128 kbit/s.
    ClearMp3,
}

impl Codec {
    fn name(self) -> &'static str {
        match self {
            Codec::Wav => "wav",
            Codec::Mp3 | Codec::ClearMp3 => "mp3",
        }
    }
}

pub struct Speak<'a> {
    pub text: &'a str,
    pub lang: &'a str,
    pub model: &'a str,
    pub speaker: &'a str,
    /// 0.5 to 2, 1 is normal.
    pub pace: f32,
    pub codec: Codec,
}

/// How a line is acted. Bulbul has no way to mark one word, these are for the whole line.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Acting {
    /// -0.5 to 0.5, 0 is normal.
    pub pitch: f32,
    /// 0.1 to 2.5, 1 is normal.
    pub loudness: f32,
    /// 0.01 to 1. Higher is livelier, 0.6 is Sarvam's own.
    pub temperature: f32,
}

pub struct CopyVoice<'a> {
    pub text: &'a str,
    pub lang: &'a str,
    /// 15 seconds at most, one speaker. Sent inside the request. Nothing is saved at Sarvam.
    pub sample: Vec<u8>,
    pub pace: f32,
}

pub struct Chat<'a> {
    pub model: &'a str,
    pub system: &'a str,
    /// Role ("user" or "assistant") and text.
    pub messages: &'a [(&'static str, String)],
    pub max_tokens: u32,
    pub temperature: f32,
    /// A JSON schema. The answer is then JSON in this shape.
    pub schema: Option<Value>,
}

pub struct Sarvam<T> {
    pub net: T,
    base: String,
    key: String,
    resent: Cell<u32>,
}

impl<T: Transport> Sarvam<T> {
    pub fn new(net: T, key: impl Into<String>) -> Self {
        Sarvam { net, base: SARVAM.into(), key: key.into(), resent: Cell::new(0) }
    }

    /// The same client for one call. When calls run at the same time, each counts its own second tries.
    pub fn one(&self) -> Sarvam<&T> {
        Sarvam { net: &self.net, base: self.base.clone(), key: self.key.clone(), resent: Cell::new(0) }
    }

    /// How many calls were sent again since the last time you asked, after an answer that may be on the bill too.
    pub fn resent(&self) -> u32 {
        self.resent.take()
    }

    /// How many calls may be on the bill for this answer: the ones that were sent again, and the last one.
    pub fn charged<V>(&self, answer: &Result<Reply<V>, Error>) -> u64 {
        self.resent() as u64 + answer.as_ref().err().is_none_or(Error::may_cost) as u64
    }

    /// For the mock server.
    pub fn at(mut self, base: impl Into<String>) -> Self {
        self.base = base.into().trim_end_matches('/').to_string();
        self
    }

    pub async fn listen(&self, ask: Listen<'_>, limit: Limit) -> Result<Reply<Heard>, Error> {
        if ask.keyterms.len() > 50 || ask.keyterms.iter().any(|k| k.chars().count() > 64) {
            return Err(Error::Input("at most 50 key terms of 64 characters"));
        }
        let mut form = Form::new()
            .text("model", EARS)
            .text("mode", ask.mode.name())
            .text("language_code", ask.lang);
        if ask.times {
            form = form.text("timestamp_granularity", "word");
        }
        if !ask.keyterms.is_empty() {
            // Sarvam refuses the whole listen when one term is there twice.
            let mut terms: Vec<&str> = Vec::new();
            for term in ask.keyterms.iter().map(|t| t.trim()).filter(|t| !t.is_empty()) {
                if !terms.iter().any(|t| t.to_lowercase() == term.to_lowercase()) {
                    terms.push(term);
                }
            }
            form = form.text("keyterms", json!(terms).to_string());
        }
        let cost = Cost::listen(ask.seconds);
        let (kind, body) = form.wav("file", ask.wav).finish();
        let (bytes, ms) = self.whole("/speech-to-text", kind, body, limit).await?;

        #[derive(Deserialize)]
        struct Raw {
            transcript: String,
            language_code: Option<String>,
            #[serde(default)]
            words: Option<Vec<RawWord>>,
        }
        #[derive(Deserialize)]
        struct RawWord {
            text: String,
            start: Option<f32>,
            end: Option<f32>,
        }
        let raw: Raw = parse(&bytes)?;
        let words = raw.words.unwrap_or_default().into_iter();
        let words = words.filter_map(|w| Some(TimedWord { text: w.text, start: w.start?, end: w.end? })).collect();
        Ok(Reply { value: Heard { text: raw.transcript.trim().into(), lang: raw.language_code, words }, cost, ms })
    }

    /// The whole sound at once.
    pub async fn speak(&self, ask: Speak<'_>, limit: Limit) -> Result<Reply<Vec<u8>>, Error> {
        self.act(ask, None, limit).await
    }

    /// The same, with feeling.
    pub async fn act(&self, ask: Speak<'_>, acting: Option<Acting>, limit: Limit) -> Result<Reply<Vec<u8>>, Error> {
        let cost = Cost::speak(ask.text, ask.model);
        let (bytes, ms) = self.whole("/text-to-speech/stream", JSON.into(), speech(&ask, acting)?, limit).await?;
        if bytes.len() < 100 {
            return Err(Error::Shape("a voice with no sound".into()));
        }
        Ok(Reply { value: bytes, cost, ms })
    }

    /// The sound while it is made. `limit` counts until the first byte can be read.
    pub async fn speak_stream(&self, ask: Speak<'_>, limit: Limit) -> Result<Reply<Bytes>, Error> {
        let cost = Cost::speak(ask.text, ask.model);
        let start = self.net.now_ms();
        let answer = self.send("/text-to-speech/stream", JSON.into(), speech(&ask, None)?, limit).await?;
        Ok(Reply { value: answer.body, cost, ms: self.since(start) })
    }

    pub async fn translate(&self, text: &str, from: &str, to: &str, limit: Limit) -> Result<Reply<String>, Error> {
        self.translated(text, from, to, json!({"model": "sarvam-translate:v1"}), limit).await
    }

    /// The same in everyday words. Mayura also knows Hindi or English that is written in the letters of another language.
    pub async fn say_plainly(&self, text: &str, from: &str, to: &str, limit: Limit) -> Result<Reply<String>, Error> {
        self.translated(text, from, to, json!({"model": "mayura:v1", "mode": "modern-colloquial"}), limit).await
    }

    async fn translated(&self, text: &str, from: &str, to: &str, mut body: Value, limit: Limit) -> Result<Reply<String>, Error> {
        if text.trim().is_empty() || text.chars().count() > 2000 {
            return Err(Error::Input("translation takes 1 to 2,000 characters"));
        }
        (body["input"], body["source_language_code"], body["target_language_code"]) = (json!(text), json!(from), json!(to));
        let (bytes, ms) = self.whole("/translate", JSON.into(), body.to_string().into_bytes(), limit).await?;
        #[derive(Deserialize)]
        struct Raw {
            translated_text: String,
        }
        let raw: Raw = parse(&bytes)?;
        Ok(Reply { value: raw.translated_text.trim().into(), cost: Cost::translate(text), ms })
    }

    /// Do the two texts of each pair mean the same? From 0, no, to 1, yes. Sarvam Prism answers all of them at once.
    pub async fn alike(&self, pairs: &[(&str, &str)], limit: Limit) -> Result<Reply<Vec<f64>>, Error> {
        let (mut state, mut questions) = (serde_json::Map::new(), vec![]);
        for (i, (said, line)) in pairs.iter().enumerate() {
            state.insert(format!("said{i}"), json!(said));
            state.insert(format!("line{i}"), json!(line));
            questions.push(format!("Do `said{i}` and `line{i}` mean the same?"));
        }
        self.prism(Value::Object(state), &questions, limit).await
    }

    /// One probability per question, in the caller's order. A partial answer is a failure.
    pub async fn prism(&self, state: Value, prompts: &[String], limit: Limit) -> Result<Reply<Vec<f64>>, Error> {
        let questions: serde_json::Map<_, _> = prompts.iter().enumerate()
            .map(|(i, q)| (format!("q{i}"), json!({"type": "noul", "instructions": q}))).collect();
        let body = json!({"model": "sarvam-prism", "state": state, "questions": questions}).to_string();
        let (bytes, ms) = self.whole("/v2/systemone", JSON.into(), body.clone().into_bytes(), limit).await?;
        let raw: Value = parse(&bytes)?;
        let value = (0..prompts.len()).map(|i| raw["answers"][format!("q{i}")]["noul"].as_f64()).collect::<Option<Vec<_>>>();
        let value = value.ok_or_else(|| Error::Shape("Prism left a question without an answer".into()))?;
        Ok(Reply { value, cost: Cost::asked(raw["usage"]["input_tokens"].as_u64().unwrap_or(body.len() as u64)), ms })
    }

    pub async fn chat(&self, ask: Chat<'_>, limit: Limit) -> Result<Reply<String>, Error> {
        let mut messages = vec![json!({"role": "system", "content": ask.system})];
        messages.extend(ask.messages.iter().map(|(role, text)| json!({"role": role, "content": text})));
        let mut body = json!({
            "model": ask.model, "messages": messages, "max_tokens": ask.max_tokens, "temperature": ask.temperature,
        });
        if ask.model == "sarvam-105b" {
            // It thinks by default, and the thinking eats `max_tokens`.
            body["reasoning_effort"] = Value::Null;
        }
        if let Some(schema) = ask.schema {
            body["response_format"] =
                json!({"type": "json_schema", "json_schema": {"name": "answer", "strict": true, "schema": schema}});
        }
        let (bytes, ms) = self.whole(TOKEN_FACTORY_CHAT, JSON.into(), body.to_string().into_bytes(), limit).await?;
        #[derive(Deserialize)]
        struct Raw {
            choices: Vec<Choice>,
            usage: Option<Usage>,
        }
        #[derive(Deserialize)]
        struct Choice {
            message: Message,
            finish_reason: Option<String>,
        }
        #[derive(Deserialize)]
        struct Message {
            content: Option<String>,
        }
        #[derive(Deserialize)]
        struct Usage {
            prompt_tokens: u32,
            completion_tokens: u32,
        }
        let raw: Raw = parse(&bytes)?;
        let cost = match raw.usage {
            Some(u) => Cost::chat(u.prompt_tokens, u.completion_tokens),
            None => Cost::chat(body.to_string().chars().count() as u32, ask.max_tokens),
        };
        let choice = raw.choices.into_iter().next();
        if choice.as_ref().is_some_and(|c| c.finish_reason.as_deref() == Some("length")) {
            return Err(Error::Cut);
        }
        let text = choice.and_then(|c| c.message.content).unwrap_or_default();
        if text.trim().is_empty() {
            return Err(Error::Shape("a chat answer with no text".into()));
        }
        Ok(Reply { value: text.trim().into(), cost, ms })
    }

    /// Says a line in the voice of the sample. Call it only for the speaker's own voice, after a clear yes.
    pub async fn copy_voice(&self, ask: CopyVoice<'_>, limit: Limit) -> Result<Reply<Vec<u8>>, Error> {
        if ask.text.trim().is_empty() || ask.text.chars().count() > 1000 {
            return Err(Error::Input("a voice copy takes 1 to 1,000 characters"));
        }
        let cost = Cost::copy_voice(ask.text);
        let (kind, body) = Form::new()
            .text("text", ask.text)
            .text("language_code", ask.lang)
            .text("pace", ask.pace.to_string())
            .text("output_audio_codec", "mp3")
            .wav("ref_audio", ask.sample)
            .finish();
        let (bytes, ms) = self.whole("/voices/clone/stream", kind, body, limit).await?;
        if bytes.len() < 100 {
            return Err(Error::Shape("a voice with no sound".into()));
        }
        Ok(Reply { value: bytes, cost, ms })
    }

    fn since(&self, start: u64) -> u32 {
        self.net.now_ms().saturating_sub(start) as u32
    }

    async fn whole(&self, path: &str, kind: String, body: Vec<u8>, limit: Limit) -> Result<(Vec<u8>, u32), Error> {
        let start = self.net.now_ms();
        let answer = self.send(path, kind, body, limit).await?;
        let left = limit.ms.saturating_sub(self.since(start));
        let bytes = match select(pin!(answer.read()), pin!(self.net.sleep(left))).await {
            Either::Left((bytes, _)) => bytes.map_err(|NetError(e)| Error::Network(e))?,
            Either::Right(_) => return Err(Error::Timeout),
        };
        Ok((bytes, self.since(start)))
    }

    /// Sends until it works, the tries are used, or the time is over.
    async fn send(&self, path: &str, kind: String, body: Vec<u8>, limit: Limit) -> Result<Response, Error> {
        let start = self.net.now_ms();
        let request = Request {
            url: format!("{}{path}", self.base),
            headers: vec![("api-subscription-key", self.key.clone()), ("content-type", kind)],
            body,
        };
        let mut sent = 0;
        loop {
            let left = limit.ms.saturating_sub(self.since(start));
            if left == 0 {
                return Err(Error::Timeout);
            }
            sent += 1;
            let error = match select(pin!(self.net.send(request.clone())), pin!(self.net.sleep(left))).await {
                Either::Right(_) => return Err(Error::Timeout),
                Either::Left((Err(NetError(e)), _)) => Error::Network(e),
                Either::Left((Ok(answer), _)) if (200..300).contains(&answer.status) => return Ok(answer),
                Either::Left((Ok(answer), _)) => refusal(answer).await,
            };
            if !error.worth_a_retry() || sent >= limit.tries {
                return Err(error);
            }
            // 150, 300, 600 ... and up to a third more, so that parallel calls do not come back together.
            let step = 150u32 << (sent - 1).min(5);
            let mut wait = step + (self.net.now_ms() % (step as u64 / 3)) as u32;
            if let Error::Busy { retry_after: Some(s) } = &error {
                wait = wait.max((s * 1000.0) as u32);
            }
            if self.since(start).saturating_add(wait) >= limit.ms {
                return Err(error);
            }
            self.net.sleep(wait).await;
            if error.may_cost() {
                self.resent.set(self.resent.get() + 1);
            }
        }
    }
}

const JSON: &str = "application/json";

fn speech(ask: &Speak<'_>, acting: Option<Acting>) -> Result<Vec<u8>, Error> {
    if ask.text.trim().is_empty() || ask.text.chars().count() > 3500 {
        return Err(Error::Input("a voice takes 1 to 3,500 characters"));
    }
    let mut body = json!({
        "text": ask.text, "language_code": ask.lang, "model": ask.model, "speaker": ask.speaker,
        "pace": hundredths(ask.pace), "output_audio_codec": ask.codec.name(),
    });
    if let Some(a) = acting {
        body["pitch"] = json!(hundredths(a.pitch));
        body["loudness"] = json!(hundredths(a.loudness));
        body["temperature"] = json!(hundredths(a.temperature));
    }
    match ask.codec {
        Codec::Wav => {}
        Codec::Mp3 => body["output_audio_bitrate"] = json!("64k"),
        Codec::ClearMp3 => {
            body["output_audio_bitrate"] = json!("128k");
            body["speech_sample_rate"] = json!(24_000);
        }
    }
    Ok(body.to_string().into_bytes())
}

/// 0.8 as an f32 would be sent as 0.800000011920929.
fn hundredths(x: f32) -> f64 {
    (x * 100.0).round() as f64 / 100.0
}

fn parse<'a, V: Deserialize<'a>>(bytes: &'a [u8]) -> Result<V, Error> {
    serde_json::from_slice(bytes).map_err(|e| Error::Shape(e.to_string()))
}

async fn refusal(mut answer: Response) -> Error {
    match answer.status {
        429 => Error::Busy { retry_after: answer.retry_after },
        402 => Error::NoCredit,
        401 | 403 => Error::Key,
        status @ 400..=499 => {
            let first = answer.body.next().await.and_then(Result::ok).unwrap_or_default();
            let v: Value = serde_json::from_slice(&first).unwrap_or_default();
            let message = v["error"]["message"].as_str().unwrap_or("no reason given");
            Error::Refused { status, message: message.chars().take(300).collect() }
        }
        status => Error::Server { status },
    }
}
