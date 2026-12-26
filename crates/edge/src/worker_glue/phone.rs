//! GET /api/phone/.../url: a line to Manju, the auto driver who cannot find you. He is an agent on Sarvam Voice Agents, and
//! `agents/phone` holds all that he is told.
//!
//! The web SDK of Sarvam asks for a signed address, and then the browser talks to Sarvam itself. The SDK thinks that it asks
//! Sarvam. It asks here, so the key stays on the server and the call is paid from the same pots as a ride.

use super::net::{Payer, Purse};
use super::{broken, Answer};
use crate::budget::PHONE;
use crate::contract::{Fail, Failure};
use serde::{Deserialize, Serialize};
use worker::*;

const PATH: &str = "/api/phone/";
/// A page of another site can make a browser ask for a picture from here. It cannot make it send this header.
const CALL: &str = "x-phone";
/// Micros. Sarvam counts whole minutes at 3.50 rupees, and the agent hangs up after two. The browser says when a call ends, and
/// a browser can lie. So each call costs the book two minutes, also a short one.
const WORST_CALL: u64 = 7_000_000;

#[derive(Serialize, Deserialize)]
struct Line {
    url: String,
    reference_id: String,
}

pub fn is_mine(path: &str) -> bool {
    path.starts_with(PATH) && path.ends_with("/url")
}

/// Manju speaks three languages, and each one is an agent of its own. The page names it, and only a name on this list counts.
fn secret_of(path: &str) -> &'static str {
    match path.split('/').skip_while(|p| *p != "apps").nth(1) {
        Some("manju-hi") => "PHONE_AGENT_HI",
        Some("manju-ta") => "PHONE_AGENT_TA",
        _ => "PHONE_AGENT",
    }
}

pub async fn line(req: Request, env: &Env, payer: &Payer) -> Answer {
    if payer.is_own() || req.headers().get(CALL).map_err(broken)?.is_none() {
        return Err(Failure::with(Fail::Input, "the call belongs to the page of the game"));
    }
    let (Ok(key), Ok(agent)) = (env.secret("SARVAM_VOICE_KEY"), env.secret(secret_of(&req.path()))) else {
        return Err(Failure::with(Fail::Server, "SARVAM_VOICE_KEY or the agent of this language is not set"));
    };
    let payer = Payer::site(format!("{} {PHONE}", payer.who));
    let purse = Purse::open(env, &payer, WORST_CALL, 0).await?;
    match sign(&agent.to_string(), &key.to_string()).await {
        Ok(line) => Response::from_json(&line).map_err(broken),
        Err(e) => {
            purse.close(0, 0).await;
            Err(Failure::with(Fail::Server, format!("voice agents: {e}")))
        }
    }
}

async fn sign(agent: &str, key: &str) -> Result<Line> {
    let headers = Headers::from_iter([("X-API-Key", key)]);
    let mut init = RequestInit::new();
    init.with_method(Method::Get).with_headers(headers);
    let ask = Request::new_with_init(&format!("https://apps.sarvam.ai/api/app-runtime/{agent}"), &init)?;
    let mut answer = Fetch::Request(ask).send().await?;
    if answer.status_code() != 200 {
        return Err(Error::RustError(format!("status {}", answer.status_code())));
    }
    let line: Line = answer.json().await?;
    // The browser opens this address with the microphone on.
    if !line.url.starts_with("wss://apps.sarvam.ai/") {
        return Err(Error::RustError("the signed address is not at Sarvam".into()));
    }
    Ok(line)
}
