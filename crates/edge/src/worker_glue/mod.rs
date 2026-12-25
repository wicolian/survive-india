//! Everything that knows about Cloudflare: routes, Durable Objects, and the way out to Sarvam.

mod net;
mod objects;

use crate::contract::{Fail, Failure};
use crate::desk::{lang, LONGEST_PASSAGE, MOST_WORDS};
use crate::play::scene_info;
use crate::sound::{Signer, PATH};
use crate::street::LARGEST_PHOTO;
use engine::{Library, EN};
use net::Net;
use sarvam::Sarvam;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::cell::OnceCell;
use std::rc::Rc;
use worker::*;

const LARGEST_CLIP: usize = 400 * 1024;
/// A passage for /v1/ear.
const LARGEST_PASSAGE: usize = 1024 * 1024;
const LARGEST_SAMPLE: usize = 500 * 1024;
/// The header with the price of an answer. A sound from the store has none.
pub(crate) const RUPEES: &str = "x-sarvam-rupees";

/// What every request needs. Made once for each isolate.
///
/// The content is read before the first request comes, so no player waits for it.
pub(crate) struct Shop {
    key: String,
    base: String,
    pub library: Rc<Library>,
    pub signer: Signer,
}

thread_local! {
    static SHOP: OnceCell<Rc<Shop>> = const { OnceCell::new() };
    static LIBRARY: Rc<Library> = Rc::new(Library::built_in());
}

#[event(start)]
fn read_the_content() {
    LIBRARY.with(|l| {
        for p in &l.problems {
            console_error!("content: {p}");
        }
    });
}

pub(crate) fn shop(env: &Env) -> std::result::Result<Rc<Shop>, Failure> {
    SHOP.with(|cell| {
        if let Some(shop) = cell.get() {
            return Ok(shop.clone());
        }
        let library = LIBRARY.with(Rc::clone);
        // The mock is for a developer's own machine. The key goes to Sarvam and to nobody else.
        let mock = env.var("SARVAM_BASE").ok().map(|v| v.to_string()).filter(|u| u.starts_with("http://127.0.0.1:"));
        let (key, base) = match mock {
            Some(base) => ("mock".to_string(), base),
            None => {
                let key = env.secret("SARVAM_API_KEY").map_err(|_| Failure::with(Fail::Server, "SARVAM_API_KEY is not set"))?;
                (key.to_string(), sarvam::SARVAM.to_string())
            }
        };
        let shop = Rc::new(Shop { signer: Signer::new(&key), key, base, library });
        Ok(cell.get_or_init(|| shop).clone())
    })
}

impl Shop {
    /// A new client for each request, because the count of its calls is for one request.
    pub fn sarvam(&self, env: &Env) -> Sarvam<Net> {
        Sarvam::new(Net::with_relays(env), self.key.clone()).at(self.base.clone())
    }

    pub fn reach(&self, env: &Env) -> reach::Reach<Net> {
        reach::Reach::new(Net::with_relays(env), self.key.clone()).at(&self.base)
    }
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, _: Context) -> Result<Response> {
    let path = req.path();
    if !path.starts_with("/api/") && !path.starts_with("/v1/") {
        return env.assets("ASSETS")?.fetch_request(req).await;
    }
    if req.method() == Method::Options {
        return open_to_all(Response::empty()?.with_status(204));
    }
    let ui = req.query::<Ui>().ok().and_then(|u| u.ui).filter(|u| lang(u).is_some()).unwrap_or_else(|| EN.into());
    let (ui, answer) = route(req, &path, &env, ui).await;
    open_to_all(match answer {
        Ok(r) => r,
        Err(f) => refuse(&f, &ui)?,
    })
}

#[derive(Deserialize)]
struct Ui {
    ui: Option<String>,
}

pub(crate) fn refuse(f: &Failure, ui: &str) -> Result<Response> {
    if f.kind == Fail::Server {
        console_error!("server error: {}", f.detail.as_deref().unwrap_or("no detail"));
    }
    let body = LIBRARY.with(|l| f.body(l, ui));
    Ok(Response::from_json(&body)?.with_status(f.kind.status()))
}

