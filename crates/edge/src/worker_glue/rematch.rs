//! The routes of the rematch, `/v1/rematch/...`. The rules are in `account::rematch`; docs/rematch.md says what it is for.
//!
//! A code or a secret comes in the header `x-rematch` or in the body, never in the address of a request. Nothing here writes
//! one of them, or a recording, to a log. These answers never get the header that opens them to other sites.

use super::net::Payer;
use super::{address, objects, RUPEES};
use account::desk::{Reason, Refusal};
use account::rematch::{Rematch, Sound, LARGEST, LONGEST};
use account::worker::{d1, refuse, D1};
use serde::de::DeserializeOwned;
use serde_json::Value;
use worker::*;

const PATH: &str = "/v1/rematch/";
const WHO: &str = "x-rematch";

type Outcome<T> = std::result::Result<T, Refusal>;

enum Out {
    Json(Value),
    Sound(Sound),
}

pub fn is_mine(path: &str) -> bool {
    path.starts_with(PATH)
}

fn now() -> i64 {
    Date::now().as_millis() as i64
}

fn broken(e: Error) -> Refusal {
    Refusal::with(Reason::Server, e.to_string())
}

pub async fn answer(mut req: Request, path: &str, env: &Env, ctx: &Context) -> Result<Response> {
    let from = address(&req, env);
    let out = async {
        // A page of somebody else can send us a post from a visitor's browser.
        if req.method() != Method::Get && env.var("ORIGIN").is_ok_and(|ours| req.headers().get("origin").ok().flatten() != Some(ours.to_string())) {
            return Err(Reason::Origin.into());
        }
        let rematch = Rematch::new(d1(env)?);
        rematch.knock(&from, now()).await?;
        route(&mut req, &path[PATH.len()..], &rematch).await
    };
    let out = match out.await {
        Ok(out) => out,
        Err(refusal) => return refuse(&refusal),
    };
    // The ear works after the answer, so nobody waits for it and nobody sees it fail.
    ctx.wait_until({
        let env = env.clone();
        async move { listen(&env, &from, 2).await }
    });
    let answer = match out {
        Out::Json(body) => Response::from_json(&body)?,
        Out::Sound(Sound::Wav(wav)) => sound(wav, "audio/wav")?,
        Out::Sound(Sound::File(file)) => sound(env.assets("ASSETS")?.fetch(format!("https://site{file}"), None).await?.bytes().await?, "audio/mpeg")?,
    };
    answer.headers().set("cache-control", "no-store")?;
    answer.headers().set("x-content-type-options", "nosniff")?;
    Ok(answer)
}

fn sound(bytes: Vec<u8>, kind: &str) -> Result<Response> {
    let r = Response::from_bytes(bytes)?;
    r.headers().set("content-type", kind)?;
    Ok(r)
}

async fn route(req: &mut Request, path: &str, rematch: &Rematch<D1>) -> Outcome<Out> {
    let who = req.headers().get(WHO).ok().flatten().unwrap_or_default();
    let json = match (req.method(), path) {
        (Method::Post, "open") => rematch.invited(&who).await?,
        (Method::Post, "join") => rematch.join(body(req).await?, now()).await?,
        (Method::Get, "me") => rematch.me(&who, now()).await?,
        (Method::Delete, "me") => rematch.delete(&who).await?,
        (Method::Post, "coached") => rematch.coached(&who, body(req).await?, now()).await?,
        (Method::Post, p) if p.starts_with("say/") => {
            let wav = bytes(req, LARGEST).await?;
            crate::desk::clip(&wav, LONGEST).map_err(|f| Refusal::with(Reason::Input, f.detail.unwrap_or_default()))?;
            rematch.add(&who, &p["say/".len()..], &wav, now()).await?
        }
        (Method::Get, p) if p.starts_with("clip/") => return rematch.sound(&who, &p["clip/".len()..]).await.map(Out::Sound),
        (Method::Get, "judge") => rematch.judge(&who).await?,
        (Method::Post, "judge") => rematch.say(&who, body(req).await?, now()).await?,
        (Method::Get, p) if p.starts_with("judge/") => return rematch.judge_sound(&who, &p["judge/".len()..]).await.map(Out::Sound),
        (Method::Get, "result") => rematch.result(&who, now()).await?,
        _ => return Err(Reason::NotFound.into()),
    };
    Ok(Out::Json(json))
}

/// The length in the header can be missing or wrong, so the bytes are counted too.
async fn bytes(req: &mut Request, most: usize) -> Outcome<Vec<u8>> {
    let large = || Refusal::with(Reason::Input, "the body is too large");
    let said = req.headers().get("content-length").ok().flatten().and_then(|v| v.parse::<usize>().ok());
    if said.is_none_or(|n| n > most) {
        return Err(large());
    }
    let bytes = req.bytes().await.map_err(broken)?;
    if bytes.len() > most { Err(large()) } else { Ok(bytes) }
}

async fn body<T: DeserializeOwned>(req: &mut Request) -> Outcome<T> {
    serde_json::from_slice(&bytes(req, 4 * 1024).await?).map_err(|e| Refusal::with(Reason::Input, e.to_string()))
}

/// The ear hears each kept clip once. The public pot pays, with the limits of the address that asks now. When there is no
/// money or no answer, the clip waits for the next request or for the clean-up of the day.
async fn listen(env: &Env, from: &str, most: i64) {
    let done = async {
        let rematch = Rematch::new(d1(env)?);
        let payer = Payer::site(from.to_string());
        for clip in rematch.waiting(most, now()).await? {
            let ask = [("text", clip.text), ("lang", "kn-IN"), ("ui", "en-IN")];
            let answer = objects::ask_ear(env, &ask, clip.wav.clone(), false, &payer).await;
            let Ok(mut answer) = answer else { continue };
            let rupees = answer.headers().get(RUPEES).ok().flatten().and_then(|v| v.parse().ok()).unwrap_or(0.0);
            let Ok(report) = answer.json::<Value>().await else { continue };
            match (answer.status_code(), report["error"].as_str()) {
                // A listen got lost on the way, so this answer is only half of one.
                (200, _) if report["lost"].as_u64().is_some_and(|n| n > 0) => {}
                (200, _) => rematch.heard(&clip, &report, rupees).await?,
                (_, Some("audio")) => rematch.no_use(&clip).await?,
                (_, Some("busy" | "budget")) => rematch.not_now(&clip).await?,
                _ => {}
            }
        }
        Ok::<(), Refusal>(())
    };
    if let Err(e) = done.await {
        console_error!("rematch: the ear did not finish: {}", e.detail.unwrap_or_default());
    }
}

/// Once a day.
pub async fn daily(env: &Env) {
    let cleaned = async { Rematch::new(d1(env)?).clean(now()).await };
    if let Err(e) = cleaned.await {
        console_error!("rematch: the clean-up failed: {}", e.detail.unwrap_or_default());
    }
    listen(env, "rematch", 6).await;
}
