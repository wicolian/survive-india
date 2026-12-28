//! The Durable Objects: a play, the spend guard, the store of spoken lines, the kept answers of the ear, and the
//! relays. None of them can run in India (the nearest city is Singapore), so work with many calls to Sarvam is not done here:
//! see `ear.rs` and `ride.rs`.

use super::net::{self, Net, Payer, Purse, Taken, NEAR, OWN_KEY, PLACE, RELAY_TO};
use super::{broken, hex, refuse, shop, RUPEES};
use crate::budget::{Answer as Money, Book, Door, Full, Lanes, Limits, Place, Seen};
use crate::busy::Busy;
use crate::contract::{Fail, Failure, SarvamReceipt};
use crate::desk::{clip, turn_listens, worst_case, Desk, LONGEST_CLIP};
use crate::kept::Kept;
use crate::play::{answers, Session, Street, LIFE_MS};
use crate::pots::{Pot, Pots, Share, Shares};
use crate::sound::{self, Sound, MAKING_MS, PATH};
use engine::Library;
use sarvam::{Bill, Cost, Error as SarvamError, Product, Transport};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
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

/// The city of an object, asked for once. Nobody waits for it: the first answers do not have it.
#[derive(Clone, Default)]
struct City(Rc<RefCell<Option<String>>>);

impl City {
    /// Writes it on the answer, for `server-timing`.
    fn on(&self, state: &State, mut r: Response) -> Result<Response> {
        if let Some(city) = self.0.borrow().as_deref() {
            if !city.is_empty() {
                r.headers_mut().set(PLACE, city)?;
            }
            return Ok(r);
        }
        self.0.replace(Some(String::new()));
        let found = self.0.clone();
        state.wait_until(async move {
            found.replace(Some(net::city().await.unwrap_or_default()));
        });
        Ok(r)
    }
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
    /// For `/begin`, from the Worker: how long the clip is, and the number of the request.
    seconds: f32,
    request: String,
    /// For `/begin`: the number of the turn that a line answers, when the app says it. See [`answers`].
    at: Option<u32>,
    /// For `/done`: see [`Done`].
    ticket: u64,
    /// For `/heard`: this sound was on its way when its turn was done. See [`Ride::open`].
    late: bool,
}

/// What the Worker needs for a turn: the ride, and the money that was taken for it.
#[derive(Serialize, Deserialize)]
pub struct Begun {
    pub ticket: u64,
    pub session: Session,
    pub purse: Option<Taken>,
    /// How many listens may go.
    pub listens: u32,
}

/// What the Worker says after a turn.
#[derive(Serialize, Deserialize)]
pub struct Done {
    /// The ride after the turn. `None`: the turn failed, and the ride is as it was.
    pub session: Option<Session>,
    pub bill: Bill,
    pub ms: u64,
    /// Sounds of this turn that are still being made.
    pub sounds: i32,
}

#[durable_object]
pub struct Play {
    state: State,
    env: Env,
    busy: RefCell<Busy>,
    city: City,
    notes: futures_util::lock::Mutex<()>,
    ride: Rc<Ride>,
}

/// What the whole ride used at Sarvam so far. The sounds come later than the answers, so it has a place of its own.
#[derive(Default)]
struct Ride {
    /// Read from the storage at the first use.
    sum: RefCell<Option<Sum>>,
    /// Sounds that are being made now. It can be below zero for a moment: a sound of the Worker can be ready before the Worker
    /// says that it was on its way.
    open: Cell<i32>,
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
    let once = sound.cost();
    let tries = (rupees.parse::<f64>().ok()? / once.rupees()).round().clamp(1.0, sound.most_calls() as f64) as u32;
    let mut bill = Bill::default();
    (0..tries).for_each(|_| bill.add(Product::Bulbul, once));
    Some(bill)
}

/// Tells a ride that the app fetched a sound that had to be made.
pub async fn note_sound(env: &Env, ride: &str, key: &str, rupees: &str, late: bool) {
    let late = if late { "true" } else { "false" };
    if let Err(f) = ask_session(env, ride, "heard", &[("key", key), ("rupees", rupees), ("late", late)], vec![], None).await {
        console_error!("a sound is not on the receipt: {f:?}");
    }
}

