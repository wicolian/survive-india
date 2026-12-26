use crate::budget::{until_tomorrow, Answer, Full};
use crate::contract::{Fail, Failure};
use futures_util::StreamExt;
use sarvam::{NetError, Request as Out, Response as In, Transport};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::cell::{Cell, RefCell};
use std::future::Future;
use std::time::Duration;
use worker::js_sys::Uint8Array;
use worker::*;

/// The Worker's own way to the internet.
///
/// Cloudflare lets one request wait for 6 answers at the same time, on every plan. The next ones stand in line until one of the
/// six has come. A listen takes about 0.1 s from here. A relay is a Durable Object, the nearest ones are in Singapore, and a call
/// through one takes 0.2 s or more. So a call goes straight out while the line is short. Only in a long passage, where many words
/// are heard at the same time, the rest goes through relays, which have a limit of their own.
pub struct Net {
    relays: Option<ObjectNamespace>,
    /// The calls that wait for their answer now.
    open: Cell<u32>,
}

/// A call that waits for its answer. It counts until it is dropped, also when nobody waits for it any more.
struct Waiting<'a>(&'a Cell<u32>);

impl Drop for Waiting<'_> {
    fn drop(&mut self) {
        self.0.set(self.0.get() - 1);
    }
}

/// Goes before the name of each object that calls Sarvam and has no books to keep. An object stays for ever where it was first
/// asked for. The old ones were asked for from Los Angeles and Singapore, before the Worker had its place in `wrangler.jsonc`.
pub const NEAR: &str = "in-";
/// Three times what may wait at once: the last of them starts after two answers.
const STRAIGHT: u32 = 18;
const RELAYS: u32 = 12;
/// One relay gets so many calls before the next one is woken.
const FOR_ONE_RELAY: u32 = 6;

impl Net {
    pub fn with_relays(env: &Env) -> Net {
        Net { relays: env.durable_object("RELAY").ok(), open: Cell::new(0) }
    }

    /// For a relay itself.
    pub fn straight() -> Net {
        Net { relays: None, open: Cell::new(0) }
    }
}

/// Only the photo reader needs this: it asks "is it ready?" one call after the other.
impl reach::Get for Net {
    async fn get(&self, url: &str, headers: &[(&'static str, String)]) -> std::result::Result<In, NetError> {
        let fail = |e: Error| NetError(e.to_string());
        let all = Headers::new();
        for (name, value) in headers {
            all.set(name, value).map_err(fail)?;
        }
        let mut init = RequestInit::new();
        init.with_method(Method::Get).with_headers(all);
        straight(Request::new_with_init(url, &init).map_err(fail)?).await
    }
}

async fn straight(request: Request) -> std::result::Result<In, NetError> {
    let fail = |e: Error| NetError(e.to_string());
    let controller = AbortController::default();
    let signal = controller.signal();
    let mut stop = Stop(Some(controller));
    let answer = Fetch::Request(request).send_with_signal(&signal).await.map_err(fail)?;
    stop.0 = None;
    incoming(answer)
}

/// Stops the request when nobody waits for it any more.
struct Stop(Option<AbortController>);

impl Drop for Stop {
    fn drop(&mut self) {
        if let Some(c) = self.0.take() {
            c.abort();
        }
    }
}

impl Transport for Net {
    async fn send(&self, out: Out) -> std::result::Result<In, NetError> {
        let fail = |e: Error| NetError(e.to_string());
        let headers = Headers::new();
        for (name, value) in &out.headers {
            headers.set(name, value).map_err(fail)?;
        }
        let mut init = RequestInit::new();
        init.with_method(Method::Post).with_headers(headers.clone()).with_body(Some(Uint8Array::from(out.body.as_slice()).into()));
        let n = self.open.replace(self.open.get() + 1);
        let _waiting = Waiting(&self.open);
        if let Some(relays) = self.relays.as_ref().filter(|_| n >= STRAIGHT) {
            headers.set(RELAY_TO, &out.url).map_err(fail)?;
            let relay = relays.get_by_name(&format!("{NEAR}relay-{}", (n - STRAIGHT) / FOR_ONE_RELAY % RELAYS)).map_err(fail)?;
            let request = Request::new_with_init("https://relay/", init.with_headers(headers)).map_err(fail)?;
            return incoming(relay.fetch_with_request(request).await.map_err(fail)?);
        }
        straight(Request::new_with_init(&out.url, &init).map_err(fail)?).await
    }

    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        Delay::from(Duration::from_millis(ms as u64))
    }

    fn now_ms(&self) -> u64 {
        Date::now().as_millis()
    }
}

fn incoming(mut answer: Response) -> std::result::Result<In, NetError> {
    let retry_after = answer.headers().get("retry-after").ok().flatten().and_then(|v| v.parse().ok());
    let status = answer.status_code();
    if status == 429 {
        console_warn!("429 from Sarvam");
    }
    let body = answer.stream().map_err(|e| NetError(e.to_string()))?.map(|b| b.map_err(|e| NetError(e.to_string())));
    Ok(In { status, retry_after, body: Box::pin(body) })
}

/// On an answer of one of our objects: the city where it runs.
pub const PLACE: &str = "x-place";

/// The header that tells a relay where to send a call. Relays can only be reached from inside the Worker.
pub const RELAY_TO: &str = "x-relay-to";

/// The header with the caller's own key of Sarvam. It is not in the list of [`super::open_to_all`], so no other site can
/// send it from a browser. Inside the Worker the same header takes the key to the Durable Objects.
pub const OWN_KEY: &str = "x-sarvam-key";

/// Who pays Sarvam for a request.
///
/// An own key lives as long as its request. It goes to Sarvam and to nobody else: it is not stored, and this type cannot be
/// printed, so it is not in a log.
#[derive(Clone)]
pub struct Payer {
    /// The name in the book of the guard.
    pub who: String,
    own: Option<String>,
    /// The number that the app gave this request: see [`crate::budget::Seen`].
    request: Option<String>,
}

impl Payer {
    /// The site pays, from the limits of this name.
    pub fn site(who: String) -> Payer {
        Payer { who, own: None, request: None }
    }

