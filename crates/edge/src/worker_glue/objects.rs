//! The Durable Objects: a play, the spend guard, the store of spoken lines, the public ear, and the
//! relays.

use super::net::{Net, Payer, Purse, NEAR, OWN_KEY, RELAY_TO};
use super::{broken, hex, refuse, shop, RUPEES};
use crate::budget::{Answer as Money, Book, Door, Full, Lanes, Limits, Place};
use crate::contract::{EarReport, Fail, Failure, SarvamReceipt};
use crate::desk::{clip, FREE_WORDS, first_listens, fits, judged, listens_for, phrase_of, worst_case, worst_listen, Desk, LONGEST_CLIP, LONGEST_LISTEN};
use crate::kept::{self, Kept};
use crate::play::{Session, Street, LIFE_MS};
use crate::pots::{Pot, Pots, Share, Shares};
use crate::sound::{Sound, PATH};
use sarvam::{Bill, Codec, Cost, Limit, Product, Speak, Transport};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::cell::{Cell, RefCell};
use std::collections::HashSet;
use std::future::Future;
use std::rc::Rc;
use std::time::Duration;
use worker::js_sys::{encode_uri_component, Uint8Array};
use worker::*;

type Answer = std::result::Result<Response, Failure>;

/// Sarvam counts the listens of the whole account in a minute. A crowded moment passes, and a person rather waits a few
/// seconds than sees an error. Work that ends in `busy` has changed nothing, so it can run again.
pub(super) async fn patient<V, F: Future<Output = std::result::Result<V, Failure>>>(mut work: impl FnMut() -> F) -> std::result::Result<V, Failure> {
    for wait in [1_200, 2_500] {
        match work().await {
            Err(f) if f.kind == Fail::Busy => {
                console_warn!("busy, the whole step waits {wait} ms");
                Delay::from(Duration::from_millis(wait)).await
            }
            done => return done,
        }
    }
    work().await
}

fn now_ms() -> u64 {
    Date::now().as_millis()
}

fn query(fields: &[(&str, &str)]) -> String {
    fields.iter().map(|(k, v)| format!("{k}={}", String::from(encode_uri_component(v)))).collect::<Vec<_>>().join("&")
}

/// `url` must not hold the key of a payer: a link can end in a log.
async fn ask(stub: Stub, url: String, body: Vec<u8>, payer: Option<&Payer>) -> Answer {
    let headers = Headers::new();
    if let Some(key) = payer.and_then(Payer::key) {
        headers.set(OWN_KEY, key).map_err(broken)?;
    }
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_headers(headers).with_body(Some(Uint8Array::from(body.as_slice()).into()));
    let request = Request::new_with_init(&url, &init).map_err(broken)?;
    stub.fetch_with_request(request).await.map_err(broken)
}

pub async fn ask_session(env: &Env, id: &str, what: &str, fields: &[(&str, &str)], body: Vec<u8>, payer: Option<&Payer>) -> Answer {
    let stub = env.durable_object("PLAY").and_then(|n| n.get_by_name(id)).map_err(broken)?;
    let url = format!("https://play/{what}?id={id}&{}&{}", query(fields), query(&[("address", payer.map_or("", |p| &p.who))]));
    ask(stub, url, body, payer).await
}

