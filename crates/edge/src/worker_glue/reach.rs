//! The routes of the `reach` crate: read a sign, how do I say this, the phone call, which language was it, and how the
//! talk went. Each failure has a `reason` for the app and one line of `advice` in the player's language.

use super::net::{Net, Payer, Purse};
use super::{broken, objects, practice_links, shop, Answer, Fields, Shop, LARGEST_CLIP, RUPEES};
use crate::contract::{Fail, Failure, OwnTalkOut, SarvamReceipt};
use crate::desk::{clip, code, first_listens, speaks, street as street_lang, worst_case, Desk, LONGEST_CLIP, NO_VOICE};
use crate::play::Street;
use crate::sound::{Sound, PATH};
use crate::street::{street_out, LARGEST_PHOTO};
use crate::talk::{words_now, worst_wish, Kind, OwnTalk, Planned, TalkSeal, LONGEST_WISH};
use futures_util::stream::{poll_fn, StreamExt};
use reach::{line, Agent, Call, Said, Seal, WORST_PHOTO};
use sarvam::{Cost, Limit};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::VecDeque;
use std::future::Future;
use std::rc::Rc;
use std::task::{Poll, Waker};
use strict_ear::Lang;
use worker::wasm_bindgen::{self, prelude::*};
use worker::*;

// This module has the name of the crate, so `reach::Reach` in the parent is found here.
pub use reach::Reach;

const AGENTS: [&str; 1] = [include_str!("../../../../agents/landlord-kn/agent.json")];
/// A call that nobody goes on with ends by itself.
const CALL_LIFE_MS: u64 = 30 * 60_000;
/// The guard's part for a clip of 12 seconds and all the questions about it, in micros.
const WORST_CLIP: u64 = 600_000;
/// The card of an own talk stays on the phone, and the talk can be practised again from it.
const OWN_TALK_LIFE_MS: u64 = 30 * 24 * 60 * 60_000;
const WORST_REVIEW: u64 = 50_000;
const QUICK: Limit = Limit::new(10_000, 1);
const MOST_TURNS: usize = 12;
const LONGEST_LINE: usize = 400;

/// What went wrong: here, or in the `reach` crate.
enum Trouble {
    Here(Failure),
    Reach(reach::Error),
}

impl From<Failure> for Trouble {
    fn from(f: Failure) -> Trouble {
        Trouble::Here(f)
    }
}

impl From<Fail> for Trouble {
    fn from(f: Fail) -> Trouble {
        Trouble::Here(f.into())
    }
}

impl From<reach::Error> for Trouble {
    fn from(e: reach::Error) -> Trouble {
        Trouble::Reach(e)
    }
}

impl Trouble {
    /// The body of the edge's own errors, with `reason` and `advice`.
    fn told(self, who: Who) -> (u16, Value) {
        let (failure, reason, advice) = match self {
            Trouble::Reach(e) => (Failure::from(e.clone()).for_payer(who.own), e.reason(), e.advice(who.street, who.player)),
            Trouble::Here(f) => {
                let f = f.for_payer(who.own);
                let reason = match f.kind {
                    Fail::Photo => "one_photo",
                    Fail::Budget => f.why_closed(),
                    Fail::Gone => "hung_up",
                    Fail::Input => "app",
                    Fail::Audio if f.detail.as_deref() == Some("the clip is silent") => "silent",
                    Fail::Audio => "clip",
                    _ => "try_again",
                };
                (f, reason, line(&format!("advice.{reason}"), who.player, who.street, None))
            }
        };
        // The message says what to do about an own key. The advice about the call would be wrong.
        let (reason, advice) = match failure.kind {
            Fail::Key | Fail::Wallet => {
                let name = failure.kind.name();
                (name, super::LIBRARY.with(|l| l.error(name, code(who.player))))
            }
            _ => (reason, advice),
        };
        if failure.kind == Fail::Server {
            console_error!("server error: {}", failure.detail.as_deref().unwrap_or("no detail"));
        }
        let mut body = super::LIBRARY.with(|l| failure.body(l, code(who.player)));
        body["reason"] = reason.into();
        body["advice"] = advice.into();
        // Only in English: no page offers such a language, so only a developer gets here.
        if failure.detail.as_deref() == Some(NO_VOICE) {
            (body["message"], body["advice"]) = (NO_VOICE.into(), NO_VOICE.into());
        }
        (failure.kind.status(), body)
    }
}