impl DurableObject for Play {
    fn new(state: State, env: Env) -> Self {
        Play { state, env, busy: RefCell::default(), city: City::default(), notes: Default::default(), ride: Rc::default() }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        if req.path() == "/telegram" {
            // Serialize a button, its note and /stop across all network waits.
            let _lock = self.notes.lock().await;
            return super::telegram::receive(&self.env, self.state.storage(), req).await;
        }
        if req.path() == "/means" {
            return self.means(req).await.or_else(|f| refuse(&f, engine::EN));
        }
        if matches!(req.path().as_str(), "/heard" | "/receipt") {
            return self.count(&req).await.or_else(|f| refuse(&f, engine::EN));
        }
        if req.path() == "/done" {
            return self.done(req).await.or_else(|f| refuse(&f, engine::EN));
        }
        let mut entered = self.busy.borrow_mut().enter(now_ms());
        if req.query::<Fields>().is_ok_and(|f| f.at.is_some()) {
            // The line that this one takes back can still be at work.
            for _ in 0..TAKEN_BACK_MS / 25 {
                if entered.is_some() {
                    break;
                }
                Delay::from(Duration::from_millis(25)).await;
                entered = self.busy.borrow_mut().enter(now_ms());
            }
        }
        let Some(ticket) = entered else { return refuse(&Fail::Busy.into(), engine::EN) };
        let mut ui = engine::EN.to_string();
        let own = req.headers().has(OWN_KEY)?;
        let begins = req.path() == "/begin";
        let answer = if begins { self.begin(req, &mut ui, ticket).await } else { self.serve(req, &mut ui).await };
        // After `/begin` the Worker is at work, until it says `/done`.
        if !begins || answer.is_err() {
            self.busy.borrow_mut().leave(ticket);
        }
        self.city.on(&self.state, answer.or_else(|f| refuse(&f.for_payer(own), &ui))?)
    }

    /// The play is over: nothing of it stays.
    async fn alarm(&self) -> Result<Response> {
        let _lock = self.notes.lock().await;
        super::telegram::alarm(&self.env, &self.state.storage()).await?;
        Response::ok("")
    }
}