    /// `None` when this cannot be a key.
    pub fn own(key: &str) -> Option<Payer> {
        let fits = (16..=200).contains(&key.len()) && key.bytes().all(|b| b.is_ascii_graphic());
        fits.then(|| Payer { who: "own".into(), own: Some(key.into()), request: None })
    }

    /// Inside a Durable Object: the name is a field of the link, and the key is a header.
    pub fn passed_on(who: &str, req: &Request) -> Payer {
        Payer { who: who.into(), own: req.headers().get(OWN_KEY).ok().flatten(), request: None }
    }

    /// `request`: the number of the request, when it has one.
    pub fn for_request(&self, request: Option<String>) -> Payer {
        Payer { request: request.filter(|r| super::is_session(r)), ..self.clone() }
    }

    /// The same request, with more names in the book of the guard.
    pub fn named(&self, who: String) -> Payer {
        Payer { who, ..self.clone() }
    }

    pub fn request(&self) -> &str {
        self.request.as_deref().unwrap_or_default()
    }

    pub fn key(&self) -> Option<&str> {
        self.own.as_deref()
    }

    pub fn is_own(&self) -> bool {
        self.own.is_some()
    }
}

/// Money that was taken from the guard for one request.
pub struct Purse {
    /// `None`: the caller pays with an own key. Our pots and our listens of a minute have nothing to do with it.
    guard: Option<Stub>,
    address: String,
    taken: u64,
    /// The listens that may go at once. In a full minute a turn gets fewer than it asked for.
    pub listens: u32,
    day: u64,
    photo: bool,
}

impl Purse {
    /// Takes the worst case before anything is spent, and waits for a place in the lane of listens. No answer from the
    /// guard means no.
    pub async fn open(env: &Env, payer: &Payer, micros: u64, listens: u32) -> std::result::Result<Purse, Failure> {
        Purse::take(env, payer, json!({"address": payer.who, "micros": micros, "listens": listens})).await
    }

    /// For a turn of the game. `first` is how many of the listens matter most: see [`crate::budget::Lanes::enter_a_turn`].
    pub async fn open_for_a_talk(env: &Env, payer: &Payer, micros: u64, listens: u32, first: u32) -> std::result::Result<Purse, Failure> {
        Purse::take(env, payer, json!({"address": payer.who, "micros": micros, "listens": listens, "first": first})).await
    }