/// The two languages of a request. They are filled in as soon as they are known, so that a failure can use them.
#[derive(Clone, Copy)]
struct Who {
    street: Lang,
    player: Lang,
    /// The caller brought a key.
    own: bool,
}

type Done = std::result::Result<Response, Trouble>;

pub fn is_mine(path: &str) -> bool {
    matches!(path, "/v1/street" | "/v1/say" | "/v1/call" | "/v1/habit" | "/v1/review" | "/v1/talk" | "/v1/talk/turn")
}

pub async fn answer(req: Request, path: &str, env: &Env, payer: &Payer, ui: String) -> (String, Answer) {
    let mut who = Who { street: Lang::En, player: speaks(&ui).unwrap_or(Lang::En), own: payer.is_own() };
    let done = match path {
        "/v1/street" => street(req, env, payer, &mut who).await,
        "/v1/say" => say(req, env, payer, &mut who).await,
        "/v1/call" => call(req, env, payer, &mut who).await,
        "/v1/habit" => habit(req, env, payer, &mut who).await,
        "/v1/talk" => own_talk(req, env, payer, &mut who).await,
        "/v1/talk/turn" => own_turn(req, env, payer, &mut who).await,
        _ => review(req, env, payer, &mut who).await,
    };
    let answer = done.or_else(|t| {
        let (status, body) = t.told(who);
        Ok(Response::from_json(&body).map_err(broken)?.with_status(status))
    });
    (code(who.player).into(), answer)
}

// Work that goes on when the answer is sent, or when the phone is gone: the guard must hear the price.
#[wasm_bindgen(module = "cloudflare:workers")]
extern "C" {
    #[wasm_bindgen(js_name = waitUntil)]
    fn js_wait_until(work: js_sys::Promise);
}

pub(super) fn wait_until(work: impl Future<Output = ()> + 'static) {
    js_wait_until(wasm_bindgen_futures::future_to_promise(async move {
        work.await;
        Ok(JsValue::UNDEFINED)
    }));
}

/// Pays the guard. A call to Sarvam that broke off has no known price, so then the guard keeps all that it took.
fn settle<V>(purse: Purse, reach: &Reach<Net>, done: &std::result::Result<V, reach::Error>, worst: u64, listens: u32) -> u64 {
    let unknown = matches!(done, Err(reach::Error::Sarvam(e)) if e.may_cost());
    let spent = if unknown { worst } else { reach.spent() };
    wait_until(purse.close(spent, listens));
    spent
}

fn receipt(reach: &Reach<Net>, ms: u32) -> SarvamReceipt {
    SarvamReceipt::new(&reach.bill(), ms.into())
}

fn priced(body: &impl Serialize, micros: u64) -> Done {
    let mut r = Response::from_json(body).map_err(broken)?;
    r.headers_mut().set(RUPEES, &format!("{:.4}", micros as f64 / 1e6)).map_err(broken)?;
    Ok(r)
}

fn now_ms() -> u64 {
    Date::now().as_millis()
}

fn need_lang(value: Option<String>) -> std::result::Result<Lang, Failure> {
    street_lang(value.as_deref().unwrap_or_default()).map_err(|why| Failure::with(Fail::Input, why))
}

/// The form of a clip: `audio`, and `ui` for the player.
async fn form(req: &mut Request, who: &mut Who) -> std::result::Result<Fields, Failure> {
    let fields = Fields::read(req, LARGEST_CLIP).await?;
    who.player = fields.text("ui").as_deref().and_then(speaks).unwrap_or(who.player);
    Ok(fields)
}

/// The clip as Sarvam gets it, and its seconds. A bad one is refused before any money is taken.
async fn voice(fields: &Fields) -> std::result::Result<(Vec<u8>, f32), Failure> {
    let bytes = fields.file("audio", LARGEST_CLIP).await?;
    let seconds = clip(&bytes, LONGEST_CLIP)?.seconds();
    Ok((bytes, seconds))
}

#[derive(Deserialize)]
struct StreetAsk {
    lang: Option<String>,
    player: Option<String>,
}

