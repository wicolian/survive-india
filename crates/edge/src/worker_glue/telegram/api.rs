//! The token is part of Telegram URLs. Never follow a redirect or propagate
//! transport errors, URLs or Telegram response bodies into logs.
use super::{Fail, Failure, Outcome};
use crate::voice_note::{self, MAX_BYTES};
use futures_util::future::{select, Either};
use futures_util::StreamExt;
use sarvam::wav::Wav;
use serde_json::{json, Value};
use std::pin::pin;
use std::time::Duration;
use worker::{js_sys, wasm_bindgen::JsValue, web_sys, *};

pub(super) struct Bot {
    base: String,
    token: String,
    chat: u64,
}

fn failed<T>(_: T) -> Failure {
    Fail::Server.into()
}

pub(super) async fn bounded(mut stream: ByteStream, limit: usize) -> Outcome<Vec<u8>> {
    let mut bytes = Vec::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(failed)?;
        if chunk.len() > limit - bytes.len() {
            return Err(Fail::Audio.into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

// Include the body in the deadline. A server can send headers and then stall.
async fn fetch(request: Request, expected: Option<usize>) -> Outcome<(u16, Vec<u8>)> {
    let controller = AbortController::default();
    let signal = controller.signal();
    let read = async move {
        let mut response = Fetch::Request(request).send_with_signal(&signal).await.map_err(failed)?;
        let status = response.status_code();
        let limit = if let Some(size) = expected {
            if status != 200 {
                return Err(Fail::Server.into());
            }
            if response.headers().get("content-length").map_err(failed)?.is_some_and(|s| s.parse().ok() != Some(size)) {
                return Err(Fail::Audio.into());
            }
            size.min(MAX_BYTES)
        } else {
            64 * 1024
        };
        let bytes = bounded(response.stream().map_err(failed)?, limit).await?;
        Ok((status, bytes))
    };
    match select(pin!(read), Delay::from(Duration::from_secs(4))).await {
        Either::Left((result, _)) => result,
        Either::Right(_) => {
            controller.abort();
            Err(Fail::Server.into())
        }
    }
}

impl Bot {
    pub fn new(env: &Env, token: String, chat: u64) -> Self {
        let port =
            env.var("TELEGRAM_BASE").ok().and_then(|v| v.to_string().strip_prefix("http://127.0.0.1:")?.parse::<u16>().ok());
        let base = port.map_or_else(|| "https://api.telegram.org".into(), |p| format!("http://127.0.0.1:{p}"));
        Self { base, token, chat }
    }

    async fn send(&self, method: &str, body: JsValue, json: bool) -> Outcome<Value> {
        let url = format!("{}/bot{}/{method}", self.base, self.token);
        let mut init = RequestInit::new();
        init.with_method(Method::Post).with_redirect(RequestRedirect::Manual).with_body(Some(body));
        if json {
            init.with_headers(Headers::from_iter([("content-type", "application/json")]));
        }
        // Telegram may throttle a text followed by a voice note. Only retry
        // an explicit short refusal, never an ambiguous delivery failure.
        for attempt in 0..2 {
            let request = Request::new_with_init(&url, &init).map_err(failed)?;
            let (status, bytes) = fetch(request, None).await?;
            let mut answer: Value = serde_json::from_slice(&bytes).map_err(failed)?;
            if status == 200 && answer["ok"] == true {
                return Ok(answer["result"].take());
            }
            if status == 429 && attempt == 0 {
                if let Some(seconds @ 1..=3) = answer["parameters"]["retry_after"].as_u64() {
                    Delay::from(std::time::Duration::from_secs(seconds)).await;
                    continue;
                }
            }
            break;
        }
        Err(Fail::Server.into())
    }

    pub async fn call(&self, method: &str, mut fields: Value) -> Outcome<Value> {
        if method != "answerCallbackQuery" {
            fields["chat_id"] = self.chat.into();
        }
        self.send(method, fields.to_string().into(), true).await
    }

    pub async fn text(&self, text: &str) -> Outcome<()> {
        self.call("sendMessage", json!({"text":text})).await.map(drop)
    }

    pub async fn voice(&self, mp3: &[u8], caption: &str, rows: Vec<Value>) -> Outcome<()> {
        let form = web_sys::FormData::new().map_err(failed)?;
        form.append_with_str("chat_id", &self.chat.to_string()).map_err(failed)?;
        form.append_with_str("caption", caption).map_err(failed)?;
        if !rows.is_empty() {
            form.append_with_str("reply_markup", &json!({"inline_keyboard": rows}).to_string()).map_err(failed)?;
        }
        let parts = js_sys::Array::of1(&js_sys::Uint8Array::from(mp3));
        let options = web_sys::BlobPropertyBag::new();
        options.set_type("audio/mpeg");
        let blob = web_sys::Blob::new_with_u8_array_sequence_and_options(&parts, &options).map_err(failed)?;
        form.append_with_blob_and_filename("voice", &blob, "ride.mp3").map_err(failed)?;
        self.send("sendVoice", form.into(), false).await.map(drop)
    }

    pub async fn download(&self, file_id: &str, size: usize) -> Outcome<Wav> {
        let file = self.call("getFile", json!({"file_id":file_id})).await?;
        if file["file_size"].as_u64().is_some_and(|s| s != size as u64) {
            return Err(Fail::Audio.into());
        }
        let path = file["file_path"].as_str().ok_or(Fail::Audio)?;
        if path.split('/').any(|part| {
            matches!(part, "" | "." | "..") || !part.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        }) {
            return Err(Fail::Audio.into());
        }
        let url = format!("{}/file/bot{}/{path}", self.base, self.token);
        let mut init = RequestInit::new();
        init.with_redirect(RequestRedirect::Manual);
        let request = Request::new_with_init(&url, &init).map_err(failed)?;
        let (_, bytes) = fetch(request, Some(size)).await?;
        if bytes.len() != size {
            return Err(Fail::Audio.into());
        }
        voice_note::decode(&bytes).ok_or(Fail::Audio.into())
    }
}