    /// For a photo. A second one from the same address has to wait.
    pub async fn open_for_photo(env: &Env, payer: &Payer, micros: u64) -> std::result::Result<Purse, Failure> {
        Purse::take(env, payer, json!({"address": payer.who, "micros": micros, "listens": 0, "photo": true})).await
    }

    /// Is there room for this much money today? It takes nothing.
    pub async fn look(env: &Env, payer: &Payer, micros: u64) -> std::result::Result<(), Failure> {
        if payer.is_own() {
            return Ok(());
        }
        let full: Option<Full> = post(&guard(env)?, "look", &json!({"address": payer.who, "micros": micros, "listens": 0})).await.map_err(closed)?;
        full.map_or(Ok(()), |whose| Err(is_full(whose)))
    }

    async fn take(env: &Env, payer: &Payer, mut ask: serde_json::Value) -> std::result::Result<Purse, Failure> {
        if payer.is_own() {
            let listens = ask["listens"].as_u64().unwrap_or(0) as u32;
            return Ok(Purse { guard: None, address: String::new(), taken: 0, listens, day: 0, photo: false });
        }
        let guard = guard(env)?;
        ask["request"] = json!(payer.request);
        let mut waited = 0;
        let (answer, day, listens, full) = loop {
            ask["waited"] = waited.into();
            let (answer, day, wait, listens, full): (Answer, u64, u32, u32, Option<Full>) = post(&guard, "take", &ask).await.map_err(closed)?;
            if wait > 0 {
                Delay::from(Duration::from_millis(wait as u64)).await;
            }
            if answer != Answer::Later {
                break (answer, day, listens, full);
            }
            waited += wait.max(1);
        };
        match answer {
            Answer::Yes => Ok(Purse {
                guard: Some(guard),
                address: ask["address"].as_str().unwrap_or_default().into(),
                taken: ask["micros"].as_u64().unwrap_or(0),
                listens,
                day,
                photo: ask["photo"] == true,
            }),
            Answer::Spent => Err(is_full(full.unwrap_or(Full::Street))),
            Answer::Slow | Answer::Later | Answer::Again => Err(Fail::Busy.into()),
            Answer::Photo => Err(Fail::Photo.into()),
        }
    }

    /// What another part of the Worker needs to close this purse in our place. `None`: the caller pays with an own key.
    pub fn hand_over(self) -> Option<Taken> {
        self.guard.map(|_| Taken { address: self.address, taken: self.taken, listens: self.listens, day: self.day })
    }

    pub fn handed_over(env: &Env, taken: Option<Taken>, listens: u32) -> std::result::Result<Purse, Failure> {
        let Some(t) = taken else {
            return Ok(Purse { guard: None, address: String::new(), taken: 0, listens, day: 0, photo: false });
        };
        Ok(Purse { guard: Some(guard(env)?), address: t.address, taken: t.taken, listens: t.listens, day: t.day, photo: false })
    }

    pub fn hold(&self) -> Hold {
        Hold { address: self.address.clone(), taken: self.taken, day: self.day, spent: 0 }
    }

    /// Gives back what was not used. When this fails, the guard only thinks that we spent more.
    pub fn close(self, spent: u64, listens: u32) -> impl Future<Output = ()> + 'static {
        async move {
            let Some(guard) = &self.guard else { return };
            let body = json!({"address": self.address, "taken": self.taken, "spent": spent, "day": self.day,
                "planned": self.listens, "listens": listens, "photo": self.photo});
            if let Err(e) = post::<serde_json::Value>(guard, "settle", &body).await {
                console_error!("the guard did not settle: {e}");
            }
        }
    }
}

/// An open [`Purse`] on its way from the object of a ride to the Worker.
#[derive(Serialize, Deserialize)]
pub struct Taken {
    address: String,
    taken: u64,
    listens: u32,
    day: u64,
}

/// A note about an open [`Purse`], for an object that can die before it closes it. The object that finds the note gives back
/// what cannot have been spent.
#[derive(Serialize, Deserialize)]
pub struct Hold {
    address: String,
    taken: u64,
    day: u64,
    /// The most that the work can have cost so far.
    pub spent: u64,
}