/// The parts of a sign, or of a talk, on their way to the phone. The work goes on when the phone is gone.
#[derive(Default)]
struct Belt {
    parts: VecDeque<std::result::Result<Value, Trouble>>,
    over: bool,
    waiting: Option<Waker>,
}

type SharedBelt = Rc<RefCell<Belt>>;

fn put(belt: &SharedBelt, part: std::result::Result<Value, Trouble>, over: bool) {
    let mut b = belt.borrow_mut();
    b.parts.push_back(part);
    b.over = over;
    if let Some(w) = b.waiting.take() {
        w.wake();
    }
}

/// POST /v1/street: the body is the photo. With `accept: application/x-ndjson` each part comes when it is ready, one JSON
/// object on a line. Without it there is one answer at the end.
async fn street(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let ask: StreetAsk = req.query().map_err(broken)?;
    who.player = ask.player.as_deref().and_then(speaks).unwrap_or(who.player);
    who.street = need_lang(ask.lang)?;
    let live = req.headers().get("accept").ok().flatten().is_some_and(|a| a.contains("application/x-ndjson"));
    let size = req.headers().get("content-length").ok().flatten().and_then(|v| v.parse::<usize>().ok());
    let too_large = || reach::Error::File("this photo is too large: 4 MB at most");
    if size.is_some_and(|s| s > LARGEST_PHOTO) {
        return Err(too_large().into());
    }
    let photo = req.bytes().await.map_err(broken)?;
    if photo.len() > LARGEST_PHOTO {
        return Err(too_large().into());
    }
    let (shop, who) = (shop(env)?, *who);
    let reach = shop.reach(env, payer);
    let purse = Purse::open_for_photo(env, payer, WORST_PHOTO).await?;
    if !live {
        let read = reach.read_street(&photo, who.street, who.player).await;
        let spent = settle(purse, &reach, &read, WORST_PHOTO, 0);
        let read = read?;
        let mut lesson = street_out(read.value, read.ms, &shop.library, &shop.signer);
        lesson.sarvam = Some(receipt(&reach, read.ms));
        return priced(&lesson, spent);
    }

    let belt = SharedBelt::default();
    let out = belt.clone();
    wait_until(async move {
        let tell = |part: reach::Part| put(&out, Ok(json!(part)), false);
        let read = reach.read_street_live(&photo, who.street, who.player, tell).await;
        let spent = settle(purse, &reach, &read, WORST_PHOTO, 0);
        let last = read.map_err(Trouble::from).map(|r| {
            let mut lesson = street_out(r.value, r.ms, &shop.library, &shop.signer);
            lesson.sarvam = Some(receipt(&reach, r.ms));
            json!({"lesson": lesson, "rupees": spent as f64 / 1e6})
        });
        put(&out, last, true);
    });
    streamed(belt, who).await
}

/// The parts of a belt as an answer, one JSON object on a line.
async fn streamed(belt: SharedBelt, who: Who) -> Done {
    let mut parts = Box::pin(poll_fn(move |cx| {
        let mut b = belt.borrow_mut();
        if let Some(part) = b.parts.pop_front() {
            return Poll::Ready(Some(part));
        }
        if b.over {
            return Poll::Ready(None);
        }
        b.waiting = Some(cx.waker().clone());
        Poll::Pending
    }));
    // Work that fails before anything was shown is a plain error with its own status.
    let first = parts.next().await.ok_or(Fail::Server)??;
    let rest = parts.map(move |part| part.unwrap_or_else(|t| t.told(who).1));
    let lines = futures_util::stream::iter([first]).chain(rest).map(|part| Ok::<_, Error>(format!("{part}\n").into_bytes()));
    let mut r = Response::from_stream(lines).map_err(broken)?;
    r.headers_mut().set("content-type", "application/x-ndjson").map_err(broken)?;
    Ok(r)
}

