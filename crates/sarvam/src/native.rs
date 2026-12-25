//! For a laptop: real requests with reqwest, and a cache on disk so that a second run costs nothing.

use crate::{NetError, Request, Response, Transport};
use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use std::cell::Cell;
use std::future::Future;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub struct Native {
    http: reqwest::Client,
    cache: Option<PathBuf>,
    /// How many answers came from the disk and cost nothing.
    pub free: Cell<u32>,
}

impl Native {
    pub fn new() -> Native {
        Native { http: reqwest::Client::new(), cache: None, free: Cell::new(0) }
    }

    /// Keeps every good answer in `dir`. The name of a file is the hash of the request, without the key.
    pub fn cached(dir: impl Into<PathBuf>) -> Native {
        Native { cache: Some(dir.into()), ..Native::new() }
    }

    fn file(&self, r: &Request) -> Option<PathBuf> {
        let mut h = Sha256::new();
        h.update(&r.url);
        h.update(r.header("content-type").unwrap_or(""));
        h.update(&r.body);
        let name: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
        Some(self.cache.as_ref()?.join(name))
    }
}

impl Default for Native {
    fn default() -> Native {
        Native::new()
    }
}

/// `SARVAM_API_KEY` from the environment.
pub fn key() -> Option<String> {
    std::env::var("SARVAM_API_KEY").ok().filter(|k| !k.is_empty())
}

impl Transport for Native {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        let file = self.file(&r);
        if let Some(body) = file.as_ref().and_then(|f| std::fs::read(f).ok()) {
            self.free.set(self.free.get() + 1);
            return Ok(Response::whole(200, body));
        }
        // The text of a reqwest error can hold the URL but never a header, so the key stays out of logs.
        let fail = |e: reqwest::Error| NetError(e.to_string());
        let mut call = self.http.post(&r.url);
        for (name, value) in &r.headers {
            call = call.header(*name, value);
        }
        let answer = call.body(r.body).send().await.map_err(fail)?;
        let status = answer.status().as_u16();
        let retry_after = answer.headers().get("retry-after").and_then(|v| v.to_str().ok()?.parse().ok());
        match file {
            Some(file) if (200..300).contains(&status) => {
                let body = answer.bytes().await.map_err(fail)?.to_vec();
                if let Some(dir) = file.parent() {
                    let _ = std::fs::create_dir_all(dir);
                }
                let _ = std::fs::write(&file, &body);
                Ok(Response::whole(200, body))
            }
            _ => {
                let body = answer.bytes_stream().map(move |b| b.map(|b| b.to_vec()).map_err(fail));
                Ok(Response { status, retry_after, body: Box::pin(body) })
            }
        }
    }

    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        tokio::time::sleep(Duration::from_millis(ms as u64))
    }

    fn now_ms(&self) -> u64 {
        SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
    }
}
