//! Everything that knows about Cloudflare: routes, Durable Objects, and the way out to Sarvam.

mod ear;
mod mcp;
mod net;
mod objects;
mod phone;
mod practice_links;
mod reach;
mod rematch;
mod ride;
mod telegram;

use crate::budget::{NETWORK, SIGN_INS, WRITES};
use crate::contract::{Fail, Failure};
use crate::desk::{clip, judged, phrase_of, speaks, worst_case, worst_listen, LONGEST_CLIP, LONGEST_HEARD, LONGEST_LISTEN, LONGEST_PASSAGE, MOST_WORDS};
use crate::{judge, near};
use crate::play::scene_info;
use crate::pots::JUDGE;
use crate::sound::{Signer, PATH};
use account::desk::{Reason, Refusal};
use engine::{Library, EN};
use futures_util::FutureExt;
use net::{Net, Payer, Purse, OWN_KEY};
use sarvam::Sarvam;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::cell::{Cell, OnceCell};
use std::rc::Rc;
use worker::*;

const LARGEST_CLIP: usize = 400 * 1024;
/// A passage for /v1/ear.
const LARGEST_PASSAGE: usize = 1024 * 1024;
/// The bytes of one second of sound. The ear takes 16-bit WAV at 16,000 Hz and nothing else.
const WAV_SECOND: f32 = 32_000.0;
const LARGEST_SAMPLE: usize = 500 * 1024;
/// Micros. A ride costs about 0.4 rupees, and each turn holds its worst case for a moment.
const ROOM_FOR_A_RIDE: u64 = 1_500_000;
/// The header with the price of an answer. A sound from the store has none.
pub(crate) const RUPEES: &str = "x-sarvam-rupees";
/// With GET /api/audio: the session that the sound is for, so that it goes on the receipt of that ride.
const RIDE: &str = "x-ride";
/// The requests of one address with an own key in an hour. They cost us no rupee, but they are work for the Worker.
const OWN_CALLS: u32 = 1_200;

/// What every request needs. Made once for each isolate.
///
/// The content is read before the first request comes, so no player waits for it.
pub(crate) struct Shop {
    key: String,
    base: String,
    pub library: Rc<Library>,
    pub signer: Signer,
    /// The id of Sarvam's latest TTS model. `None`: it is off.
    pub latest: Option<String>,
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
        let set = |name| env.var(name).ok().map(|v| v.to_string().trim().to_string()).filter(|v| !v.is_empty());
        let latest = set("LATEST_VOICE");
        let speakers = latest.as_ref().and_then(|_| set("LATEST_VOICE_SPEAKERS")).unwrap_or_default();
        let shop = Rc::new(Shop { signer: Signer::new(&key).with_latest(&speakers), key, base, library, latest });
        Ok(cell.get_or_init(|| shop).clone())
    })
}

impl Shop {
    /// A new client for each request, because the count of its calls is for one request.
    pub fn sarvam(&self, env: &Env, payer: &Payer) -> Sarvam<Net> {
        Sarvam::new(Net::with_relays(env), payer.key().unwrap_or(&self.key)).at(self.base.clone())
    }

    pub fn reach(&self, env: &Env, payer: &Payer) -> reach::Reach<Net> {
        reach::Reach::new(Net::with_relays(env), payer.key().unwrap_or(&self.key)).at(&self.base)
    }
}