const SESSION: &str = "session";
/// The ride as it was before the last line. It goes with the ride.
const BEFORE: &str = "before";
/// A line is taken back while its turn is still on its way. The next one waits so long for its place.
const TAKEN_BACK_MS: u64 = 4_000;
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
            if f.late {
                self.ride.open.set(self.ride.open.get() - 1);
            }
            return Response::empty().map_err(broken);
        }
        // The last line of the character is often still being made when the end screen opens.
        for _ in 0..40 {
            if self.ride.open.get() <= 0 {
                break;
            }
            Delay::from(Duration::from_millis(50)).await;
        }
        let sum = self.ride.sum(&storage).await.map_err(broken)?;
        Response::from_json(&SarvamReceipt::new(&sum.bill, sum.ms)).map_err(broken)
    }

    /// What the line that he heard says, in the language of the app. The app asks while he speaks. It changes nothing in the play, so it
    /// never waits for a turn and no turn waits for it.
    async fn means(&self, mut req: Request) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req);
        let storage = self.state.storage();
        let session: Session = storage.get(SESSION).await.map_err(broken)?.ok_or(Fail::Gone)?;
        let heard = req.text().await.map_err(broken)?;
        let shop = shop(&self.env)?;
        let sarvam = shop.sarvam(&self.env, &payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let purse = Purse::open(&self.env, &payer, Cost::translate(&heard).micros, 0).await?;
        let means = street.means(&session, &heard, now_ms()).await;
        purse.close(street.desk.spent().micros, 0).await;
        self.ride.add(&storage, &street.desk.bill(), 0).await;
        for note in street.desk.notes() {
            console_warn!("{note}");
        }
        Response::from_json(&serde_json::json!({ "meaning": means? })).map_err(broken)
    }

    /// The first half of a turn: the ride and the money for it. The guard is in the same part of the world as this object, so the
    /// Worker crosses the sea once for both.
    async fn begin(&self, req: Request, ui: &mut String, ticket: u64) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req).for_request(Some(f.request));
        let storage = self.state.storage();
        let mut session: Session = storage.get(SESSION).await.map_err(broken)?.ok_or(Fail::Gone)?;
        if f.at.is_some_and(|at| at != session.game.turn) {
            session = answers(session, storage.get(BEFORE).await.map_err(broken)?, f.at);
        }
        ui.clone_from(&session.ui);
        let library = &shop(&self.env)?.library;
        let need = Need::of(library, &session, some(&f.line), some(&f.word), f.seconds);
        let purse = need.take(&self.env, &payer).await?;
        let listens = purse.listens;
        Response::from_json(&Begun { ticket, session, purse: purse.hand_over(), listens }).map_err(broken)
    }

    /// The second half: the ride after the turn, and what the turn cost.
    async fn done(&self, mut req: Request) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let done: Done = req.json().await.map_err(broken)?;
        let storage = self.state.storage();
        self.ride.open.set(self.ride.open.get() + done.sounds);
        self.ride.add(&storage, &done.bill, done.ms).await;
        if !self.busy.borrow_mut().leave(f.ticket) {
            return Err(Fail::Busy.into());
        }
        if let Some(session) = done.session {
            let old: Option<Session> = storage.get(SESSION).await.map_err(broken)?;
            // After a line was taken back, the one before it is still the right one.
            if let Some(old) = old.filter(|old| old.game.turn < session.game.turn) {
                storage.put(BEFORE, &old).await.map_err(broken)?;
            }
            storage.put(SESSION, &session).await.map_err(broken)?;
        }
        Response::empty().map_err(broken)
    }

    async fn serve(&self, mut req: Request, ui: &mut String) -> Answer {
        let f: Fields = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req);
        let shop = shop(&self.env)?;
        let sarvam = shop.sarvam(&self.env, &payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let storage = self.state.storage();
        let now = now_ms();
        let path = req.path();

        if path == "/start" {
            let scene = shop.library.scene(&f.scene).ok_or(Fail::Input)?;
            let (recent, words): (Option<Vec<engine::Day>>, Vec<String>) = req.json().await.unwrap_or_default();
            let (session, out) = street.start_again(scene, f.id, &f.ui, now, recent.as_deref(), words);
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
        let (line, word) = (some(&f.line), some(&f.word));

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
        // A clip that can be heard never comes here: `ride.rs` hears it.
        Err(clip.err().unwrap_or_else(|| Fail::Input.into()))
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

fn some(field: &str) -> Option<&str> {
    Some(field).filter(|f| !f.is_empty())
}

/// What a turn has to reserve. It is the same for the web game and for Telegram.
pub struct Need {
    worst: u64,
    pub listens: u32,
    /// How many of the listens matter most. `None`: a drill that nobody asked for waits for all of them.
    first: Option<u32>,
}

impl Need {
    pub fn of(library: &Library, session: &Session, line: Option<&str>, word: Option<&str>, seconds: f32) -> Need {
        let words = session.say.iter().map(|l| l.text.split_whitespace().count()).max().unwrap_or(0).max(4);
        let scene = library.scene(&session.game.scene);
        let read = line.and_then(|id| session.say.iter().find(|l| l.id == id));
        let (all, most) = scene.map_or((1, 1), |s| turn_listens(library, s.lang, read.map(|l| l.text.as_str())));
        let listens = if word.is_some() { 3 } else { all };
        // The character waits for an asked word as for a line. With no room for close listens nobody can blame it: cleared.
        let first = match word {
            Some(w) if session.game.asking() != Some(w) => None,
            // The answer to an asked word decides if somebody is blamed, so all its listens matter.
            Some(_) => Some(listens),
            _ => Some(most),
        };
        Need { worst: worst_case(seconds, words), listens, first }
    }

    pub async fn take(&self, env: &Env, payer: &Payer) -> std::result::Result<Purse, Failure> {
        match self.first {
            Some(first) => Purse::open_for_a_talk(env, payer, self.worst, self.listens, first).await,
            None => Purse::open(env, payer, self.worst, self.listens).await,
        }
    }
}

/// What this answer cost at Sarvam, for the people who measure it.
pub(super) fn priced(mut r: Response, micros: u64) -> Answer {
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
    /// Lines that the usual voice said in place of the latest one, and until when they are good. Not stored: the ride goes on with
    /// this sound, and after it the latest voice gets the line again.
    spare: RefCell<HashMap<String, (u64, Vec<u8>)>>,
    /// The latest voice was slow or broken. Until then nobody waits for it.
    rest: Cell<u64>,
}

#[derive(Deserialize)]
struct SoundAsk {
    key: String,
    hash: String,
    address: String,
}

impl DurableObject for Sounds {
    fn new(state: State, env: Env) -> Self {
        Sounds { state, env, making: RefCell::default(), spare: RefCell::default(), rest: Cell::default() }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        let own = req.headers().has(OWN_KEY)?;
        self.serve(req).await.or_else(|f| refuse(&f.for_payer(own), engine::EN))
    }
}

/// The same link always gives the same sound, so a browser may keep it.
const KEEP: &str = "public, max-age=604800, immutable";
/// But not when the usual voice said a line of the latest one: 10 minutes, here and in the browser. The app fetches it at once.
const KEEP_SPARE: &str = "private, max-age=600";
const SPARE_MS: u64 = 600_000;
/// How long nobody waits for the latest voice, after it was slow or broken.
const REST_MS: u64 = 60_000;
/// On a sound that was made now, when the latest voice is on for it: `latest` or `fallback`.
const VOICE: &str = "x-voice";

impl Sounds {
    /// A sound that is there, and how long a browser may keep it.
    async fn stored(&self, hash: &str) -> std::result::Result<Option<(Vec<u8>, &'static str)>, Failure> {
        let found: Option<serde_bytes::ByteBuf> = self.state.storage().get(hash).await.map_err(broken)?;
        let spare = || self.spare.borrow().get(hash).filter(|s| now_ms() < s.0).map(|s| (s.1.clone(), KEEP_SPARE));
        Ok(found.map(|b| (b.into_vec(), KEEP)).or_else(spare))
    }

    async fn serve(&self, req: Request) -> Answer {
        let f: SoundAsk = req.query().map_err(broken)?;
        let payer = Payer::passed_on(&f.address, &req);
        // A little longer than a sound can take to make.
        for _ in 0..MAKING_MS / 8 + 250 {
            if let Some((bytes, keep)) = self.stored(&f.hash).await? {
                return mp3(bytes, keep);
            }
            if self.making.borrow_mut().insert(f.hash.clone()) {
                break;
            }
            // Somebody is making it: wait for their copy, do not pay twice.
            Delay::from(Duration::from_millis(8)).await;
        }
        let made = self.make(&f, &payer).await;
        self.making.borrow_mut().remove(&f.hash);
        made
    }

    async fn make(&self, f: &SoundAsk, payer: &Payer) -> Answer {
        let shop = shop(&self.env)?;
        let sound: Sound = shop.signer.open(&f.key).ok_or(Fail::Input)?;
        // Nobody knows if Sarvam bills a try that failed, so each one counts.
        let once = sound.cost().micros;
        let purse = Purse::open(&self.env, payer, once * sound.most_calls() as u64, 0).await?;
        let start = now_ms();
        // Nobody knows its price yet, so a player with a key of their own does not pay for it.
        let latest = shop.latest.as_deref().filter(|_| !payer.is_own() && start >= self.rest.get());
        let made = sound::make(&shop.sarvam(&self.env, payer), &sound, latest).await;
        let spent = once * made.calls;
        self.state.wait_until(purse.close(spent, 0));
        if matches!(made.missed, Some(SarvamError::Timeout | SarvamError::Network(_) | SarvamError::Server { .. })) {
            self.rest.set(now_ms() + REST_MS);
        }
        let bytes = made.bytes?;
        if sound.latest.is_none() || made.latest {
            let kept = self.state.storage().put_raw(&f.hash, Uint8Array::from(bytes.as_slice())).await;
            if let Err(e) = kept {
                console_error!("a sound was not kept: {e}");
            }
        } else {
            let mut spare = self.spare.borrow_mut();
            spare.retain(|_, s| now_ms() < s.0);
            spare.insert(f.hash.clone(), (now_ms() + SPARE_MS, bytes.clone()));
        }
        if sound.latest.is_none() {
            return priced(mp3(bytes, KEEP)?, spent);
        }
        let (voice, keep) = if made.latest { ("latest", KEEP) } else { ("fallback", KEEP_SPARE) };
        // Sarvam's own words can name the model, so only the kind of the fault is in the log.
        let why = match &made.missed {
            Some(SarvamError::Busy { .. }) => ", busy",
            Some(SarvamError::Timeout) => ", late",
            Some(SarvamError::Refused { .. }) => ", refused",
            Some(_) => ", broken",
            None if made.latest => "",
            None => ", resting",
        };
        console_log!("voice: {voice}{why}, {} ms", now_ms().saturating_sub(start));
        let mut answer = priced(mp3(bytes, keep)?, spent)?;
        answer.headers_mut().set(VOICE, voice).map_err(broken)?;
        Ok(answer)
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
    /// Not stored: it is about the last two minutes.
    seen: RefCell<Seen>,
    city: City,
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
    /// The number that the app gave the request.
    #[serde(default)]
    request: Option<String>,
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
        Guard { state, shares, telegram_limit, pots: RefCell::default(), door: RefCell::default(), lanes: RefCell::default(), seen: RefCell::default(), city: City::default() }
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
                let again = t.request.as_deref().is_some_and(|r| self.seen.borrow().has(r, now_ms()));
                let (place, listens) = match t.first {
                    _ if again => (Place::Full, 0),
                    Some(first) => {
                        let turn = lanes.enter_a_turn(who, t.listens, first, per_minute, now_ms());
                        turn.map_or((Place::Full, 0), |(wait, some)| (Place::Go { wait, close: some == t.listens }, some))
                    }
                    None => (lanes.enter(who, t.listens, false, t.waited, per_minute, now_ms()), t.listens),
                };
                match place {
                    Place::Full => serde_json::json!([if again { Money::Again } else { Money::Slow }, pot.today.day, 0, 0, None::<Full>]),
                    Place::Later(ms) => serde_json::json!([Money::Later, pot.today.day, ms, 0, None::<Full>]),
                    Place::Go { wait, .. } => {
                        let answer = pot.take(who, t.micros, t.photo, share, now_ms());
                        let yes = answer == Money::Yes;
                        if let Some(request) = t.request.as_deref().filter(|_| yes) {
                            self.seen.borrow_mut().note(request, now_ms());
                        }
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
        self.city.on(&self.state, Response::from_json(&answer)?)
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

/// Four shelves with the answers for sample clips: see [`crate::kept`]. The work of the ear is in `ear.rs`.
#[durable_object]
pub struct Ears {
    state: State,
    env: Env,
}

/// The shelf of a sample, and the name of its answer there.
fn shelf(env: &Env, key: &[u8; 32]) -> Result<(Stub, String)> {
    let stub = env.durable_object("EARS")?.get_by_name(&format!("{NEAR}kept-{}", key[0] % 4))?;
    Ok((stub, format!("https://ears/{}", hex(key))))
}

/// The kept answer for a sample. One that cannot be read is no answer: the clip is heard again.
pub async fn kept(env: &Env, key: &[u8; 32]) -> Option<Kept> {
    let (stub, url) = shelf(env, key).ok()?;
    stub.fetch_with_str(&url).await.ok()?.json::<Option<Kept>>().await.ok()?
}

/// Without this the answer is still good. It is only paid for again next time.
pub async fn keep(env: &Env, key: &[u8; 32], kept: &Kept) {
    let done = async {
        let (stub, url) = shelf(env, key)?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post).with_body(Some(serde_json::to_string(kept)?.into()));
        let status = stub.fetch_with_request(Request::new_with_init(&url, &init)?).await?.status_code();
        if status == 200 { Ok(()) } else { Err(Error::RustError(format!("status {status}"))) }
    };
    if let Err(e) = done.await {
        console_error!("an answer was not kept: {e}");
    }
}

/// A new version of the Worker can hear in another way, so its shelves start empty.
pub fn version(env: &Env) -> String {
    env.get_binding::<WorkerVersionMetadata>("CF_VERSION_METADATA").map(|v| v.id()).unwrap_or_default()
}

impl DurableObject for Ears {
    fn new(state: State, env: Env) -> Self {
        Ears { state, env }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let (key, version, storage) = (req.path().trim_start_matches('/').to_string(), version(&self.env), self.state.storage());
        if req.method() == Method::Get {
            let kept: Option<Kept> = storage.get(&key).await.ok().flatten();
            return Response::from_json(&kept.filter(|k| k.holds(&version, now_ms())));
        }
        let kept: Kept = req.json().await?;
        // The answers of the version before this one are of no use any more.
        if storage.get::<String>("version").await?.as_deref() != Some(&version) {
            storage.delete_all().await?;
            storage.put("version", &version).await?;
        }
        storage.put(&key, &kept).await?;
        Response::ok("")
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