/// POST /v1/say, a form with `audio`, `lang` and `ui`: "How do I say this?"
async fn say(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let fields = form(&mut req, who).await?;
    let payer = &payer.for_request(fields.text("request"));
    who.street = need_lang(fields.text("lang"))?;
    let (wav, seconds) = voice(&fields).await?;
    let shop = shop(env)?;
    let reach = shop.reach(env, payer);
    let purse = Purse::open(env, payer, WORST_CLIP, 1).await?;
    let done = reach.how_do_i_say(&wav, seconds, who.street, who.player, QUICK).await;
    let spent = settle(purse, &reach, &done, WORST_CLIP, 1);
    let done = done?;
    let mut out = json!(done.value);
    // The person who speaks this language in our street says it.
    if let Some(scene) = shop.library.scenes.iter().find(|s| s.lang == who.street) {
        for (name, slow) in [("audio", false), ("slow", true)] {
            out[name] = shop.signer.url(&Sound::new(&done.value.text, code(who.street), &scene.npc.voice, slow)).into();
        }
    }
    if !done.value.sure {
        out["reason"] = "not_sure".into();
        out["advice"] = line("advice.not_sure", who.player, who.street, None).into();
    }
    out["ms"] = done.ms.into();
    out["sarvam"] = json!(receipt(&reach, done.ms));
    priced(&out, spent)
}

/// POST /v1/habit, a form with `audio`, `lang` and `ui`: which language did the player speak?
async fn habit(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let fields = form(&mut req, who).await?;
    let payer = &payer.for_request(fields.text("request"));
    who.street = need_lang(fields.text("lang"))?;
    let (wav, seconds) = voice(&fields).await?;
    let reach = shop(env)?.reach(env, payer);
    // One listen, and one more when Sarvam did not answer.
    let worst = Cost::listen(seconds).micros * 2;
    let purse = Purse::open(env, payer, worst, 1).await?;
    let done = reach.which_language(&wav, seconds, QUICK).await;
    let spent = settle(purse, &reach, &done, worst, 1);
    let done = done?;
    let switched = done.value.switched(who.street);
    let mut out = json!({"text": done.value.text, "lang": done.value.lang, "sure": done.value.sure, "switched": switched, "ms": done.ms,
        "sarvam": receipt(&reach, done.ms)});
    if switched.is_some() {
        out["reason"] = "switched".into();
        out["advice"] = line("advice.switched", who.player, who.street, switched).into();
    }
    priced(&out, spent)
}

/// A call on its way through the phone of the player. Rust decided every number in it, so it is signed.
#[derive(Serialize, Deserialize)]
struct Held {
    agent: String,
    call: Call,
}

fn seal(shop: &Shop) -> Seal {
    Seal::new(&shop.key, "phone call")
}

fn agent(id: &str) -> std::result::Result<Agent, Failure> {
    let all = AGENTS.iter().filter_map(|file| Agent::read(file).ok());
    all.into_iter().find(|a| a.id == id).ok_or_else(|| Failure::with(Fail::Input, "no such agent"))
}

fn open_call(shop: &Shop, text: &str) -> std::result::Result<(Agent, Call), Failure> {
    let held: Held = seal(shop).open(text, now_ms()).ok_or_else(|| Failure::with(Fail::Gone, "this call was not made here, was changed, or is too old"))?;
    Ok((agent(&held.agent)?, held.call))
}

/// What the app shows of a call, and the signed call for the next turn.
fn call_out(shop: &Shop, agent: &Agent, call: Call, npc: Value) -> Value {
    let (over, left) = (call.over(), call.turns_left());
    // The rent and the deposit are shown when they were said.
    let named = call.deposit > 0;
    json!({
        "npc": npc,
        "name": agent.name,
        "lang": agent.lang,
        "rent": named.then_some(agent.money.rent),
        "asked": named.then_some(agent.money.asks),
        "deposit": named.then_some(call.deposit),
        "agreed": call.agreed,
        "over": over,
        "turnsLeft": left,
        "call": seal(shop).close(&Held { agent: agent.id.clone(), call }, now_ms() + CALL_LIFE_MS),
    })
}