#[event(fetch)]
async fn fetch(req: Request, env: Env, ctx: Context) -> Result<Response> {
    let came = Date::now().as_millis();
    let path = near::meant(&req.path(), req.headers().get(near::FOR)?.as_deref()).to_string();
    if path == "/mcp" {
        return mcp::answer(req, &env, &ctx).await;
    }
    if path.starts_with("/.well-known/oauth-") || path.starts_with("/.well-known/openid-configuration") {
        return Ok(Response::empty()?.with_status(404));
    }
    if path == "/api/telegram" {
        return telegram::hook(req, env, &ctx).await;
    }
    if !path.starts_with("/api/") && !path.starts_with("/v1/") {
        if let Some(home) = home(&req, &env) {
            // Nobody keeps it: the home can change.
            let to = Headers::from_iter([("location", home.as_str()), ("cache-control", "no-store")]);
            return Ok(Response::empty()?.with_status(302).with_headers(to));
        }
        if let Some(code) = path.strip_prefix(judge::PATH) {
            return judge_link(code, &env);
        }
        return env.assets("ASSETS")?.fetch_request(req).await;
    }
    if rematch::is_mine(&path) {
        return rematch::answer(req, &path, &env, &ctx).await;
    }
    // These answers carry a cookie. They must never get the header that opens them to every site.
    if account::worker::is_mine(&path) {
        if req.method() != Method::Get {
            // Any web page can send us a post from a visitor's browser. It must not use up the knocks of that visitor.
            if env.var("ORIGIN").is_ok_and(|ours| req.headers().get("origin").ok().flatten() != Some(ours.to_string())) {
                return account::worker::refuse(&Reason::Origin.into());
            }
            let sign_in = ["/guest", "/signin", "/passkeys"].iter().any(|p| path.contains(p));
            let (name, most) = if sign_in { ("in", SIGN_INS) } else { ("write", WRITES) };
            if let Some(wait) = net::knock(&env, &format!("{name}:{}", address(&req, &env)), most).await {
                return account::worker::refuse(&Refusal { reason: Reason::Limit, detail: None, retry_after: Some(wait.into()) });
            }
        }
        let ui = req.query::<Ui>().ok().and_then(|q| q.ui).unwrap_or_else(|| EN.into());
        return account::worker::answer(req, &env, |answer| {
            if path == "/v1/account/slips/due" {
                // An old or custom word with no matching sentence must not hide the next word.
                if let Some(due) = answer.body["due"].as_array_mut() {
                    LIBRARY.with(|l| due.retain(|s| practice_word(s).is_some_and(|(lang, word)| l.practice(lang, word, 1).is_some())));
                    due.truncate(1);
                }
            } else if path == "/v1/account/slips/practise" {
                if let Some(line) = practice_line(&answer.body, &ui, &env) {
                    answer.body["line"] = serde_json::json!(line);
                }
            }
        }).await;
    }
    if req.method() == Method::Options {
        return open_to_all(Response::empty()?.with_status(204));
    }
    if matches!(shown_pass(&req, &env), Shown::Bad) {
        // Never a public caller in its place: a judge would pay from the wrong pot and not know it.
        return open_to_all(Response::from_json(&serde_json::json!({ "error": "way" }))?.with_status(401));
    }
    if path == near::PATH && req.method() == Method::Post {
        let shop = match shop(&env) {
            Ok(shop) => shop,
            Err(f) => return open_to_all(refuse(&f, EN)?),
        };
        ctx.wait_until(net::warm_up(env.clone(), shop.base.clone()));
        let here = near::ticket(&shop.key, &address(&req, &env), came);
        return open_to_all(Response::from_json(&serde_json::json!({ "here": here }))?);
    }
    let ui = req.query::<Ui>().ok().and_then(|u| u.ui).filter(|u| speaks(u).is_some()).unwrap_or_else(|| EN.into());
    let ride = req.headers().get(RIDE)?.filter(|r| is_session(r));
    // When the caller hangs up, the work still ends, and what it did not use is given back.
    let done = Rc::new(Cell::new(None));
    let work = {
        let (done, path, env) = (done.clone(), path.clone(), env.clone());
        async move { done.set(Some(route(req, &path, &env, ui).await)) }.boxed_local().shared()
    };
    ctx.wait_until(work.clone());
    work.await;
    let (ui, answer) = done.take().ok_or("the work gave no answer")?;
    if let (Some(ride), Some(key), Ok(r)) = (ride, path.strip_prefix(PATH), &answer) {
        if let Some(price) = r.headers().get(RUPEES)? {
            let key = key.to_string();
            ctx.wait_until(async move { objects::note_sound(&env, &ride, &key, &price, false).await });
        }
    }
    let answer = open_to_all(match answer {
        Ok(r) => r,
        Err(f) => refuse(&f, &ui)?,
    })?;
    timed(answer, Date::now().as_millis().saturating_sub(came))
}

/// Writes the whole time on an answer that tells its steps, and the city of the guard. The time has the way of the clip into the
/// Worker in it, and not the way to the player.
fn timed(answer: Response, ms: u64) -> Result<Response> {
    if let Some(steps) = answer.headers().get("server-timing")? {
        let city = net::guard_city();
        let steps = if city.is_empty() || !steps.contains("guard;") { steps } else { format!("{steps}, guard-city;desc=\"{city}\"") };
        answer.headers().set("server-timing", &format!("{steps}, total;dur={ms}"))?;
    }
    Ok(answer)
}