/// The sound of a link, from the store or fresh from Bulbul. `key` is the last part of the link.
pub async fn sound(env: &Env, key: &str, payer: &Payer) -> Answer {
    // The signature is checked before a store is opened, so a made-up link costs nothing.
    shop(env)?.signer.open(key).ok_or_else(|| Failure::with(Fail::Input, "this link was not made here"))?;
    let hash = Sha256::digest(key);
    let stub = env.durable_object("SOUNDS").and_then(|n| n.get_by_name(&format!("shelf-{}", hash[0] % 8))).map_err(broken)?;
    let url = format!("https://sounds/?{}", query(&[("key", key), ("hash", &hex(&hash)), ("address", &payer.who)]));
    ask(stub, url, vec![], Some(payer)).await
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Fields {
    id: String,
    scene: String,
    ui: String,
    line: String,
    word: String,
    address: String,
    key: String,
    rupees: String,
    /// See [`Desk::with_loudness`].
    loud: String,
}

#[durable_object]
pub struct Play {
    state: State,
    env: Env,
    busy: Cell<bool>,
    notes: futures_util::lock::Mutex<()>,
    ride: Rc<Ride>,
}

/// What the whole ride used at Sarvam so far. The sounds come later than the answers, so it has a place of its own.
#[derive(Default)]
struct Ride {
    /// Read from the storage at the first use.
    sum: RefCell<Option<Sum>>,
    /// Sounds that are being made now.
    open: Cell<u32>,
}

#[derive(Clone, Default, Deserialize, Serialize)]
struct Sum {
    bill: Bill,
    /// The time of all answers together.
    ms: u64,
}

const SUM: &str = "sum";

impl Ride {
    async fn sum(&self, storage: &Storage) -> Result<Sum> {
        if self.sum.borrow().is_none() {
            let stored: Option<Sum> = storage.get(SUM).await?;
            self.sum.borrow_mut().get_or_insert(stored.unwrap_or_default());
        }
        Ok(self.sum.borrow().clone().unwrap_or_default())
    }

    /// A ride goes on when its receipt cannot be written.
    async fn add(&self, storage: &Storage, bill: &Bill, ms: u64) {
        let done = async {
            self.sum(storage).await?;
            let sum = self.sum.borrow_mut().as_mut().map(|sum| {
                sum.bill += bill;
                sum.ms += ms;
                sum.clone()
            });
            storage.put(SUM, &sum).await
        };
        if let Err(e) = done.await {
            console_error!("the receipt of the ride was not kept: {e}");
        }
    }
}

/// What this sound cost, when it was made for this answer. A sound from the store has no price. `rupees` is the price on
/// the answer: with second tries it is more than one call.
fn voiced(link_key: &str, env: &Env, rupees: &str) -> Option<Bill> {
    let sound = shop(env).ok()?.signer.open(link_key)?;
    let once = Cost::speak(&sound.text, &sound.model);
    let tries = (rupees.parse::<f64>().ok()? / once.rupees()).round().clamp(1.0, TRIES as f64) as u32;
    let mut bill = Bill::default();
    (0..tries).for_each(|_| bill.add(Product::Bulbul, once));
    Some(bill)
}

/// Tells a ride that the app fetched a sound that had to be made.
pub async fn note_sound(env: &Env, ride: &str, key: &str, rupees: &str) {
    if let Err(f) = ask_session(env, ride, "heard", &[("key", key), ("rupees", rupees)], vec![], None).await {
        console_error!("a sound is not on the receipt: {f:?}");
    }
}

impl DurableObject for Play {
    fn new(state: State, env: Env) -> Self {
        Play { state, env, busy: Cell::new(false), notes: Default::default(), ride: Rc::default() }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        if req.path() == "/telegram" {
            // Serialize a button, its note and /stop across all network waits.
            let _lock = self.notes.lock().await;
            return super::telegram::receive(&self.env, self.state.storage(), req).await;
        }
        if matches!(req.path().as_str(), "/heard" | "/receipt") {
            return self.count(&req).await.or_else(|f| refuse(&f, engine::EN));
        }
        if self.busy.replace(true) {
            return refuse(&Fail::Busy.into(), engine::EN);
        }
        let mut ui = engine::EN.to_string();
        let own = req.headers().has(OWN_KEY)?;
        let answer = self.serve(req, &mut ui).await;
        self.busy.set(false);
        answer.or_else(|f| refuse(&f.for_payer(own), &ui))
    }

    /// The play is over: nothing of it stays.
    async fn alarm(&self) -> Result<Response> {
        let _lock = self.notes.lock().await;
        super::telegram::alarm(&self.env, &self.state.storage()).await?;
        Response::ok("")
    }
}

const SESSION: &str = "session";
/// Micros, for the guard. A line of 125 characters in the player's own voice.
const WORST_COPY: u64 = 250_000;

impl Play {
    /// The receipt of the ride. These two paths change nothing in the play, so they never wait for a turn.
    async fn count(&self, req: &Request) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let storage = self.state.storage();
        let session: Option<Session> = storage.get(SESSION).await.map_err(broken)?;
        session.ok_or(Fail::Gone)?;
        if req.path() == "/heard" {
            if let Some(bill) = voiced(&f.key, &self.env, &f.rupees) {
                self.ride.add(&storage, &bill, 0).await;
            }
            return Response::empty().map_err(broken);
        }
        // The last line of the character is often still being made when the end screen opens.
        for _ in 0..40 {
            if self.ride.open.get() == 0 {
                break;
            }
            Delay::from(Duration::from_millis(50)).await;
        }
        let sum = self.ride.sum(&storage).await.map_err(broken)?;
        Response::from_json(&SarvamReceipt::new(&sum.bill, sum.ms)).map_err(broken)
    }

    async fn serve(&self, mut req: Request, ui: &mut String) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req);
        let shop = shop(&self.env)?;
        let sarvam = shop.sarvam(&self.env, &payer);
        let desk = Desk::new(&sarvam, &shop.library).with_loudness(f.loud.parse().ok());
        let street = Street { desk, signer: &shop.signer };
        let storage = self.state.storage();
        let now = now_ms();
        let path = req.path();

        if path == "/start" {
            let scene = shop.library.scene(&f.scene).ok_or(Fail::Input)?;
            let (session, out) = street.start(scene, f.id, &f.ui, now);
            storage.put(SESSION, &session).await.map_err(broken)?;
            // A little after its end, so that the last word can still be drilled.
            storage.set_alarm(Duration::from_millis(LIFE_MS + 60_000)).await.map_err(broken)?;
            if let Some(link) = &out.npc.audio {
                self.warm(link, &payer);
            }
            return Response::from_json(&out).map_err(broken);
        }

        let session: Session = storage.get(SESSION).await.map_err(broken)?.ok_or(Fail::Gone)?;
        ui.clone_from(&session.ui);
        let body = req.bytes().await.map_err(broken)?;
        let (line, word) = (Some(f.line.as_str()).filter(|l| !l.is_empty()), Some(f.word.as_str()).filter(|w| !w.is_empty()));

        if path == "/voice" {
            // Read only to refuse a wrong file early. The sample is not stored and not logged.
            let seconds = sarvam::wav::Wav::read(&body).map_err(|e| Failure::with(Fail::Audio, e.to_string()))?.seconds();
            if !(8.0..=15.0).contains(&seconds) {
                return Err(Failure::with(Fail::Audio, "the voice sample must be 8 to 15 seconds"));
            }
            let purse = Purse::open(&self.env, &payer, WORST_COPY, 0).await?;
            let sound = street.own_voice(&session, line, word, body, now).await;
            let spent = street.desk.spent().micros;
            self.state.wait_until(purse.close(spent, 0));
            self.ride.add(&storage, &street.desk.bill(), now_ms().saturating_sub(now)).await;
            return priced(mp3(sound?, "no-store")?, spent);
        }

        // These two hear nothing, so they cost nothing.
        let asked = word.filter(|w| path == "/drill" && session.game.asking() == Some(w));
        let clip = clip(&body, LONGEST_CLIP);
        if path == "/carry-on" || (asked.is_some() && clip.as_ref().is_err_and(|f| f.kind == Fail::Audio)) {
            let mut next = session;
            let (answer, link) = match asked {
                Some(word) => {
                    let out = street.unheard(&mut next, word, now).await?;
                    (Response::from_json(&out), out.turn.and_then(|t| t.npc.audio))
                }
                None => {
                    let out = street.carry_on(&mut next, now)?;
                    (Response::from_json(&out), out.npc.audio)
                }
            };
            storage.put(SESSION, &next).await.map_err(broken)?;
            if let Some(link) = link {
                self.warm(&link, &payer);
            }
            return answer.map_err(broken);
        }
        let clip = clip?;
        let since = street.desk.now();
        let (street, purse) = for_turn(&self.env, &payer, street, &session, (line, word), asked.is_some(), clip.seconds()).await?;
        street.desk.mark("guard", since);
        let answer = patient(|| async {
            let mut next = session.clone();
            let answer = if path == "/drill" {
                let word = word.ok_or_else(|| Failure::with(Fail::Input, "the field \"word\" is missing"))?;
                let mut out = street.drill(&mut next, word, &clip, now).await?;
                out.sarvam = Some(street.desk.receipt(since));
                if let Some(link) = out.turn.as_ref().and_then(|t| t.npc.audio.as_ref()) {
                    self.warm(link, &payer);
                }
                Response::from_json(&out)
            } else {
                let mut out = street.turn_with(&mut next, &clip, line, now, |link| self.warm(link, &payer)).await?;
                out.sarvam = Some(street.desk.receipt(since));
                Response::from_json(&out)
            };
            Ok((next, answer.map_err(broken)?))
        })
        .await;
        self.state.wait_until(purse.close(street.desk.spent().micros, street.desk.listens()));
        for note in street.desk.notes() {
            console_warn!("{note}");
        }
        self.ride.add(&storage, &street.desk.bill(), street.desk.now().saturating_sub(since)).await;
        let (session, answer) = answer?;
        storage.put(SESSION, &session).await.map_err(broken)?;
        let mut answer = priced(answer, street.desk.spent().micros)?;
        answer.headers_mut().set("server-timing", &street.desk.timing()).map_err(broken)?;
        Ok(answer)
    }

    /// Starts to make the character's sound now, so that it is ready when the app asks for it.
    fn warm(&self, link: &str, payer: &Payer) {
        let Some(key) = link.strip_prefix(PATH).map(String::from) else { return };
        let (env, payer, ride, storage) = (self.env.clone(), payer.clone(), self.ride.clone(), self.state.storage());
        ride.open.set(ride.open.get() + 1);
        self.state.wait_until(async move {
            // A failure shows when the app asks for the sound itself.
            let price = sound(&env, &key, &payer).await.ok().and_then(|r| r.headers().get(RUPEES).ok()?);
            if let Some(bill) = price.and_then(|p| voiced(&key, &env, &p)) {
                ride.add(&storage, &bill, 0).await;
            }
            ride.open.set(ride.open.get() - 1);
        });
    }
}