/// POST /v1/call, a form. Without `call` the phone is picked up: send `agent` and `ui`. Then each turn is `call`, `audio`
/// and `ui`.
async fn call(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let fields = form(&mut req, who).await?;
    let payer = &payer.for_request(fields.text("request"));
    let shop = shop(env)?;
    let link = |agent: &Agent, text: &str| {
        let voice = &agent.voice;
        let pace = (voice.pace * 100.0).round() as u16;
        let sound = Sound { text: text.into(), lang: code(agent.lang).into(), model: voice.model.clone(), speaker: voice.speaker.clone(), pace, acting: None, clear: true, latest: None };
        let url = shop.signer.url(&sound);
        // Made now, so that it is ready when the app asks for it.
        let (env, key, payer) = (env.clone(), url.trim_start_matches(PATH).to_string(), payer.for_request(None));
        wait_until(async move {
            let _ = objects::sound(&env, &key, &payer).await;
        });
        url
    };
    let Some(text) = fields.text("call") else {
        let agent = agent(&fields.need("agent")?)?;
        let means = agent.greeting_means.get(code(who.player));
        let npc = json!({"text": agent.greeting, "roman": strict_ear::roman(&agent.greeting, agent.lang), "meaning": means, "audio": link(&agent, &agent.greeting)});
        return priced(&call_out(&shop, &agent, agent.pick_up(), npc), 0);
    };

    let (agent, mut call) = open_call(&shop, &text)?;
    who.street = agent.lang;
    if call.over() {
        return Err(Failure::with(Fail::Gone, "this call is over").into());
    }
    let (wav, seconds) = voice(&fields).await?;
    let reach = shop.reach(env, payer);
    let purse = Purse::open_for_a_talk(env, payer, WORST_CLIP, 1, 1).await?;
    let done = reach.answer_call(&agent, &mut call, &wav, seconds, who.player).await;
    let spent = settle(purse, &reach, &done, WORST_CLIP, 1);
    let done = done?;
    let a = done.value;
    let npc = json!({"text": a.text, "roman": a.roman, "meaning": a.meaning, "audio": link(&agent, &a.text)});
    let mut out = call_out(&shop, &agent, call, npc);
    out["heard"] = json!(a.heard);
    out["switched"] = json!(a.switched);
    out["did"] = json!(a.did);
    out["ms"] = done.ms.into();
    out["sarvam"] = json!(receipt(&reach, done.ms));
    if a.switched.is_some() {
        out["advice"] = line("advice.switched", who.player, who.street, a.switched).into();
    }
    priced(&out, spent)
}

#[derive(Deserialize)]
struct ReviewAsk {
    ui: Option<String>,
    /// A phone call: the talk and the money are read from it.
    call: Option<String>,
    lang: Option<String>,
    #[serde(default)]
    place: String,
    #[serde(default)]
    turns: Vec<Said>,
}

/// POST /v1/review, JSON: how the talk went. Either `call`, or `lang`, `place` and `turns`.
async fn review(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let size = req.headers().get("content-length").ok().flatten().and_then(|v| v.parse::<usize>().ok());
    if size.is_some_and(|s| s > LARGEST_CLIP) {
        return Err(Failure::with(Fail::Input, "the talk is too long").into());
    }
    let ask: ReviewAsk = req.json().await.map_err(|_| Failure::with(Fail::Input, "send { call, ui } or { lang, place, turns, ui }"))?;
    who.player = ask.ui.as_deref().and_then(speaks).unwrap_or(who.player);
    let shop = shop(env)?;
    let mut money = None;
    let (place, turns) = match ask.call {
        Some(text) => {
            let (agent, call) = open_call(&shop, &text)?;
            who.street = agent.lang;
            money = (call.deposit > 0).then(|| json!({"asked": agent.money.asks, "deposit": call.deposit, "agreed": call.agreed}));
            (agent.place, call.said())
        }
        None => {
            who.street = need_lang(ask.lang)?;
            (ask.place, ask.turns)
        }
    };
    let long = |s: &str| s.chars().count() > LONGEST_LINE;
    if turns.is_empty() || turns.len() > MOST_TURNS || long(&place) || turns.iter().any(|t| long(&t.text) || long(&t.before)) {
        return Err(Failure::with(Fail::Input, format!("send 1 to {MOST_TURNS} turns, each line {LONGEST_LINE} characters at most")).into());
    }
    let reach = shop.reach(env, payer);
    let purse = Purse::open(env, payer, WORST_REVIEW, 0).await?;
    let done = reach.review(&turns, &place, who.street, QUICK).await;
    let spent = settle(purse, &reach, &done, WORST_REVIEW, 0);
    let done = done?;
    let mut out = json!(done.value);
    for (judged, said) in out["turns"].as_array_mut().into_iter().flatten().zip(&turns) {
        judged["text"] = said.text.clone().into();
    }
    let tip = out["tip"].as_str().unwrap_or("none").to_string();
    out["advice"] = line(&format!("tip.{tip}"), who.player, who.street, None).into();
    out["money"] = json!(money);
    out["ms"] = done.ms.into();
    out["sarvam"] = json!(receipt(&reach, done.ms));
    priced(&out, spent)
}