/// The pass of [`near`], on the straight way. The front door knows the visitor better, so there a pass says nothing.
enum Shown {
    Nothing,
    Bad,
    Who(String),
}

fn shown_pass(req: &Request, env: &Env) -> Shown {
    // The tiny post of a page that has no pass yet sends an empty one.
    let Some(pass) = req.headers().get(near::PASS).ok().flatten().filter(|p| !p.is_empty() && !account::worker::through_the_front_door(req, env)) else {
        return Shown::Nothing;
    };
    let who = shop(env).ok().and_then(|shop| near::payer(&shop.key, &pass, &address(req, env), Date::now().as_millis()));
    who.map_or(Shown::Bad, Shown::Who)
}

/// Every day after midnight in India: see `triggers` in wrangler.jsonc.
#[event(scheduled)]
async fn scheduled(_: ScheduledEvent, env: Env, _: ScheduleContext) {
    practice_links::daily(&env).await;
    rematch::daily(&env).await;
}

fn practice_word(s: &serde_json::Value) -> Option<(strict_ear::Lang, &str)> {
    Some((speaks(s["lang"].as_str()?)?, s["meant"].as_str()?))
}

/// Only sign text from the library. Playing the link and checking speech use the usual guarded routes.
fn practice_line(s: &serde_json::Value, ui: &str, env: &Env) -> Option<crate::contract::Line> {
    let (lang, word) = practice_word(s)?;
    let shop = shop(env).ok()?;
    let a = shop.library.practice(lang, word, s["sentences"].as_u64()? as usize)?;
    let scene = shop.library.scenes.iter().find(|scene| scene.lang == lang)?;
    let sound = crate::sound::Sound::acted(&a.text, crate::desk::code(lang), &scene.npc.voice, engine::Moment::Line, false);
    Some(crate::contract::Line {
        id: "practice".into(), text: a.text.clone(), roman: strict_ear::roman(&a.text, lang),
        meaning: engine::pick(&a.meaning, ui).into(), audio: Some(shop.signer.url(&sound)), slow: None, recall: None,
    })
}

/// GET /judge/<code>. The answer is the home page for every code. Only the right one also gets the cookie.
fn judge_link(code: &str, env: &Env) -> Result<Response> {
    let ours = judge_code(env);
    if ours.as_ref().is_some_and(|c| c.len() < judge::SHORTEST_CODE) {
        console_error!("JUDGE_CODE is too short, so the judge link opens nothing");
    }
    let headers = Headers::from_iter([("location", "/"), ("cache-control", "no-store"), ("referrer-policy", "no-referrer")]);
    if let Some(cookie) = judge::ticket(ours.as_deref(), code, Date::now().as_millis()) {
        headers.set("set-cookie", &cookie)?;
    }
    Ok(Response::empty()?.with_status(303).with_headers(headers))
}

fn judge_code(env: &Env) -> Option<String> {
    env.secret("JUDGE_CODE").ok().map(|s| s.to_string())
}

/// Who pays: a key that the caller brought, or else the site. For the site it is the address, and before it the mark of the
/// judges for a browser that opened their link. A key that is refused never falls back to ours.
///
/// On the straight way only the pass of the front door says that somebody is a judge. A cookie says nothing there.
async fn payer(req: &Request, env: &Env) -> std::result::Result<Payer, Failure> {
    let address = address(req, env);
    if let Some(key) = req.headers().get(OWN_KEY).ok().flatten() {
        let payer = Payer::own(key.trim()).ok_or(Fail::Key)?;
        return match net::knock(env, &format!("own:{address}"), OWN_CALLS).await {
            Some(_) => Err(Fail::Busy.into()),
            None => Ok(payer),
        };
    }
    match shown_pass(req, env) {
        Shown::Who(who) => return Ok(Payer::site(who)),
        Shown::Bad => return Err(Failure::with(Fail::Input, "this pass is not good")),
        Shown::Nothing => {}
    }
    let cookies = req.headers().get("cookie").ok().flatten().filter(|_| !account::worker::round_the_front_door(req, env));
    let is_judge = judge::is_judge(judge_code(env).as_deref(), cookies.as_deref(), Date::now().as_millis());
    Ok(Payer::site(if is_judge { format!("{JUDGE}{address}") } else { address }))
}