/// Any site may call the API: there are no cookies and no accounts to protect.
fn open_to_all(r: Response) -> Result<Response> {
    // The headers of an answer that came from a Durable Object are locked, so this is a new set.
    let h = Headers::new();
    for (name, value) in r.headers() {
        h.set(&name, &value)?;
    }
    h.set("access-control-allow-origin", "*")?;
    h.set("access-control-allow-methods", "GET, POST, OPTIONS")?;
    h.set("access-control-allow-headers", "content-type")?;
    h.set("access-control-expose-headers", &format!("{RUPEES}, server-timing"))?;
    h.set("access-control-max-age", "86400")?;
    if h.get("cache-control")?.is_none() {
        h.set("cache-control", "no-store")?;
    }
    Ok(r.with_headers(h))
}

type Answer = std::result::Result<Response, Failure>;

pub(crate) fn broken(e: Error) -> Failure {
    Failure::with(Fail::Server, e.to_string())
}

/// Gives back the language of the player too, because the form can hold a better one than the link.
async fn route(req: Request, path: &str, env: &Env, ui: String) -> (String, Answer) {
    let address = address(&req, env);
    match (req.method(), path) {
        (Method::Get, "/api/scenes") => {
            let all: Vec<_> = LIBRARY.with(|l| l.scenes.iter().map(|s| scene_info(s, &ui)).collect());
            (ui, Response::from_json(&all).map_err(broken))
        }
        (Method::Get, p) if p.starts_with(PATH) => {
            let answer = objects::sound(env, &p[PATH.len()..], &address).await;
            (ui, answer)
        }
        (Method::Post, "/api/start") => start(req, env, &address, ui).await,
        (Method::Post, "/v1/ear") => ear(req, env, &address, ui).await,
        (Method::Post, "/v1/street") => street(req, env, &address, ui).await,
        (Method::Post, "/api/turn") => (ui, turn(req, env, &address, "turn").await),
        (Method::Post, "/api/drill") => (ui, turn(req, env, &address, "drill").await),
        (Method::Post, "/api/voice") => (ui, turn(req, env, &address, "voice").await),
        _ => (ui, Err(Failure::with(Fail::Input, "no such path"))),
    }
}

/// Who asks, for the spend guard. It is a hash, so no address is stored. IPv6 homes own a /64, so that is one address.
fn address(req: &Request, env: &Env) -> String {
    let ip = req.headers().get("cf-connecting-ip").ok().flatten().unwrap_or_else(|| "none".into());
    let ip = match ip.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V6(v6)) => format!("{:?}", &v6.segments()[..4]),
        _ => ip,
    };
    let salt = env.secret("SARVAM_API_KEY").map(|s| s.to_string()).unwrap_or_default();
    hex(&Sha256::new().chain_update(salt).chain_update(ip).finalize()[..8])
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[derive(Deserialize)]
struct StartAsk {
    city: String,
    scene: Option<String>,
    ui: Option<String>,
}

async fn start(mut req: Request, env: &Env, address: &str, ui: String) -> (String, Answer) {
    let Ok(ask) = req.json::<StartAsk>().await else {
        return (ui, Err(Failure::with(Fail::Input, "send { city, scene?, ui }")));
    };
    let ui = ask.ui.filter(|u| lang(u).is_some()).unwrap_or(ui);
    let answer = async {
        let library = LIBRARY.with(Rc::clone);
        let scene = library.in_city(&ask.city, ask.scene.as_deref()).ok_or_else(|| Failure::with(Fail::Input, "no such city or scene"))?;
        let mut id = [0u8; 16];
        getrandom::fill(&mut id).map_err(|e| Failure::with(Fail::Server, e.to_string()))?;
        objects::ask_session(env, &hex(&id), "start", &[("scene", &scene.id), ("ui", &ui), ("address", address)], vec![]).await
    };
    let answer = answer.await;
    (ui, answer)
}

/// The fields and files of a form, with the size of a file checked before it is read.
struct Fields(FormData);

impl Fields {
    async fn read(req: &mut Request, largest: usize) -> std::result::Result<Fields, Failure> {
        let size = req.headers().get("content-length").ok().flatten().and_then(|v| v.parse::<usize>().ok());
        if size.is_some_and(|s| s > largest + 16 * 1024) {
            return Err(Failure::with(Fail::Audio, format!("the audio must be smaller than {} KB", largest / 1024)));
        }
        let form = req.form_data().await.map_err(|_| Failure::with(Fail::Input, "send multipart/form-data"))?;
        Ok(Fields(form))
    }