impl Hold {
    /// The lane of listens is left alone: it forgets a lost call by itself.
    pub async fn settle(self, env: &Env) {
        let body = json!({"address": self.address, "taken": self.taken, "spent": self.spent.min(self.taken), "day": self.day,
            "planned": 0, "listens": 0, "photo": false});
        let done = async { post::<serde_json::Value>(&guard(env).map_err(|_| "no guard")?, "settle", &body).await };
        if let Err(e) = done.await {
            console_error!("the guard did not settle: {e}");
        }
    }
}

/// Knocks at the door of the account routes. The seconds to wait, or `None`: come in.
pub async fn knock(env: &Env, who: &str, most: u32) -> Option<u32> {
    let answer = async {
        let door = env.durable_object("GUARD")?.get_by_name("door")?;
        post(&door, "knock", &json!([who, most])).await
    };
    // The account has limits of its own behind this one.
    answer.await.unwrap_or_else(|e: Error| {
        console_error!("the door did not answer: {e}");
        None
    })
}

thread_local! {
    static WARMED: Cell<u64> = const { Cell::new(0) };
    static GUARD_CITY: RefCell<String> = const { RefCell::new(String::new()) };
}

/// Where the guard runs, when it has said so.
pub fn guard_city() -> String {
    GUARD_CITY.with_borrow(String::clone)
}
const WARM_MS: u64 = 15_000;

/// The player opened the microphone. Opens what the clip will need: the guard, and a connection to Sarvam. It costs nothing, and
/// it happens at most once in 15 seconds in each running Worker, however many ask for it.
pub async fn warm_up(env: Env, sarvam: String) {
    let now = Date::now().as_millis();
    if now < WARMED.get() + WARM_MS {
        return;
    }
    WARMED.set(now);
    let mut init = RequestInit::new();
    init.with_method(Method::Head);
    let knock = async {
        if let Ok(request) = Request::new_with_init(&sarvam, &init) {
            let _ = Fetch::Request(request).send().await;
        }
    };
    let look = async {
        let _ = Purse::look(&env, &Payer::site(String::new()), 0).await;
    };
    futures_util::future::join(knock, look).await;
}

/// What each pot has given: see [`crate::pots`].
pub async fn count(env: &Env) -> std::result::Result<serde_json::Value, Failure> {
    let guard = guard(env)?;
    let mut all: serde_json::Value = post(&guard, "count", &json!(null)).await.map_err(closed)?;
    // How far the guard is: each paid request waits for one such way. The first call can have opened the guard, so this is the second.
    let from = Date::now().as_millis();
    let _: serde_json::Value = post(&guard, "count", &json!(null)).await.map_err(closed)?;
    all["guardMs"] = json!(Date::now().as_millis() - from);
    Ok(all)
}

fn closed(e: Error) -> Failure {
    Failure::with(Fail::Budget, format!("the spend guard did not answer: {e}"))
}

fn is_full(whose: Full) -> Failure {
    Failure { full: Some((whose, until_tomorrow(Date::now().as_millis()))), ..Fail::Budget.into() }
}

fn guard(env: &Env) -> std::result::Result<Stub, Failure> {
    env.durable_object("GUARD").and_then(|g| g.get_by_name("one")).map_err(closed)
}

/// Asks the internet in which city this code runs, for `server-timing`. Three letters, like `SIN`.
pub async fn city() -> Option<String> {
    let trace = Fetch::Url("https://cloudflare.com/cdn-cgi/trace".parse().ok()?).send().await.ok()?.text().await.ok()?;
    let city = trace.lines().find_map(|l| l.strip_prefix("colo="))?;
    (city.len() == 3 && city.bytes().all(|b| b.is_ascii_uppercase())).then(|| city.into())
}

async fn post<T: serde::de::DeserializeOwned>(guard: &Stub, what: &str, body: &serde_json::Value) -> Result<T> {
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_body(Some(body.to_string().into()));
    let mut answer = guard.fetch_with_request(Request::new_with_init(&format!("https://guard/{what}"), &init)?).await?;
    if let Some(city) = answer.headers().get(PLACE)? {
        GUARD_CITY.replace(city);
    }
    if answer.status_code() != 200 {
        return Err(Error::RustError(format!("status {}", answer.status_code())));
    }
    answer.json().await
}