/// The address of this page at the home of the site, when it was opened somewhere else. A Worker without the secret of the front
/// door cannot tell its requests from others. Then it moves nothing, because every page would go round for ever.
fn home(req: &Request, env: &Env) -> Option<String> {
    let home = env.var("HOME").ok()?.to_string();
    let page = matches!(req.method(), Method::Get | Method::Head) && account::worker::round_the_front_door(req, env);
    page.then(|| crate::home::moved(&home, req.url().ok()?.as_str())).flatten()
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
    let r = Response::from_json(&body)?.with_status(f.kind.status());
    if let Some(seconds) = body["retryAfter"].as_u64() {
        r.headers().set("retry-after", &seconds.to_string())?;
    }
    Ok(r)
}

/// Any site may call these routes. The one cookie that they read is the mark of a judge, and a browser never sends that one from
/// another site. The routes of the account read more, and they never come here.
fn open_to_all(r: Response) -> Result<Response> {
    // The headers of an answer that came from a Durable Object are locked, so this is a new set.
    let h = Headers::new();
    for (name, value) in r.headers() {
        h.set(&name, &value)?;
    }
    h.set("access-control-allow-origin", "*")?;
    h.set("access-control-allow-methods", "GET, POST, OPTIONS")?;
    h.set("access-control-allow-headers", "content-type, authorization, x-ride, x-way, x-for")?;
    h.set("access-control-expose-headers", &format!("{RUPEES}, server-timing, retry-after, {}", near::OURS))?;
    h.set(near::OURS, "1")?;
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
    let payer = match payer(&req, env).await {
        Ok(payer) => payer,
        Err(f) => return (ui, Err(f)),
    };
    match (req.method(), path) {
        (Method::Get, "/api/scenes") => {
            let all: Vec<_> = LIBRARY.with(|l| l.scenes.iter().map(|s| scene_info(s, &ui, l)).collect());
            (ui, Response::from_json(&all).map_err(broken))
        }
        (Method::Get, p) if p.starts_with(PATH) => {
            let answer = objects::sound(env, &p[PATH.len()..], &payer).await;
            (ui, answer)
        }
        (Method::Get, p) if phone::is_mine(p) => (ui, phone::line(req, env, &payer).await),
        (Method::Get, near::WAY) => (ui, way(req, env, &payer)),
        (Method::Get, "/v1/open") => (ui, open(env, &payer).await),
        (Method::Post, "/v1/sarvam-key") => (ui, try_key(env, &payer).await),
        (Method::Get, "/api/receipt") => (ui, receipt(req, env).await),
        (Method::Get, "/api/count") => (ui, count(req, env).await),
        (Method::Post, "/api/start") => start(req, env, &payer, ui).await,
        (Method::Post, "/v1/ear") => ear(req, env, &payer, ui).await,
        (Method::Get, "/v1/phrases") => (ui, phrases()),
        (Method::Post, "/v1/phrases") => phrase(req, env, &payer, ui).await,
        (Method::Post, p) if reach::is_mine(p) => reach::answer(req, p, env, &payer, ui).await,
        (Method::Post, "/api/turn") => (ui, turn(req, env, &payer, "turn").await),
        (Method::Post, "/api/drill") => (ui, turn(req, env, &payer, "drill").await),
        (Method::Post, "/api/carry-on") => (ui, carry_on(req, env, &payer).await),
        (Method::Post, "/api/means") => (ui, means(req, env, &payer).await),
        (Method::Post, "/api/voice") => (ui, turn(req, env, &payer, "voice").await),
        _ => (ui, Err(Failure::with(Fail::Input, "no such path"))),
    }
}

/// Who asks, for the spend guard. These are hashes, so no address is stored. IPv6 homes own a /64, so that is one address,
/// and the /48 around it is a second name with a limit of its own.
fn address(req: &Request, env: &Env) -> String {
    let ip = account::worker::visitor(req, env);
    let salt = env.secret("SARVAM_API_KEY").map(|s| s.to_string()).unwrap_or_default();
    let hash = |name: String| hex(&Sha256::new().chain_update(&salt).chain_update(name).finalize()[..8]);
    match ip.parse::<std::net::IpAddr>() {
        Ok(std::net::IpAddr::V6(v6)) => match v6.to_ipv4_mapped() {
            Some(v4) => hash(v4.to_string()),
            None => format!("{} {NETWORK}{}", hash(format!("{:?}", &v6.segments()[..4])), hash(format!("{:?}", &v6.segments()[..3]))),
        },
        _ => hash(ip),
    }
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn is_session(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_hexdigit())
}