    fn text(&self, name: &str) -> Option<String> {
        self.0.get_field(name).map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
    }

    fn need(&self, name: &str) -> std::result::Result<String, Failure> {
        self.text(name).ok_or_else(|| Failure::with(Fail::Input, format!("the field \"{name}\" is missing")))
    }

    async fn file(&self, name: &str, largest: usize) -> std::result::Result<Vec<u8>, Failure> {
        let Some(FormEntry::File(file)) = self.0.get(name) else {
            return Err(Failure::with(Fail::Audio, format!("the file \"{name}\" is missing")));
        };
        if file.size() > largest {
            return Err(Failure::with(Fail::Audio, format!("the audio must be smaller than {} KB", largest / 1024)));
        }
        file.bytes().await.map_err(broken)
    }
}

/// POST /v1/ear: the strict ear for everybody.
async fn ear(mut req: Request, env: &Env, address: &str, ui: String) -> (String, Answer) {
    let fields = match Fields::read(&mut req, LARGEST_PASSAGE).await {
        Ok(f) => f,
        Err(e) => return (ui, Err(e)),
    };
    let ui = fields.text("ui").filter(|u| lang(u).is_some()).unwrap_or(ui);
    let answer = async {
        let text = fields.need("text")?;
        let words = text.split_whitespace().count();
        if text.chars().count() > LONGEST_PASSAGE || words > MOST_WORDS {
            return Err(Failure::with(Fail::Input, format!("the text must be {MOST_WORDS} words and {LONGEST_PASSAGE} characters or less")));
        }
        let code = fields.need("lang")?;
        lang(&code).ok_or_else(|| Failure::with(Fail::Input, "lang is a code like kn-IN"))?;
        let audio = fields.file("audio", LARGEST_PASSAGE).await?;
        objects::ask_ear(env, &[("text", &text), ("lang", &code), ("ui", &ui), ("address", address)], audio).await
    };
    let answer = answer.await;
    (ui, answer)
}

#[derive(Deserialize)]
struct StreetAsk {
    lang: String,
    player: Option<String>,
}

/// POST /v1/street: the body is the photo itself.
async fn street(mut req: Request, env: &Env, address: &str, ui: String) -> (String, Answer) {
    let Ok(ask) = req.query::<StreetAsk>() else {
        return (ui, Err(Failure::with(Fail::Input, "the link needs ?lang=kn-IN&player=en-IN")));
    };
    let ui = ask.player.filter(|p| lang(p).is_some()).unwrap_or(ui);
    let answer = async {
        lang(&ask.lang).ok_or_else(|| Failure::with(Fail::Input, "lang is a code like kn-IN"))?;
        let too_large = || Failure::with(Fail::Input, "the photo must be smaller than 4 MB: make it 1,600 pixels wide");
        let size = req.headers().get("content-length").ok().flatten().and_then(|v| v.parse::<usize>().ok());
        if size.is_some_and(|s| s > LARGEST_PHOTO) {
            return Err(too_large());
        }
        let photo = req.bytes().await.map_err(broken)?;
        if photo.len() > LARGEST_PHOTO {
            return Err(too_large());
        }
        objects::ask_street(env, &[("lang", &ask.lang), ("ui", &ui), ("address", address)], photo).await
    };
    let answer = answer.await;
    (ui, answer)
}

/// The three calls that belong to a session. The form is read here, and the session gets plain fields and bytes.
async fn turn(mut req: Request, env: &Env, address: &str, what: &str) -> Answer {
    let (name, largest) = if what == "voice" { ("sample", LARGEST_SAMPLE) } else { ("audio", LARGEST_CLIP) };
    let fields = Fields::read(&mut req, largest).await?;
    let session = fields.need("session")?;
    if session.len() != 32 || !session.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(Fail::Gone.into());
    }
    if what == "voice" && fields.text("consent").as_deref() != Some("yes") {
        return Err(Failure::with(Fail::Input, "a voice is copied only after a clear yes from its speaker"));
    }
    let (line, word) = (fields.text("line").unwrap_or_default(), fields.text("word").unwrap_or_default());
    let audio = fields.file(name, largest).await?;
    objects::ask_session(env, &session, what, &[("line", &line), ("word", &word), ("address", address)], audio).await
}
