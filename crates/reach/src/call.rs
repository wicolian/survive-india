//! Sending: the calls that the `sarvam` crate does not have.

use futures_util::future::{select, Either};
use sarvam::{Cost, Limit, NetError, Request, Response, Sarvam, Transport, SARVAM};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::fmt;
use std::pin::pin;
use std::rc::Rc;
use strict_ear::Lang;

/// A plain GET. The edge has this in a few lines beside its `Transport`.
#[allow(async_fn_in_trait)] // One thread, as in `Transport`.
pub trait Get {
    async fn get(&self, url: &str, headers: &[(&'static str, String)]) -> Result<Response, NetError>;
}

impl<T: Get> Get for Rc<T> {
    async fn get(&self, url: &str, headers: &[(&'static str, String)]) -> Result<Response, NetError> {
        (**self).get(url, headers).await
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum Error {
    /// The file was not sent. The text says what to do.
    File(&'static str),
    /// The photo has no words in the script that was asked for. `seen` is another Indian script that it does have.
    NoWords { seen: Option<Lang> },
    /// The reader mixed the scripts of this photo. Another photo, or the same one again, often works.
    Unclear,
    /// Nobody spoke in this clip.
    Silent,
    Sarvam(sarvam::Error),
}

impl From<sarvam::Error> for Error {
    fn from(e: sarvam::Error) -> Error {
        Error::Sarvam(e)
    }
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
            Error::Sarvam(_) => "try_again",
        }
    }

    /// One line that helps the person with the phone. `lang` is the language that they asked for.
    pub fn advice(&self, lang: Lang) -> String {
        let l = crate::name(lang);
        match self {
            Error::File(why) => format!("{}{}.", why[..1].to_uppercase(), &why[1..]),
            Error::NoWords { seen: None } => format!("Go closer, so that the {l} words fill the photo."),
            Error::NoWords { seen: Some(s) } => format!("This sign is in {}, not {l}. Read it in {0}?", crate::name(*s)),
            Error::Unclear => format!("Hold the phone closer to the {l} column."),
            Error::Silent => "We heard no words. Hold the button and say it again.".into(),
            Error::Sarvam(_) => "Sarvam is busy. Try the same thing again.".into(),
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::File(why) => f.write_str(why),
            Error::NoWords { seen: None } => f.write_str("no words found on this photo"),
            Error::NoWords { seen: Some(l) } => write!(f, "the words on this photo are in another script: {}", crate::name(*l)),
            Error::Unclear => f.write_str("we could not read this photo well enough, try a closer one"),
            Error::Silent => f.write_str("no words in this clip"),
            Error::Sarvam(e) => e.fmt(f),
        }
    }
}

impl std::error::Error for Error {}

pub struct Reach<T> {
    pub(crate) sarvam: Sarvam<Rc<T>>,
    pub(crate) net: Rc<T>,
    key: String,
    base: String,
}

impl<T: Transport + Get> Reach<T> {
    pub fn new(net: T, key: impl Into<String>) -> Reach<T> {
        let (net, key) = (Rc::new(net), key.into());
        Reach { sarvam: Sarvam::new(net.clone(), key.clone()), net, key, base: SARVAM.into() }
    }

    /// For a stand-in server.
    pub fn at(mut self, base: &str) -> Reach<T> {
        self.base = base.trim_end_matches('/').into();
        self.sarvam = Sarvam::new(self.net.clone(), self.key.clone()).at(base);
        self
    }

    pub(crate) fn now(&self) -> u64 {
        self.net.now_ms()
    }

    fn headers(&self) -> Vec<(&'static str, String)> {
        vec![("api-subscription-key", self.key.clone())]
    }

    /// One POST, and one more when the first got no answer, a 429 or a 5xx.
    pub(crate) async fn post<V: DeserializeOwned>(&self, path: &str, kind: &str, body: &[u8], until: u64) -> Result<V, Error> {
        let mut again = true;
        loop {
            let mut headers = self.headers();
            headers.push(("content-type", kind.into()));
            let request = Request { url: format!("{}{path}", self.base), headers, body: body.to_vec() };
            match self.answer(self.net.send(request), until).await {
                Err(Error::Sarvam(sarvam::Error::Network(_) | sarvam::Error::Busy { .. } | sarvam::Error::Server { .. })) if again => {
                    again = false;
                    self.net.sleep(400).await;
                }
                other => return other,
            }
        }
    }

    pub(crate) async fn get<V: DeserializeOwned>(&self, path: &str, until: u64) -> Result<V, Error> {
        let (url, mut headers) = (format!("{}{path}", self.base), self.headers());
        // Without this, results come packed with gzip even to a client that cannot unpack them.
        headers.push(("accept-encoding", "identity".into()));
        self.answer(self.net.get(&url, &headers), until).await
    }

    /// Questions about a text, answered with chances. The answers, by the id of the question.
    pub(crate) async fn prism(&self, state: Value, questions: Value, limit: Limit) -> Result<(Value, Cost), Error> {
        let body = json!({"model": "sarvam-prism", "state": state, "questions": questions}).to_string();
        let mut raw: Value = self.post("/v2/systemone", "application/json", body.as_bytes(), self.now() + limit.ms as u64).await?;
        let tokens = raw["usage"]["input_tokens"].as_u64().unwrap_or(1000);
        // 4 rupees for a million tokens in, nothing for the answer.
        let cost = Cost { micros: tokens * 4, calls: 1, tokens: tokens as u32, ..Cost::default() };
        Ok((raw["answers"].take(), cost))
    }

    async fn answer<V: DeserializeOwned>(
        &self,
        call: impl std::future::Future<Output = Result<Response, NetError>>,
        until: u64,
    ) -> Result<V, Error> {
        let left = until.saturating_sub(self.now()) as u32;
        let whole = async {
            let answer = call.await?;
            let (status, retry_after) = (answer.status, answer.retry_after);
            Ok((status, retry_after, answer.read().await?))
        };
        let (status, retry_after, bytes) = match select(pin!(whole), pin!(self.net.sleep(left))).await {
            Either::Left((answer, _)) => answer.map_err(|NetError(e)| sarvam::Error::Network(e))?,
            Either::Right(_) => return Err(sarvam::Error::Timeout.into()),
        };
        Err(Error::Sarvam(match status {
            200..=299 => return serde_json::from_slice(&bytes).map_err(|e| sarvam::Error::Shape(e.to_string()).into()),
            429 => sarvam::Error::Busy { retry_after },
            402 => sarvam::Error::NoCredit,
            401 | 403 => sarvam::Error::Key,
            400..=499 => {
                let v: Value = serde_json::from_slice(&bytes).unwrap_or_default();
                let message = v["error"]["message"].as_str().unwrap_or("no reason given").chars().take(300).collect();
                sarvam::Error::Refused { status, message }
            }
            _ => sarvam::Error::Server { status },
        }))
    }
}

/// A price per call or per page, in rupees for 1,000.
pub(crate) fn price(rupees_for_1000: u64) -> Cost {
    Cost { micros: rupees_for_1000 * 1000, calls: 1, ..Cost::default() }
}

/// multipart/form-data with one file. The boundary comes from the content, so equal forms are equal bytes and a cache
/// can use them as a key.
pub(crate) fn form(fields: &[(&str, &str)], file: (&str, &str, &[u8])) -> (String, Vec<u8>) {
    let (name, kind, bytes) = file;
    let mut hash = 0xcbf2_9ce4_8422_2325_u64;
    for b in fields.iter().flat_map(|(n, v)| n.bytes().chain(v.bytes())).chain(bytes.iter().copied()) {
        hash = (hash ^ b as u64).wrapping_mul(0x0100_0000_01b3);
    }
    let line = format!("reach-{hash:016x}-{:x}", bytes.len());
    let mut body = Vec::with_capacity(bytes.len() + 1024);
    for (n, v) in fields {
        body.extend(format!("--{line}\r\nContent-Disposition: form-data; name=\"{n}\"\r\n\r\n{v}\r\n").bytes());
    }
    body.extend(format!("--{line}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: {kind}\r\n\r\n").bytes());
    body.extend(bytes);
    body.extend(format!("\r\n--{line}--\r\n").bytes());
    (format!("multipart/form-data; boundary={line}"), body)
}