#[derive(Deserialize)]
struct Ride {
    session: String,
}

/// GET /api/receipt: what the whole ride used at Sarvam. For the end screen.
async fn receipt(req: Request, env: &Env) -> Answer {
    let session = req.query::<Ride>().ok().map(|r| r.session).filter(|s| is_session(s)).ok_or(Fail::Gone)?;
    objects::ask_session(env, &session, "receipt", &[], vec![], None).await
}

/// POST /api/carry-on: the player does not say the asked word again. No money and no listen.
async fn carry_on(mut req: Request, env: &Env, payer: &Payer) -> Answer {
    let ask = req.json::<Ride>().await.map_err(|_| Failure::with(Fail::Input, "send { session }"))?;
    let session = Some(ask.session).filter(|s| is_session(s)).ok_or(Fail::Gone)?;
    objects::ask_session(env, &session, "carry-on", &[], vec![], Some(payer)).await
}

#[derive(Deserialize)]
struct HeardAsk {
    session: String,
    text: String,
}

/// POST /api/means: what does this line say that he heard? For the screen, while he speaks.
async fn means(mut req: Request, env: &Env, payer: &Payer) -> Answer {
    let ask = req.json::<HeardAsk>().await.map_err(|_| Failure::with(Fail::Input, "send { session, text }"))?;
    let session = Some(ask.session).filter(|s| is_session(s)).ok_or(Fail::Gone)?;
    if !(1..=LONGEST_HEARD).contains(&ask.text.trim().chars().count()) {
        return Err(Failure::with(Fail::Input, "text is the line that he heard, up to 200 characters"));
    }
    objects::ask_session(env, &session, "means", &[], ask.text.into_bytes(), Some(payer)).await
}

#[derive(Deserialize)]
struct StartAsk {
    #[serde(rename = "recentDays")]
    recent_days: Option<serde_json::Value>,
    practice: Option<serde_json::Value>,
    city: String,
    scene: Option<String>,
    ui: Option<String>,
}

/// GET /api/count, for us only: the rupees of each pot. The caller shows a proof that it has the key of Sarvam, and not the key.
/// See `crates/edge/count.py`.
async fn count(req: Request, env: &Env) -> Answer {
    let header = req.headers().get("authorization").ok().flatten().unwrap_or_default();
    let proof = header.strip_prefix("Bearer ").unwrap_or_default();
    let ours = ::reach::Seal::new(&shop(env)?.key, "count").open::<bool>(proof, Date::now().as_millis());
    if ours != Some(true) {
        return Err(Failure::with(Fail::Input, "no such path"));
    }
    Response::from_json(&net::count(env).await?).map_err(broken)
}

#[derive(Deserialize)]
struct Way {
    here: Option<String>,
}

/// GET /v1/way: the straight address of this Worker, when it has one, and with a ticket the pass for it. See [`near`].
fn way(req: Request, env: &Env, payer: &Payer) -> Answer {
    let straight = env.var("STRAIGHT").ok().map(|v| v.to_string()).filter(|v| !v.is_empty());
    let mut out = serde_json::json!({ "straight": straight });
    if let Some(ticket) = req.query::<Way>().ok().and_then(|w| w.here).filter(|_| !payer.is_own()) {
        let pass = near::pass(&shop(env)?.key, &ticket, &payer.who, Date::now().as_millis());
        out["pass"] = pass.ok_or_else(|| Failure::with(Fail::Input, "this ticket is not good"))?.into();
        out["seconds"] = (near::PASS_MS / 1000).into();
    }
    Response::from_json(&out).map_err(broken)
}

/// GET /v1/open: can the street listen now? The app asks before it asks for the microphone.
async fn open(env: &Env, payer: &Payer) -> Answer {
    let mut out = serde_json::json!({ "open": true });
    if let Err(f) = Purse::look(env, payer, ROOM_FOR_A_RIDE).await {
        let why = LIBRARY.with(|l| f.body(l, EN));
        out = serde_json::json!({ "open": false });
        for name in ["reason", "full", "retryAfter"] {
            if let Some(v) = why.get(name) {
                out[name] = v.clone();
            }
        }
    }
    let r = Response::from_json(&out).map_err(broken)?;
    r.headers().set("cache-control", "no-store").map_err(broken)?;
    Ok(r)
}

