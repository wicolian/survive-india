//! Sending: the calls that the `sarvam` crate does not have.

use futures_util::future::{select, Either};
use sarvam::{Bill, Chat, Cost, Limit, NetError, Product, Reply, Request, Response, Sarvam, Transport, SARVAM};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::cell::RefCell;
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
    bill: RefCell<Bill>,
}

impl<T: Transport + Get> Reach<T> {
    pub fn new(net: T, key: impl Into<String>) -> Reach<T> {
        let (net, key) = (Rc::new(net), key.into());
        Reach { sarvam: Sarvam::new(net.clone(), key.clone()), net, key, base: SARVAM.into(), bill: RefCell::default() }
    }

    /// For a stand-in server.
    pub fn at(mut self, base: &str) -> Reach<T> {
        self.base = base.trim_end_matches('/').into();
        self.sarvam = Sarvam::new(self.net.clone(), self.key.clone()).at(base);
        self
    }

    /// All that this client paid, in micros, also for work that failed in the end.
    pub fn spent(&self) -> u64 {
        self.bill.borrow().total().micros
    }

    /// The same, product by product.
    pub fn bill(&self) -> Bill {
        self.bill.borrow().clone()
    }

    pub(crate) fn paid(&self, product: Product, cost: Cost) -> Cost {
        self.bill.borrow_mut().add(product, cost);
        cost
    }

    pub(crate) async fn chat(&self, ask: Chat<'_>, limit: Limit) -> Result<Reply<String>, sarvam::Error> {
        // About one token for a letter, as the game counts its own chats.
        let size = ask.system.chars().count() + ask.messages.iter().map(|(_, text)| text.chars().count()).sum::<usize>();
        let worst = Cost::chat(size as u32, ask.max_tokens);
        let one = self.sarvam.one();
        let answer = one.chat(ask, limit).await;
        for _ in 0..one.resent() + answer.as_ref().is_err_and(sarvam::Error::may_cost) as u32 {
            self.paid(Product::Sarvam105B, worst);
        }
        let answer = answer?;
        self.paid(Product::Sarvam105B, answer.cost);
        Ok(answer)
    }

    pub(crate) fn now(&self) -> u64 {
        self.net.now_ms()
    }

    fn headers(&self) -> Vec<(&'static str, String)> {
        vec![("api-subscription-key", self.key.clone())]
    }

    /// One POST, and one more when the first got no answer, a 429 or a 5xx. The caller pays for a good answer. Here `price`
    /// is paid for each failed one that may be on the bill.
    pub(crate) async fn post<V: DeserializeOwned>(&self, path: &str, kind: &str, body: &[u8], until: u64, price: (Product, Cost)) -> Result<V, Error> {
        let mut again = true;
        loop {
            let mut headers = self.headers();
            headers.push(("content-type", kind.into()));
            let request = Request { url: format!("{}{path}", self.base), headers, body: body.to_vec() };
            let answer = self.answer(self.net.send(request), until).await;
            if matches!(&answer, Err(Error::Sarvam(e)) if e.may_cost()) {
                self.paid(price.0, price.1);
            }
            match answer {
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
        // 4 rupees for a million tokens in, nothing for the answer.
        let price = |tokens: u64| Cost { micros: tokens * 4, calls: 1, tokens: tokens as u32, ..Cost::default() };
        let worst = (Product::Prism, price(body.chars().count() as u64));
        let mut raw: Value = self.post("/v2/systemone", "application/json", body.as_bytes(), self.now() + limit.ms as u64, worst).await?;
        let cost = self.paid(Product::Prism, price(raw["usage"]["input_tokens"].as_u64().unwrap_or(1000)));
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