/// The web game and Telegram reserve the same worst case and share the lane of listens.
pub(super) async fn for_turn<'a>(
    env: &Env, payer: &Payer, mut street: Street<'a, Net>, session: &Session,
    (line, word): (Option<&str>, Option<&str>), asked: bool, seconds: f32,
) -> std::result::Result<(Street<'a, Net>, Purse), Failure> {
    let words = session.say.iter().map(|l| l.text.split_whitespace().count()).max().unwrap_or(0).max(4);
    // The whole line, and about one listen for each word of it.
    let read = line.and_then(|id| session.say.iter().find(|l| l.id == id));
    // In free speech a word or two can be heard again, where a slip counts at once.
    let free = street.desk.library.scene(&session.game.scene).filter(|s| street.desk.library.strict(s.lang)).map_or(0, |_| FREE_WORDS as u32);
    let listens = if word.is_some() { 3 } else { 1 + read.map_or(free, |l| l.text.split_whitespace().count() as u32) };
    let worst = worst_case(seconds, words);
    // The character waits for an asked word as for a line. With no room for close listens nobody can blame it: cleared.
    let purse = if word.is_some() && !asked {
        Purse::open(env, payer, worst, listens).await?
    } else {
        // The answer to an asked word decides if somebody is blamed, so all its listens matter.
        let lang = street.desk.library.scene(&session.game.scene).map(|s| s.lang);
        let first = match (word, read, lang) {
            (Some(_), ..) => listens,
            (None, Some(line), Some(lang)) => first_listens(&line.text, lang),
            _ => 1,
        };
        Purse::open_for_a_talk(env, payer, worst, listens, first).await?
    };
    if purse.listens < listens {
        street.desk = street.desk.with_room(purse.listens);
    }
    Ok((street, purse))
}

