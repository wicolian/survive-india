//! For a laptop: real requests, and a cache on disk so that a second run costs nothing.

use crate::Get;
use sarvam::{NetError, Request, Response, Transport};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::cell::RefCell;
use std::future::Future;
use std::path::PathBuf;

pub use sarvam::native::key;

pub struct Native {
    posts: sarvam::native::Native,
    http: reqwest::Client,
    cache: PathBuf,
    /// Only the cache answers. A run that would cost money fails instead.
    pub offline: bool,
    /// Every answer of this run: the path and the body. The tests replay these.
    pub tape: RefCell<Vec<Value>>,
}

impl Native {
    pub fn cached(dir: impl Into<PathBuf>) -> Native {
        let (posts, http) = (sarvam::native::Native::new(), reqwest::Client::new());
        Native { posts, http, cache: dir.into(), offline: false, tape: RefCell::default() }
    }

    /// The name of a file is the hash of the request, without the key.
    fn file(&self, parts: &[&[u8]]) -> PathBuf {
        let mut h = Sha256::new();
        parts.iter().for_each(|p| h.update(p));
        self.cache.join(h.finalize().iter().map(|b| format!("{b:02x}")).collect::<String>())
    }

    fn known(&self, file: &PathBuf, url: &str) -> Result<Option<Response>, NetError> {
        match std::fs::read(file) {
            Ok(body) => Ok(Some(self.note(url, 200, body))),
            Err(_) if self.offline => Err(NetError(format!("offline, and not in the cache: {url}"))),
            Err(_) => Ok(None),
        }
    }

    fn keep(&self, file: &PathBuf, body: &[u8]) {
        let _ = std::fs::create_dir_all(&self.cache);
        let _ = std::fs::write(file, body);
    }

    fn note(&self, url: &str, status: u16, body: Vec<u8>) -> Response {
        let path = url.splitn(4, '/').nth(3).unwrap_or_default();
        if let Ok(mut v) = serde_json::from_slice::<Value>(&body) {
            forget_links(&mut v);
            self.tape.borrow_mut().push(json!({"path": path, "body": v}));
        }
        Response::whole(status, body)
    }
}

/// Document AI sends signed links to the photo with each result. They open it for anybody until they expire, so they must
/// not reach a file that we keep in the repo.
fn forget_links(v: &mut Value) {
    match v {
        Value::Object(all) => {
            all.remove("source_file");
            all.remove("source_map");
            all.values_mut().for_each(forget_links);
        }
        Value::Array(all) => all.iter_mut().for_each(forget_links),
        _ => {}
    }
}

impl Transport for Native {
    async fn send(&self, request: Request) -> Result<Response, NetError> {
        let url = request.url.clone();
        let file = self.file(&[url.as_bytes(), request.header("content-type").unwrap_or("").as_bytes(), &request.body]);
        if let Some(answer) = self.known(&file, &url)? {
            return Ok(answer);
        }
        let answer = self.posts.send(request).await?;
        let (status, body) = (answer.status, answer.read().await?);
        // A new job is a 201, and it has its price too.
        if (200..300).contains(&status) {
            self.keep(&file, &body);
        }
        Ok(self.note(&url, status, body))
    }

    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        self.posts.sleep(ms)
    }

    fn now_ms(&self) -> u64 {
        self.posts.now_ms()
    }
}

impl Get for Native {
    async fn get(&self, url: &str, headers: &[(&'static str, String)]) -> Result<Response, NetError> {
        let file = self.file(&[url.as_bytes()]);
        if let Some(answer) = self.known(&file, url)? {
            return Ok(answer);
        }
        let fail = |e: reqwest::Error| NetError(e.to_string());
        let mut call = self.http.get(url);
        for (name, value) in headers {
            call = call.header(*name, value);
        }
        let answer = call.send().await.map_err(fail)?;
        let status = answer.status().as_u16();
        let body = answer.bytes().await.map_err(fail)?.to_vec();
        // The status of a job that still runs must be asked for again.
        let v: Value = serde_json::from_slice(&body).unwrap_or_default();
        let over = url.ends_with("/results") || matches!(v["status"].as_str(), Some("completed" | "partially_completed"));
        if status == 200 && over {
            self.keep(&file, &body);
        }
        Ok(self.note(url, status, body))
    }
}
