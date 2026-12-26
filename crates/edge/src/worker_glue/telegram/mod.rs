//! Private voice notes. Only this request sees the chat number. One Play per
//! HMAC, in a namespace the site's 32-digit session links cannot reach.
mod api;
mod ride;

use super::net::{Hold, Payer};
use super::{broken, hex, objects};
use crate::budget::TELEGRAM;
use crate::contract::{Fail, Failure};
use crate::desk::{speaks, LONGEST_CLIP};
use crate::play::LIFE_MS;
use crate::voice_note::MAX_BYTES;
use api::Bot;
use futures_util::FutureExt;
use hmac::{Hmac, KeyInit, Mac};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2_mac::Sha256;
use std::cell::Cell;
use std::rc::Rc;
use std::time::Duration;
use strict_ear::Lang;
use worker::*;

type Outcome<T> = std::result::Result<T, Failure>;
const HEADER: &str = "X-Telegram-Bot-Api-Secret-Token";
const DAY: u64 = 86_400_000;
const CURSOR: &str = "telegram";
const RIDE: &str = "ride";
/// The money of the note that is being answered now.
const HOLD: &str = "hold";

fn mac(key: &str, data: &str) -> Hmac<Sha256> {
    Hmac::new_from_slice(key.as_bytes()).expect("HMAC accepts any key length").chain_update(data)
}

fn token(env: &Env) -> Option<String> {
    env.secret("TELEGRAM_TOKEN").ok().map(|t| t.to_string()).filter(|t| !t.is_empty())
}

pub(super) async fn hook(mut req: Request, env: Env, ctx: &Context) -> Result<Response> {
    let hook = env.secret("TELEGRAM_HOOK").ok().map(|t| t.to_string()).filter(|t| !t.is_empty());
    let (Some(token), Some(hook)) = (token(&env), hook) else { return Response::error("Not found", 404) };
    let sent = req.headers().get(HEADER)?.unwrap_or_default();
    let tag = mac(&token, &sent).finalize().into_bytes();
    if req.method() != Method::Post || mac(&token, &hook).verify_slice(&tag).is_err() {
        return Response::error("Forbidden", 403);
    }
    let Ok(stream) = req.stream() else { return Response::empty() };
    let Ok(body) = api::bounded(stream, 64 * 1024).await else { return Response::empty() };
    let Some(update) = serde_json::from_slice::<Value>(&body).ok().and_then(|v| Update::private(&v)) else {
        return Response::empty();
    };
    // Keep the token and all client headers (including own keys and judge cookies) here.
    let key = env.secret("ACCOUNT_SECRET").ok().map(|k| k.to_string()).filter(|k| !k.is_empty()).unwrap_or(token);
    let digest = mac(&key, &format!("telegram:{}", update.chat)).finalize().into_bytes();
    let id = format!("{TELEGRAM}{}", hex(&digest));
    let body = serde_json::to_vec(&update)?;
    // With one webhook connection the next update waits for this turn.
    // As on the site: when Telegram hangs up, the turn still ends.
    let done = Rc::new(Cell::new(None));
    let work = {
        let done = done.clone();
        async move { done.set(Some(objects::ask_session(&env, &id, "telegram", &[], body, None).await)) }.boxed_local().shared()
    };
    ctx.wait_until(work.clone());
    work.await;
    match done.take() {
        Some(Ok(response)) => Ok(response),
        _ => Response::error("Try again", 503),
    }
}

#[derive(Serialize, Deserialize)]
struct Update {
    id: u64,
    chat: u64,
    ui: Lang,
    action: Action,
}

#[derive(Serialize, Deserialize)]
enum Action {
    Start(String),
    Cities,
    Stop,
    Privacy,
    Button { query: String, data: String },
    Note { file: String, size: usize },
    InvalidNote,
    Other,
}

impl Update {
    fn private(v: &Value) -> Option<Self> {
        let cb = &v["callback_query"];
        let (message, from) = if cb.is_null() { (&v["message"], &v["message"]["from"]) } else { (&cb["message"], &cb["from"]) };
        let chat = message["chat"]["id"].as_u64()?;
        // Not the player's own words. They get the hint, and nothing in them is used.
        let odd = ["forward_origin", "forward_from", "via_bot", "photo", "document"].iter().any(|k| !message[*k].is_null());
        if message["chat"]["type"] != "private" || from["id"] != chat || from["is_bot"] != false || (odd && !cb.is_null()) {
            return None;
        }
        let lang = from["language_code"].as_str().unwrap_or("").split('-').next()?.to_ascii_lowercase();
        let two = if lang == "or" { "od" } else { &lang };
        let ui = speaks(&format!("{two}-IN")).unwrap_or(Lang::En);
        let action = if !cb.is_null() {
            Action::Button { query: cb["id"].as_str()?.into(), data: cb["data"].as_str()?.into() }
        } else if odd {
            Action::Other
        } else if let Some(voice) = message.get("voice") {
            let size = voice["file_size"].as_u64().unwrap_or(0);
            match voice["file_id"].as_str() {
                Some(file)
                    if !file.is_empty()
                        && (1..=MAX_BYTES as u64).contains(&size)
                        && voice["duration"].as_u64().is_some_and(|t| t <= LONGEST_CLIP as u64) =>
                {
                    Action::Note { file: file.into(), size: size as usize }
                }
                _ => Action::InvalidNote,
            }
        } else {
            match message["text"].as_str().unwrap_or("").split_whitespace().next().unwrap_or("").split('@').next()? {
                "/start" | "/new" => Action::Start("bengaluru".into()),
                "/cities" => Action::Cities,
                "/stop" => Action::Stop,
                "/privacy" => Action::Privacy,
                _ => Action::Other,
            }
        };
        Some(Self { id: v["update_id"].as_u64()?, chat, ui, action })
    }
}