/// What this answer cost at Sarvam, for the people who measure it.
fn priced(mut r: Response, micros: u64) -> Answer {
    r.headers_mut().set(RUPEES, &format!("{:.4}", micros as f64 / 1e6)).map_err(broken)?;
    Ok(r)
}

fn mp3(bytes: Vec<u8>, cache: &str) -> Answer {
    let mut r = Response::from_bytes(bytes).map_err(broken)?;
    let h = r.headers_mut();
    h.set("content-type", "audio/mpeg").and_then(|_| h.set("cache-control", cache)).map_err(broken)?;
    Ok(r)
}

/// One of eight shelves of spoken lines. A line is made once and kept.
#[durable_object]
pub struct Sounds {
    state: State,
    env: Env,
    /// Lines that are being made now.
    making: RefCell<HashSet<String>>,
}

#[derive(Deserialize)]
struct SoundAsk {
    key: String,
    hash: String,
    address: String,
}

impl DurableObject for Sounds {
    fn new(state: State, env: Env) -> Self {
        Sounds { state, env, making: RefCell::default() }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        let own = req.headers().has(OWN_KEY)?;
        self.serve(req).await.or_else(|f| refuse(&f.for_payer(own), engine::EN))
    }
}

/// How many times a sound may be asked for, and the milliseconds for all of them.
const TRIES: u32 = 3;
const MAKING_MS: u32 = 8_000;