/// POST /v1/sarvam-key: does Sarvam know the key that the caller brought? The request to Sarvam has no text in it, so a good
/// key is told that the text is missing, and nobody pays.
async fn try_key(env: &Env, payer: &Payer) -> Answer {
    let key = payer.key().ok_or_else(|| Failure::with(Fail::Input, format!("the header {OWN_KEY} is missing")))?;
    let ask = sarvam::Request {
        url: format!("{}/translate", shop(env)?.base),
        headers: vec![("api-subscription-key", key.into()), ("content-type", "application/json".into())],
        body: b"{}".to_vec(),
    };
    match sarvam::Transport::send(&Net::straight(), ask).await.map(|a| a.status) {
        Ok(401 | 403) => Err(Fail::Key.into()),
        Ok(402) => Err(Fail::Wallet.into()),
        Ok(400 | 422) => Response::from_json(&serde_json::json!({ "ok": true })).map_err(broken),
        _ => Err(Fail::Busy.into()),
    }
}

async fn start(mut req: Request, env: &Env, payer: &Payer, ui: String) -> (String, Answer) {
    let Ok(ask) = req.json::<StartAsk>().await else {
        return (ui, Err(Failure::with(Fail::Input, "send { city, scene?, ui }")));
    };
    let ui = ask.ui.filter(|u| speaks(u).is_some()).unwrap_or(ui);
    let answer = async {
        let library = LIBRARY.with(Rc::clone);
        let scene = library.in_city(&ask.city, ask.scene.as_deref()).ok_or_else(|| Failure::with(Fail::Input, "no such city or scene"))?;
        // Nobody starts a ride that the street cannot finish.
        Purse::look(env, payer, ROOM_FOR_A_RIDE).await?;
        let mut id = [0u8; 16];
        getrandom::fill(&mut id).map_err(|e| Failure::with(Fail::Server, e.to_string()))?;
        let recent = ask.recent_days.and_then(|v| serde_json::from_value::<Vec<engine::Day>>(v).ok());
        let practice: Vec<String> = ask.practice.and_then(|v| serde_json::from_value(v).ok()).unwrap_or_default();
        let words: Vec<_> = practice.into_iter().take(12).filter(|w| w.len() <= 128 && !w.is_empty()).collect();
        let body = serde_json::to_vec(&(recent.filter(|r| r.len() <= 4), words)).map_err(|_| Fail::Server)?;
        objects::ask_session(env, &hex(&id), "start", &[("scene", &scene.id), ("ui", &ui)], body, Some(payer)).await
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
///
/// The limits of the address hold for each call. A developer's key has limits of its own for a day, and pays too: a person
/// with many keys gets no more than one with none. The limit of the day for all of us holds in every case.
async fn ear(mut req: Request, env: &Env, payer: &Payer, ui: String) -> (String, Answer) {
    let fields = match Fields::read(&mut req, LARGEST_PASSAGE).await {
        Ok(f) => f,
        Err(e) => return (ui, Err(e)),
    };
    let ui = fields.text("ui").filter(|u| speaks(u).is_some()).unwrap_or(ui);
    let answer = async {
        let text = fields.need("text")?;
        let words = text.split_whitespace().count();
        if text.chars().count() > LONGEST_PASSAGE || words > MOST_WORDS {
            return Err(Failure::with(Fail::Input, format!("the text must be {MOST_WORDS} words and {LONGEST_PASSAGE} characters or less")));
        }
        let code = fields.need("lang")?;
        judged(&code)?;
        let audio = fields.file("audio", LARGEST_PASSAGE).await?;

        let seconds = (audio.len() as f32 / WAV_SECOND).min(LONGEST_LISTEN);
        let worst = worst_case(seconds, words);
        // Only our own pages know that a clip is a sample file. Without the word, nothing of a clip is kept.
        let sample = fields.text("fixed").is_some_and(|f| f == "yes");
        let lesson = fields.text("lesson");
        let payer = &payer.for_request(fields.text("request"));
        with_key(&req, env, payer, worst, seconds, async |who| {
            ear::hear(env, ear::Ask { text: &text, lang: &code, ui: &ui }, &audio, sample, lesson.as_deref(), &who).await
        })
        .await
    };
    let answer = answer.await;
    (ui, answer)
}

/// Work that a developer's key can pay for, next to the limits of the address. `worst` is the most that it can cost.
async fn with_key(req: &Request, env: &Env, payer: &Payer, worst: u64, seconds: f32, work: impl AsyncFnOnce(Payer) -> Answer) -> Answer {
    if payer.is_own() {
        return work(payer.clone()).await;
    }
    let pass = match account::worker::open_ear(req, env, worst).await {
        Ok(pass) => pass,
        Err(refusal) => return account::worker::refuse(&refusal).map_err(broken),
    };
    let who = pass.as_ref().map_or_else(|| payer.who.clone(), |p| format!("{} {}", payer.who, p.who()));
    let answer = work(payer.named(who)).await;
    if let Some(pass) = pass {
        let spent = match &answer {
            // An answer with no price did cost nothing: it was refused before the first listen.
            Ok(r) => r.headers().get(RUPEES).ok().flatten().and_then(|v| v.parse::<f64>().ok()).map_or(0, |r| (r * 1e6).round() as u64),
            // Nobody knows what it did cost.
            Err(_) => worst,
        };
        pass.close(if spent > 0 { seconds.into() } else { 0.0 }, spent).await;
    }
    answer
}

/// GET /v1/phrases: the languages that Sarvam hears and does not speak, with ten phrases each and how good the ear is there.
fn phrases() -> Answer {
    let r = LIBRARY.with(|l| Response::from_json(&l.heard)).map_err(broken)?;
    r.headers().set("cache-control", "public, max-age=3600").map_err(broken)?;
    Ok(r)
}

/// POST /v1/phrases: one listen, and what it wrote next to the phrase. The limits are those of /v1/ear.
async fn phrase(mut req: Request, env: &Env, payer: &Payer, ui: String) -> (String, Answer) {
    let fields = match Fields::read(&mut req, LARGEST_CLIP).await {
        Ok(f) => f,
        Err(e) => return (ui, Err(e)),
    };
    let ui = fields.text("ui").filter(|u| speaks(u).is_some()).unwrap_or(ui);
    let answer = async {
        let (code, id) = (fields.need("lang")?, fields.need("phrase")?);
        LIBRARY.with(|l| phrase_of(l, &code, &id).map(|_| ()))?;
        let audio = fields.file("audio", LARGEST_CLIP).await?;
        let seconds = (audio.len() as f32 / WAV_SECOND).min(LONGEST_CLIP);
        let payer = &payer.for_request(fields.text("request"));
        with_key(&req, env, payer, worst_listen(seconds), seconds, async |who| {
            ear::phrase(env, ear::Ask { text: &id, lang: &code, ui: &ui }, &audio, &who).await
        })
        .await
    };
    let answer = answer.await;
    (ui, answer)
}

/// The three calls that belong to a session. The form is read here.
async fn turn(mut req: Request, env: &Env, payer: &Payer, what: &str) -> Answer {
    let (name, largest) = if what == "voice" { ("sample", LARGEST_SAMPLE) } else { ("audio", LARGEST_CLIP) };
    let fields = Fields::read(&mut req, largest).await?;
    let session = fields.need("session")?;
    if !is_session(&session) {
        return Err(Fail::Gone.into());
    }
    if what == "voice" && fields.text("consent").as_deref() != Some("yes") {
        return Err(Failure::with(Fail::Input, "a voice is copied only after a clear yes from its speaker"));
    }
    let (line, word) = (fields.text("line").unwrap_or_default(), fields.text("word").unwrap_or_default());
    let loud = fields.text("loud").unwrap_or_default();
    let at = fields.text("at").filter(|at| at.parse::<u32>().is_ok()).unwrap_or_default();
    let audio = fields.file(name, largest).await?;
    if let (true, Ok(clip)) = (what != "voice", clip(&audio, LONGEST_CLIP)) {
        let some = |field| Some(field).filter(|f: &&str| !f.is_empty());
        if what == "drill" && word.is_empty() {
            return Err(Failure::with(Fail::Input, "the field \"word\" is missing"));
        }
        let word = some(&*word).filter(|_| what == "drill");
        let ask = ride::Turn { ride: &session, word, line: some(&line), loud: &loud, at: &at };
        return ride::turn(env, ask, &clip, &payer.for_request(fields.text("request"))).await;
    }
    // A voice copy, and a clip that nobody can hear. The ride knows what silence means there.
    objects::ask_session(env, &session, what, &[("line", &line), ("word", &word), ("loud", &loud)], audio, Some(payer)).await
}