// A retry can arrive after newer updates, even after /stop. Keep exact
// receipts for Telegram's one-day delivery window, without chat details.
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Cursor {
    seen: Vec<(u64, u64)>,
    /// The numbers in `seen` whose work has not ended.
    started: Vec<u64>,
    bad_notes: Vec<u64>,
    until: u64,
    hint_after: u64,
}

async fn schedule(storage: &Storage, until: u64) -> Result<()> {
    storage.set_alarm(Duration::from_millis(until.saturating_sub(Date::now().as_millis()).max(1))).await
}

/// One update at a time holds the lock of the chat. So money that is still held when the next one begins, or the alarm, belongs
/// to work that died. The note goes first: rather count too much than give back twice.
async fn settle_the_dead(env: &Env, storage: &Storage) -> Result<()> {
    if let Some(hold) = storage.get::<Hold>(HOLD).await? {
        storage.delete(HOLD).await?;
        hold.settle(env).await;
    }
    Ok(())
}

pub(super) async fn alarm(env: &Env, storage: &Storage) -> Result<()> {
    if let Some(cursor) = storage.get::<Cursor>(CURSOR).await? {
        settle_the_dead(env, storage).await?;
        let now = Date::now().as_millis();
        if let Some(ride) = storage.get::<ride::Ride>(RIDE).await? {
            let end = ride.session.started_ms + LIFE_MS;
            if end > now {
                return schedule(storage, end).await;
            }
            storage.delete(RIDE).await?;
        }
        if cursor.until > now {
            return schedule(storage, cursor.until).await;
        }
    }
    storage.delete_all().await
}

struct Chat<'a> {
    env: &'a Env,
    bot: Bot,
    payer: Payer,
    ui: Lang,
    storage: Storage,
}

impl Chat<'_> {
    fn line(&self, key: &str) -> String {
        ::reach::line(key, self.ui, self.ui, None)
    }
}

pub(super) async fn receive(env: &Env, storage: Storage, mut req: Request) -> Result<Response> {
    let Some(token) = token(env) else { return Response::empty() };
    let update: Update = serde_json::from_slice(&req.bytes().await?)?;
    let now = Date::now().as_millis();
    let mut cursor = storage.get::<Cursor>(CURSOR).await?.unwrap_or_default();
    cursor.seen.retain(|&(_, until)| until > now);
    cursor.started.retain(|id| cursor.seen.iter().any(|(seen, _)| seen == id));
    settle_the_dead(env, &storage).await?;
    // Started and not done, and this request has the lock: the Worker died in the middle of it.
    let died = cursor.started.contains(&update.id);
    if !died && cursor.seen.iter().any(|&(id, _)| id == update.id) {
        return Response::empty();
    }
    // Bound a single storage value without evicting unexpired receipts.
    if !died && cursor.seen.len() >= 2048 {
        if matches!(update.action, Action::Stop) {
            storage.delete(RIDE).await?;
        }
        return Response::empty();
    }
    if !died && matches!(update.action, Action::Other) {
        if now < cursor.hint_after {
            return Response::empty();
        }
        cursor.hint_after = now + 60_000;
    }
    cursor.until = now + DAY;
    if died {
        // Said once: the next copy of this update finds it done.
        cursor.started.retain(|&id| id != update.id);
    } else {
        cursor.seen.push((update.id, cursor.until));
        cursor.started.push(update.id);
    }
    if storage.get_alarm().await?.is_none() {
        schedule(&storage, cursor.until).await?;
    }
    storage.put(CURSOR, &cursor).await?;

    #[derive(Deserialize)]
    struct Address {
        id: String,
    }
    let name = req.query::<Address>()?.id;
    let chat = Chat { env, storage, bot: Bot::new(env, token, update.chat), payer: Payer::site(name), ui: update.ui };
    if let Action::Button { query, .. } = &update.action {
        let _ = chat.bot.call("answerCallbackQuery", json!({"callback_query_id":query})).await;
    }
    let result = if died { chat.after_death(update.id).await } else { chat.play(update.action, update.id).await };
    if let Err(f) = result {
        let text = match f.kind {
            Fail::Budget => Some(format!("{} https://survive.kelashik.in", chat.line("advice.used_up"))),
            Fail::Audio => {
                // Independent of the one-minute hint for stray text.
                cursor.bad_notes.retain(|&until| until > now);
                let room = cursor.bad_notes.len() < 8;
                if room {
                    cursor.bad_notes.push(now + 60_000);
                }
                room.then(|| chat.line("advice.clip"))
            }
            Fail::Gone => Some(chat.line("bot.start")),
            _ => Some(chat.line("advice.try_again")),
        };
        if let Some(text) = text {
            let _ = chat.bot.text(&text).await;
        }
    }
    cursor.started.retain(|&id| id != update.id);
    chat.storage.put(CURSOR, &cursor).await?;
    Response::empty()
}