/// The same link always gives the same sound, so a browser may keep it.
const KEEP: &str = "public, max-age=604800, immutable";

impl Sounds {
    async fn stored(&self, hash: &str) -> std::result::Result<Option<Vec<u8>>, Failure> {
        let found: Option<serde_bytes::ByteBuf> = self.state.storage().get(hash).await.map_err(broken)?;
        Ok(found.map(|b| b.into_vec()))
    }

    async fn serve(&self, req: Request) -> Answer {
        let f: SoundAsk = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req);
        // A little longer than a sound can take to make.
        for _ in 0..MAKING_MS / 8 + 250 {
            if let Some(bytes) = self.stored(&f.hash).await? {
                return mp3(bytes, KEEP);
            }
            if self.making.borrow_mut().insert(f.hash.clone()) {
                break;
            }
            // Somebody is making it: wait for their copy, do not pay twice.
            Delay::from(Duration::from_millis(8)).await;
        }
        let made = self.make(&f, &payer).await;
        self.making.borrow_mut().remove(&f.hash);
        let (bytes, cost) = made?;
        priced(mp3(bytes, KEEP)?, cost)
    }

    async fn make(&self, f: &SoundAsk, payer: &Payer) -> std::result::Result<(Vec<u8>, u64), Failure> {
        let shop = shop(&self.env)?;
        let sound: Sound = shop.signer.open(&f.key).ok_or(Fail::Input)?;
        // Nobody knows if Sarvam bills a try that failed, so each one counts.
        let once = Cost::speak(&sound.text, &sound.model).micros;
        let purse = Purse::open(&self.env, payer, once * TRIES as u64, 0).await?;
        let speak = Speak {
            text: &sound.text, lang: &sound.lang, model: &sound.model, speaker: &sound.speaker,
            pace: sound.pace as f32 / 100.0, codec: Codec::Mp3,
        };
        let sarvam = shop.sarvam(&self.env, payer);
        let made = sarvam.act(speak, sound.acting(), Limit::new(MAKING_MS, TRIES)).await;
        let spent = once * sarvam.charged(&made);
        self.state.wait_until(purse.close(spent, 0));
        let bytes = made?.value;
        let kept = self.state.storage().put_raw(&f.hash, Uint8Array::from(bytes.as_slice())).await;
        if let Err(e) = kept {
            console_error!("a sound was not kept: {e}");
        }
        Ok((bytes, spent))
    }
}

/// The spend guard. There is one for the whole street, because all share the listens of a minute. It has two pots of money.
#[durable_object]
pub struct Guard {
    state: State,
    shares: Shares,
    telegram_limit: Option<u64>,
    pots: RefCell<Option<Pots>>,
    /// Not stored. Only the object with the name "door" uses it, so a crowd there never slows down the game.
    door: RefCell<Door>,
    /// Not stored: after a restart the lane is empty, and Sarvam's own limit is behind it.
    lanes: RefCell<Lanes>,
}

#[derive(Deserialize)]
struct Take {
    address: String,
    micros: u64,
    listens: u32,
    #[serde(default)]
    photo: bool,
    /// A turn of the game: rather fewer listens than a wait. So many of them matter most.
    first: Option<u32>,
    /// Milliseconds that the caller has waited for its place already.
    #[serde(default)]
    waited: u32,
}

#[derive(Deserialize)]
struct Settle {
    address: String,
    taken: u64,
    spent: u64,
    day: u64,
    planned: u32,
    listens: u32,
    photo: bool,
}

