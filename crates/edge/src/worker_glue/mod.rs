//! Everything that knows about Cloudflare: routes, Durable Objects, and the way out to Sarvam.

mod net;
mod objects;

use crate::contract::{Fail, Failure};
use crate::desk::{clip, lang, worst_case, Desk};
use crate::play::{scene_info, Street, LONGEST_TEXT};
use crate::sound::{Signer, PATH};
use engine::{Library, EN};
use net::{Net, Purse};
use sarvam::Sarvam;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::cell::OnceCell;
use std::rc::Rc;
use worker::*;

const LARGEST_CLIP: usize = 400 * 1024;
const LARGEST_SAMPLE: usize = 500 * 1024;

/// What every request needs. Made once for each isolate.
pub(crate) struct Shop {
    pub sarvam: Sarvam<Net>,
    pub library: Library,
    pub signer: Signer,
}

thread_local! {
    static SHOP: OnceCell<Rc<Shop>> = const { OnceCell::new() };
}

pub(crate) fn shop(env: &Env) -> std::result::Result<Rc<Shop>, Failure> {
    SHOP.with(|cell| {
        if let Some(shop) = cell.get() {
            return Ok(shop.clone());
        }
        let library = Library::built_in();
        for p in &library.problems {
            console_error!("content: {p}");
        }
        // The mock is for a developer's own machine. The key goes to Sarvam and to nobody else.
        let mock = env.var("SARVAM_BASE").ok().map(|v| v.to_string()).filter(|u| u.starts_with("http://127.0.0.1:"));
        let (key, base) = match mock {
            Some(base) => ("mock".to_string(), base),
            None => {
                let key = env.secret("SARVAM_API_KEY").map_err(|_| Failure::with(Fail::Server, "SARVAM_API_KEY is not set"))?;
                (key.to_string(), sarvam::SARVAM.to_string())
            }
        };
        let shop = Rc::new(Shop { signer: Signer::new(&key), sarvam: Sarvam::new(Net, key).at(base), library });
        Ok(cell.get_or_init(|| shop).clone())
    })
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, ctx: Context) -> Result<Response> {
    let path = req.path();
    if !path.starts_with("/api/") && !path.starts_with("/v1/") {
        return env.assets("ASSETS")?.fetch_request(req).await;
    }
    if req.method() == Method::Options {
        return open_to_all(Response::empty()?.with_status(204));
    }
    let ui = req.query::<Ui>().ok().and_then(|u| u.ui).filter(|u| lang(u).is_some()).unwrap_or_else(|| EN.into());
    let (ui, answer) = route(req, &path, env.clone(), ctx, ui).await;
    open_to_all(match answer {
        Ok(r) => r,
        Err(f) => refuse(&f, &env, &ui)?,
    })
}

#[derive(Deserialize)]
struct Ui {
    ui: Option<String>,
}

pub(crate) fn refuse(f: &Failure, env: &Env, ui: &str) -> Result<Response> {
    if f.kind == Fail::Server {
        console_error!("server error: {}", f.detail.as_deref().unwrap_or("no detail"));
    }
    let body = match shop(env) {
        Ok(shop) => f.body(&shop.library, ui),
        Err(_) => f.body(&Library::default(), ui),
    };
    Ok(Response::from_json(&body)?.with_status(f.kind.status()))
}

/// Any site may call the API: there are no cookies and no accounts to protect.
fn open_to_all(r: Response) -> Result<Response> {
    let (builder, body) = r.into_parts();
    let mut r = builder.body(body);
    let h = r.headers_mut();
    h.set("access-control-allow-origin", "*")?;
    h.set("access-control-allow-methods", "GET, POST, OPTIONS")?;
    h.set("access-control-allow-headers", "content-type")?;
    h.set("access-control-max-age", "86400")?;
    if h.get("cache-control")?.is_none() {
        h.set("cache-control", "no-store")?;
    }
    Ok(r)
}

type Answer = std::result::Result<Response, Failure>;

pub(crate) fn broken(e: Error) -> Failure {
    Failure::with(Fail::Server, e.to_string())
}

/// Gives back the language of the player too, because the form can hold a better one than the link.
async fn route(req: Request, path: &str, env: Env, ctx: Context, ui: String) -> (String, Answer) {
    let address = address(&req, &env);
    match (req.method(), path) {
        (Method::Get, "/api/scenes") => {
            let answer = shop(&env).and_then(|s| {
                let all: Vec<_> = s.library.scenes.iter().map(|s| scene_info(s, &ui)).collect();
                Response::from_json(&all).map_err(broken)
            });
            (ui, answer)
        }
        (Method::Get, p) if p.starts_with(PATH) => {
            let answer = objects::sound(&env, &p[PATH.len()..], &address).await;
            (ui, answer)
        }
        (Method::Post, "/api/start") => start(req, &env, &address, ui).await,
        (Method::Post, "/v1/ear") => ear(req, env, ctx, address, ui).await,
        (Method::Post, "/api/turn") => (ui, turn(req, &env, &address, "turn").await),
        (Method::Post, "/api/drill") => (ui, turn(req, &env, &address, "drill").await),
        (Method::Post, "/api/voice") => (ui, turn(req, &env, &address, "voice").await),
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
        let shop = shop(env)?;
        let scene = shop.library.in_city(&ask.city, ask.scene.as_deref()).ok_or_else(|| Failure::with(Fail::Input, "no such city or scene"))?;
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
async fn ear(mut req: Request, env: Env, ctx: Context, address: String, ui: String) -> (String, Answer) {
    let fields = match Fields::read(&mut req, LARGEST_CLIP).await {
        Ok(f) => f,
        Err(e) => return (ui, Err(e)),
    };
    let ui = fields.text("ui").filter(|u| lang(u).is_some()).unwrap_or(ui);
    let answer = async {
        let shop = shop(&env)?;
        let text = fields.need("text")?;
        if text.chars().count() > LONGEST_TEXT {
            return Err(Failure::with(Fail::Input, format!("the text must be {LONGEST_TEXT} characters or less")));
        }
        let lang = lang(&fields.need("lang")?).ok_or_else(|| Failure::with(Fail::Input, "lang is a code like kn-IN"))?;
        let clip = clip(&fields.file("audio", LARGEST_CLIP).await?)?;
        let words = text.split_whitespace().count();
        let purse = Purse::open(&env, &address, worst_case(clip.seconds(), words)).await?;
        let street = Street { desk: Desk::new(&shop.sarvam, &shop.library), signer: &shop.signer };
        let heard = street.desk.hear(&clip, &text, lang).await;
        let out = match heard {
            Ok(ear) => Ok(street.ear_out(&ear.report, &ui, ear.ms, None).await),
            Err(e) => Err(e),
        };
        ctx.wait_until(purse.close(street.desk.spent().micros));
        Response::from_json(&out?).map_err(broken)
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