fn talk_seal(shop: &Shop) -> TalkSeal {
    TalkSeal::new(&shop.key)
}

/// Makes a sound now, so that it is ready when the app asks for it. The store pays for it once.
fn warm(env: &Env, payer: &Payer, link: &str) {
    let (env, key, payer) = (env.clone(), link.trim_start_matches(PATH).to_string(), payer.for_request(None));
    wait_until(async move {
        let _ = objects::sound(&env, &key, &payer).await;
    });
}

pub(super) enum Prepared {
    Ready(OwnTalkOut),
    Refused(Kind),
}

/// The site streams the opening while the remaining answers are written. MCP waits for all three lines.
pub(super) async fn prepare(
    street: &Street<'_, Net>, shop: &Shop, wish: &str, scene: &engine::Scene, ui: &str,
    opening: impl FnOnce(&crate::contract::Line, &str, &str, crate::talk::Place),
) -> std::result::Result<Prepared, Failure> {
    let planned = match street.desk.plan_talk(wish, scene, ui).await {
        Err(f) if f.kind == Fail::Busy => street.desk.plan_talk(wish, scene, ui).await,
        planned => planned,
    };
    let (plan, topic) = match planned? {
        Planned::Talk(plan, topic) => (plan, topic),
        Planned::No(why) => return Ok(Prepared::Refused(why)),
    };
    opening(&street.opening(&plan, scene), &plan.role, &plan.goal, topic.place());
    let own = street.own_talk(plan, topic, scene, ui).await?;
    let mut talk = street.own_out(&own)?;
    talk.talk = talk_seal(shop).close(&own, now_ms() + OWN_TALK_LIFE_MS)?;
    Ok(Prepared::Ready(talk))
}