impl DurableObject for Guard {
    fn new(state: State, env: Env) -> Self {
        let rupees = |name: &str| env.var(name).ok().and_then(|v| v.to_string().parse::<f64>().ok()).filter(|r| *r >= 0.0);
        let per_minute = rupees("REQUESTS_PER_MINUTE").map(|n| n as u32);
        let micros = |r: f64| (r * 1_000_000.0) as u64;
        let mut limits = Limits::default();
        limits.day = rupees("DAILY_RUPEES").map_or(limits.day, micros);
        limits.address = rupees("DAILY_RUPEES_PER_ADDRESS").map_or(limits.address, micros);
        limits.per_minute = per_minute.unwrap_or(limits.per_minute);
        limits.listens = rupees("LISTENS_PER_MINUTE").map_or(limits.listens, |n| n as u32);
        let of = |name: &str, otherwise: f64| micros(rupees(name).unwrap_or(otherwise));
        let judges = of("JUDGE_TOTAL_RUPEES", 90.0);
        let shares = Shares {
            public: Share { ever: of("TOTAL_RUPEES", 90.0), day: limits },
            judges: Share { ever: judges, day: Limits { day: judges, address: of("JUDGE_DAILY_RUPEES_PER_ADDRESS", 20.0), ..limits } },
        };
        let telegram_limit = rupees("TELEGRAM_DAILY_RUPEES").map(micros);
        Guard { state, shares, telegram_limit, pots: RefCell::default(), door: RefCell::default(), lanes: RefCell::default() }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        if req.path() == "/knock" {
            let (who, most): (String, u32) = req.json().await?;
            return Response::from_json(&self.door.borrow_mut().knock(&who, most, now_ms()));
        }
        if self.pots.borrow().is_none() {
            // An error here goes up to the caller, and the caller reads it as "no".
            let storage = self.state.storage();
            let mut stored = match storage.get::<Pots>("pots").await? {
                Some(pots) => pots,
                // The version before this one had one book.
                None => storage.get::<Book>("book").await?.map(Pots::from_a_book).unwrap_or_default(),
            };
            stored.public.today.telegram_limit = self.telegram_limit;
            self.pots.borrow_mut().get_or_insert(stored);
        }
        let (path, body) = (req.path(), req.text().await?);
        let per_minute = self.shares.public.day.listens;
        let (answer, pots) = {
            let mut pots = self.pots.borrow_mut();
            let pots = pots.as_mut().ok_or("the pots are not open")?;
            let answer = if path == "/count" {
                pots.public.full("", 0, self.shares.public, now_ms());
                pots.judges.full("", 0, self.shares.judges, now_ms());
                serde_json::json!({"public": count(&pots.public, self.shares.public), "judges": count(&pots.judges, self.shares.judges)})
            } else if path == "/look" {
                let t: Take = serde_json::from_str(&body)?;
                let (pot, share, who) = pots.of(&t.address, &self.shares);
                serde_json::json!(pot.full(who, t.micros, share, now_ms()))
            } else if path == "/take" {
                let t: Take = serde_json::from_str(&body)?;
                let (pot, share, who) = pots.of(&t.address, &self.shares);
                let full = pot.full(who, t.micros, share, now_ms());
                let mut lanes = self.lanes.borrow_mut();
                let (place, listens) = match t.first {
                    Some(first) => {
                        let turn = lanes.enter_a_turn(who, t.listens, first, per_minute, now_ms());
                        turn.map_or((Place::Full, 0), |(wait, some)| (Place::Go { wait, close: some == t.listens }, some))
                    }
                    None => (lanes.enter(who, t.listens, false, t.waited, per_minute, now_ms()), t.listens),
                };
                match place {
                    Place::Full => serde_json::json!([Money::Slow, pot.today.day, 0, 0, None::<Full>]),
                    Place::Later(ms) => serde_json::json!([Money::Later, pot.today.day, ms, 0, None::<Full>]),
                    Place::Go { wait, .. } => {
                        let answer = pot.take(who, t.micros, t.photo, share, now_ms());
                        let yes = answer == Money::Yes;
                        if !yes {
                            // The place in the lane was not used.
                            lanes.settle(who, listens, 0, per_minute);
                        }
                        serde_json::json!([answer, pot.today.day, if yes { wait } else { 0 }, listens, full])
                    }
                }
            } else {
                let s: Settle = serde_json::from_str(&body)?;
                let (pot, _, who) = pots.of(&s.address, &self.shares);
                pot.settle(who, s.taken, s.spent, s.day);
                if s.photo {
                    pot.today.photo_done(who, s.spent, now_ms());
                }
                self.lanes.borrow_mut().settle(who, s.planned, s.listens, per_minute);
                serde_json::Value::Null
            };
            (answer, pots.clone())
        };
        if path != "/look" && path != "/count" {
            self.state.storage().put("pots", &pots).await?;
        }
        Response::from_json(&answer)
    }
}

/// What a pot has given and what it may give, in rupees.
fn count(pot: &Pot, share: Share) -> serde_json::Value {
    let rupees = |micros: u64| (micros as f64 / 1e4).round() / 100.0;
    serde_json::json!({
        "total": rupees(pot.ever), "totalLimit": rupees(share.ever),
        "today": rupees(pot.today.total), "todayLimit": rupees(share.day.day), "addressLimit": rupees(share.day.address),
        "addressesToday": pot.today.callers(),
    })
}

/// The work of POST /v1/ear. There are 16, so that callers do not wait for each other. They keep nothing. Four more keep
/// the answers for sample clips: see [`crate::kept`].
#[durable_object]
pub struct Ears {
    state: State,
    env: Env,
}

fn any_ear(env: &Env) -> std::result::Result<Stub, Failure> {
    let mut pick = [0u8; 1];
    getrandom::fill(&mut pick).map_err(|e| Failure::with(Fail::Server, e.to_string()))?;
    env.durable_object("EARS").and_then(|n| n.get_by_name(&format!("{NEAR}ear-{}", pick[0] % 16))).map_err(broken)
}

/// `sample`: the clip is a file of a page, so the answer may be a kept one.
pub async fn ask_ear(env: &Env, fields: &[(&str, &str)], audio: Vec<u8>, sample: bool, payer: &Payer) -> Answer {
    let link = format!("https://ears/?{}&{}", query(fields), query(&[("address", &payer.who)]));
    if !sample {
        return ask(any_ear(env)?, link, audio, Some(payer)).await;
    }
    let field = |name: &str| fields.iter().find(|f| f.0 == name).map_or("", |f| f.1);
    let key = kept::key(field("text"), field("lang"), field("ui"), &audio);
    let ears = env.durable_object("EARS").and_then(|n| n.get_by_name(&format!("{NEAR}kept-{}", key[0] % 4))).map_err(broken)?;
    ask(ears, format!("{link}&keep={}", hex(&key)), audio, Some(payer)).await
}

#[derive(Deserialize)]
struct EarAsk {
    #[serde(default)]
    text: String,
    /// For /v1/phrases: the phrase, and there is no `text`.
    phrase: Option<String>,
    lang: String,
    ui: String,
    address: String,
    /// The name of a kept answer.
    keep: Option<String>,
}

impl DurableObject for Ears {
    fn new(state: State, env: Env) -> Self {
        Ears { state, env }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        let ask: EarAsk = req.query()?;
        let payer = Payer::passed_on(&ask.address, &req);
        self.serve(req, &ask, &payer).await.or_else(|f| refuse(&f.for_payer(payer.is_own()), &ask.ui))
    }
}

impl Ears {
    /// The work of POST /v1/phrases.
    async fn phrase(&self, mut req: Request, ask: &EarAsk, id: &str, payer: &Payer) -> Answer {
        let clip = clip(&req.bytes().await.map_err(broken)?, LONGEST_CLIP)?;
        let shop = shop(&self.env)?;
        let (lang, phrase) = phrase_of(&shop.library, &ask.lang, id)?;
        let purse = Purse::open(&self.env, payer, worst_listen(clip.seconds()), 1).await?;
        let sarvam = shop.sarvam(&self.env, payer);
        let desk = Desk::new(&sarvam, &shop.library);
        let out = patient(|| desk.phrase(&clip, lang, phrase)).await;
        self.state.wait_until(purse.close(desk.spent().micros, desk.listens()));
        let out = match out {
            Ok(out) => Response::from_json(&out),
            Err(f) => refuse(&f.for_payer(payer.is_own()), &ask.ui),
        };
        priced(out.map_err(broken)?, desk.spent().micros)
    }