/// POST /v1/talk, a form with `audio` or `wish`, `lang` and `ui`: "Practise your own talk". The answer comes in parts, one
/// JSON object on a line: what was heard, the first line of the person, and then the whole talk.
async fn own_talk(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let fields = form(&mut req, who).await?;
    let payer = &payer.for_request(fields.text("request"));
    who.street = need_lang(fields.text("lang"))?;
    // A practice link carries the same seal as a pocket card. Opening it never buys another plan.
    if let Some(token) = fields.text("ready") {
        let shop = shop(env)?;
        let signed = practice_links::resolve(env, &shop, &token).await.ok_or(Fail::Gone)?;
        let own = talk_seal(&shop).open(&signed, now_ms()).filter(|o| o.lang == who.street && o.talk.at == 0).ok_or(Fail::Gone)?;
        let sarvam = shop.sarvam(env, payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let mut talk = street.own_out(&own)?;
        talk.talk = token;
        return priced(&json!({"talk": talk}), 0);
    }
    let wish = fields.text("wish");
    if wish.as_ref().is_some_and(|w| w.chars().count() > LONGEST_WISH) {
        return Err(Failure::with(Fail::Input, format!("the wish must be {LONGEST_WISH} characters or less")).into());
    }
    let clip = match wish {
        Some(_) => None,
        None => Some(clip(&fields.file("audio", LARGEST_CLIP).await?, LONGEST_CLIP)?),
    };
    let (shop, who) = (shop(env)?, *who);
    let (seconds, listens) = clip.as_ref().map_or((0.0, 0), |c| (c.seconds(), 1));
    let purse = Purse::open(env, payer, worst_wish(seconds), listens).await?;

    let belt = SharedBelt::default();
    let (out, env, payer) = (belt.clone(), env.clone(), payer.clone());
    wait_until(async move {
        let sarvam = shop.sarvam(&env, &payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let since = street.desk.now();
        let work = async {
            let (scene, ui) = (street.player_of(who.street)?, code(who.player));
            let wish = match (&clip, wish) {
                (Some(clip), _) => {
                    let (heard, spoken) = street.desk.wish(clip).await?;
                    put(&out, Ok(json!({"heard": heard, "spoken": spoken})), false);
                    heard
                }
                (None, wish) => wish.unwrap_or_default(),
            };
            let made = prepare(&street, &shop, &wish, scene, ui, |opening, role, goal, place| {
                opening.audio.iter().for_each(|link| warm(&env, &payer, link));
                put(&out, Ok(json!({"opening": opening, "who": scene.npc.name, "role": role, "goal": goal, "place": place})), false);
            }).await?;
            let mut talk = match made {
                Prepared::Ready(talk) => talk,
                Prepared::Refused(why) => return Ok(json!({"no": why})),
            };
            talk.sarvam = Some(street.desk.receipt(since));
            Ok(json!({"talk": talk}))
        };
        let last = work.await.map_err(|f: Failure| Trouble::Here(f));
        let (spent, listens) = (street.desk.spent().micros, street.desk.listens());
        put(&out, last, true);
        street.desk.notes().iter().for_each(|n| console_warn!("{n}"));
        purse.close(spent, listens).await;
    });
    streamed(belt, who).await
}

/// POST /v1/talk/turn, a form with `talk`, and `audio`: the line of this turn or the word that it waits for. With `skip` in
/// the place of `audio` the talk goes on, and nobody listens.
async fn own_turn(mut req: Request, env: &Env, payer: &Payer, who: &mut Who) -> Done {
    let fields = form(&mut req, who).await?;
    let payer = &payer.for_request(fields.text("request"));
    let shop = shop(env)?;
    let gone = || Failure::with(Fail::Gone, "this talk was not made here, was changed, is over, or is too old");
    let seal = talk_seal(&shop);
    let signed = practice_links::resolve(env, &shop, &fields.need("talk")?).await.ok_or_else(gone)?;
    let mut own = seal.open(&signed, now_ms()).ok_or_else(gone)?;
    who.street = own.lang;
    let sealed = |own: &OwnTalk| seal.close(own, now_ms() + OWN_TALK_LIFE_MS);
    if let Some(choice) = fields.text("choice") {
        let mut answer = own.choose(choice.parse().map_err(|_| Fail::Input)?)?;
        if own.can_choose() {
            answer.retry = Some(sealed(&own)?);
        }
        return priced(&answer, 0);
    }
    // A talk that is over still takes a line that was skipped.
    if own.talk.over() && own.talk.missed().is_empty() {
        return Err(gone().into());
    }
    let sarvam = shop.sarvam(env, payer);
    let mut street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
    if fields.text("skip").is_some() {
        let mut next = own;
        let mut out = street.own_carry_on(&mut next)?;
        out.npc.iter().filter_map(|l| l.audio.as_deref()).for_each(|link| warm(env, payer, link));
        out.talk = sealed(&next)?;
        return priced(&out, 0);
    }
    let clip = clip(&fields.file("audio", LARGEST_CLIP).await?, LONGEST_CLIP)?;
    let (words, text) = words_now(&mut own);
    let listens = if own.talk.waiting.is_some() { 3 } else { 1 + words as u32 };
    let first = if own.talk.waiting.is_some() { listens } else { first_listens(&text, own.lang) };
    let asked = street.desk.now();
    let purse = Purse::open_for_a_talk(env, payer, worst_case(clip.seconds(), words.max(4)), listens, first).await?;
    street.desk.mark("guard", asked);
    if purse.listens < listens {
        street.desk = street.desk.with_room(purse.listens);
    }
    let since = street.desk.now();
    let warmed = RefCell::new(String::new());
    let done = objects::patient(|| async {
        let mut next = own.clone();
        // A second try of a busy moment makes no second sound.
        let ready = |link: &str| if warmed.replace(link.into()) != link { warm(env, payer, link) };
        let out = street.own_turn(&mut next, &clip, ready).await?;
        Ok((next, out))
    })
    .await;
    let spent = street.desk.spent().micros;
    wait_until(purse.close(spent, street.desk.listens()));
    street.desk.notes().iter().for_each(|n| console_warn!("{n}"));
    let (next, mut out) = done?;
    out.talk = sealed(&next)?;
    out.sarvam = Some(street.desk.receipt(since));
    if let Some(last) = &out.surprise {
        warm(env, payer, &last.audio);
    }
    let mut r = priced(&out, spent)?;
    r.headers_mut().set("server-timing", &street.desk.timing()).map_err(broken)?;
    Ok(r)
}