    async fn serve(&self, mut req: Request, ask: &EarAsk, payer: &Payer) -> Answer {
        if let Some(id) = &ask.phrase {
            return self.phrase(req, ask, id, payer).await;
        }
        let version = self.env.get_binding::<WorkerVersionMetadata>("CF_VERSION_METADATA").map(|v| v.id()).unwrap_or_default();
        if let Some(key) = &ask.keep {
            let from = now_ms();
            // A kept answer that cannot be read is no answer. The clip is heard again.
            let kept: Option<Kept> = self.state.storage().get(key).await.ok().flatten();
            if let Some(kept) = kept.filter(|k| k.holds(&version, from)) {
                return Response::from_json(&kept.again(now_ms().saturating_sub(from))).map_err(broken);
            }
        }
        let clip = clip(&req.bytes().await.map_err(broken)?, LONGEST_LISTEN)?;
        let lang = judged(&ask.lang)?;
        let shop = shop(&self.env)?;
        let words = ask.text.split_whitespace().count();
        fits(words, clip.seconds())?;
        let listens = listens_for(words, clip.seconds());
        let purse = Purse::open(&self.env, payer, worst_case(clip.seconds(), words), listens).await?;
        let sarvam = shop.sarvam(&self.env, payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let since = street.desk.now();
        let out = match patient(|| street.desk.hear(&clip, &ask.text, lang)).await {
            Ok(ear) => {
                let report = street.desk.first_hearing(ear.report);
                let out = street.ear_out(&report, &ask.ui, ear.ms, None).await;
                Ok(EarReport { sarvam: Some(street.desk.receipt(since)), ..out })
            }
            Err(e) => Err(e),
        };
        self.state.wait_until(purse.close(street.desk.spent().micros, street.desk.listens()));
        if let (Some(key), Ok(out)) = (&ask.keep, &out) {
            self.keep(key, out, &version).await;
        }
        // A failure can cost money too, and a developer's key must pay for it.
        let out = match out {
            Ok(out) => Response::from_json(&out),
            Err(f) => refuse(&f.for_payer(payer.is_own()), &ask.ui),
        };
        priced(out.map_err(broken)?, street.desk.spent().micros)
    }

    /// Without this the answer is still good. It is only paid for again next time.
    async fn keep(&self, key: &str, out: &EarReport, version: &str) {
        let now = Date::now();
        let first = js_sys::Date::from(Date::now()).to_iso_string().into();
        let Some(kept) = serde_json::to_value(out).ok().and_then(|r| Kept::new(r, version, now.as_millis(), first)) else { return };
        let storage = self.state.storage();
        let done = async {
            // The answers of the version before this one are of no use any more.
            if storage.get::<String>("version").await?.as_deref() != Some(version) {
                storage.delete_all().await?;
                storage.put("version", version).await?;
            }
            storage.put(key, &kept).await
        };
        if let Err(e) = done.await {
            console_error!("an answer was not kept: {e}");
        }
    }
}

/// Makes one call for a request that has used up its own. See [`Net`].
#[durable_object]
pub struct Relay {}

impl DurableObject for Relay {
    fn new(_: State, _: Env) -> Self {
        Relay {}
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let header = |name: &str| req.headers().get(name).map(Option::unwrap_or_default);
        let url = header(RELAY_TO)?;
        let headers = vec![("api-subscription-key", header("api-subscription-key")?), ("content-type", header("content-type")?)];
        let body = req.bytes().await?;
        let answer = Net::straight().send(sarvam::Request { url, headers, body }).await.map_err(|e| Error::RustError(e.0))?;
        let (status, retry_after) = (answer.status, answer.retry_after);
        let body = answer.read().await.map_err(|e| Error::RustError(e.0))?;
        let r = Response::from_bytes(body)?.with_status(status);
        if let Some(s) = retry_after {
            r.headers().set("retry-after", &s.to_string())?;
        }
        Ok(r)
    }
}
