//! The daily spend guard. It counts estimated rupees, for everybody together and for each address.
//!
//! Money is taken before a call and what was not used is given back, so many requests at once cannot run past the limit.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Limits {
    /// Micros: millionths of a rupee.
    pub day: u64,
    pub address: u64,
    /// Requests that spend money, for each address in one minute.
    pub per_minute: u32,
    /// Listens for everybody together. Sarvam allows 150 in a minute for one account.
    pub listens: u32,
}

impl Default for Limits {
    fn default() -> Limits {
        Limits { day: 150_000_000, address: 20_000_000, per_minute: 90, listens: 150 }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Answer {
    Yes,
    /// The day's money is spent.
    Spent,
    /// This address asks too often.
    Slow,
    /// This address has a photo that is still being read, or that was read a moment ago.
    Photo,
    /// Others come first. Ask again after the wait.
    Later,
    /// This very request was paid for already. It came a second time, by the other way in.
    Again,
}

/// Whose limit is reached.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Full {
    /// The limit for everybody together.
    Street,
    /// The limit of this address.
    You,
    /// The limit over all days. It does not open again at midnight.
    Ever,
}

/// Seconds until the next day starts in India. Then all limits of the day are new.
pub fn until_tomorrow(now_ms: u64) -> u32 {
    ((DAY - (now_ms + INDIA) % DAY) / 1000 + 1) as u32
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Book {
    /// The day in India, counted from 1970.
    pub day: u64,
    pub total: u64,
    addresses: HashMap<String, Entry>,
    /// Included in total. Held money counts until the call settles.
    #[serde(default)]
    telegram: u64,
    /// A deployment may lower the ceiling. Never persist a previous deployment's setting.
    #[serde(skip)]
    pub(crate) telegram_limit: Option<u64>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Entry {
    spent: u64,
    minute: u64,
    asked: u32,
    /// When the next photo may come.
    photo_at: u64,
}

/// A photo is read in 50 seconds or not at all.
const PHOTO: u64 = MINUTE;
/// The rest after a photo.
const PHOTO_REST: u64 = 10_000;

const MINUTE: u64 = 60_000;
const HOUR: u64 = 60 * MINUTE;
/// India is 5 hours and 30 minutes ahead.
const INDIA: u64 = 330 * MINUTE;
const DAY: u64 = 24 * 60 * MINUTE;

/// A caller has up to four names, with a space between them: the address, the network around it (only IPv6), the developer's
/// key, and the line of Manju's phone. The address comes first. A call must fit in the limits of all of them, and each one pays.
fn names(caller: &str) -> impl Iterator<Item = &str> + Clone {
    caller.split(' ').filter(|n| !n.is_empty())
}

/// The start of the name of an IPv6 network (/48). One home or one server can own all its 65,536 addresses (/64).
pub const NETWORK: &str = "net:";
/// How many times the limit of one address a network has.
const NETWORK_SHARE: u32 = 3;

/// The one name that all live phone calls share, so that a few long calls do not use up the money of the rides.
pub const PHONE: &str = "phone:all";
/// How many times the limit of one address all calls of a day may use together.
const PHONE_SHARE: u32 = 2;

fn share(name: &str) -> u32 {
    match name {
        PHONE => PHONE_SHARE,
        _ if name.starts_with(NETWORK) => NETWORK_SHARE,
        _ => 1,
    }
}

/// Who shares the lane of listens: the network when there is one, else the address. More keys do not give more room.
fn neighbourhood(caller: &str) -> &str {
    names(caller).find(|n| n.starts_with(NETWORK)).or_else(|| names(caller).next()).unwrap_or_default()
}

/// The last money of a day is for people who come for the first time that day. So somebody who comes late still gets a live
/// answer, however much the others talked. A day that is smaller than ten times this keeps nothing back.
const NEWCOMERS: u64 = 15_000_000;
/// Who used less than this today is a newcomer.
const NEWCOMER: u64 = 3_000_000;

// Only the Telegram webhook issues names in this namespace.
pub const TELEGRAM: &str = "tg-";
const TELEGRAM_DAY: u64 = 25_000_000;
const TELEGRAM_ACCOUNT: u64 = 6_000_000;

impl Book {
    fn turn_page(&mut self, now_ms: u64) {
        let day = (now_ms + INDIA) / DAY;
        if day != self.day {
            *self = Book { day, telegram_limit: self.telegram_limit, ..Book::default() };
        }
    }

    /// Is there no room for this much money? Then whose limit is in the way.
    pub fn full(&mut self, caller: &str, micros: u64, limits: Limits, now_ms: u64) -> Option<Full> {
        self.turn_page(now_ms);
        let used = |name: &str| self.addresses.get(name).map_or(0, |e| e.spent) + micros;
        let kept = if limits.day < 10 * NEWCOMERS || names(caller).all(|n| used(n) <= NEWCOMER * share(n) as u64) { 0 } else { NEWCOMERS };
        if self.total + micros > limits.day - kept {
            return Some(Full::Street);
        }
        let mut address = limits.address;
        if caller.starts_with(TELEGRAM) {
            if self.telegram + micros > self.telegram_limit.unwrap_or(TELEGRAM_DAY).min(TELEGRAM_DAY) {
                return Some(Full::Street);
            }
            address = address.min(TELEGRAM_ACCOUNT);
        }
        let over = |name: &str| used(name) > address * share(name) as u64;
        names(caller).any(over).then_some(Full::You)
    }

    /// Asks for money before it is spent.
    pub fn take(&mut self, caller: &str, micros: u64, limits: Limits, now_ms: u64) -> Answer {
        let full = self.full(caller, micros, limits, now_ms);
        let minute = now_ms / MINUTE;
        let asked = |e: &Entry| if e.minute == minute { e.asked } else { 0 };
        if names(caller).any(|n| self.addresses.get(n).map_or(0, asked) >= limits.per_minute * share(n)) {
            return Answer::Slow;
        }
        // A refused caller gets no line in the book, so refusals do not make it grow.
        if full.is_some() {
            return Answer::Spent;
        }
        for name in names(caller) {
            let e = self.addresses.entry(name.to_string()).or_default();
            (e.minute, e.asked) = (minute, asked(e) + 1);
            e.spent += micros;
        }
        if caller.starts_with(TELEGRAM) {
            self.telegram += micros;
        }
        self.total += micros;
        Answer::Yes
    }

    /// The same for a photo: one at a time for each address.
    pub fn take_photo(&mut self, caller: &str, micros: u64, limits: Limits, now_ms: u64) -> Answer {
        self.turn_page(now_ms);
        let address = names(caller).next().unwrap_or_default();
        if self.addresses.get(address).is_some_and(|e| e.photo_at > now_ms) {
            return Answer::Photo;
        }
        let answer = self.take(caller, micros, limits, now_ms);
        if let Some(e) = self.addresses.get_mut(address).filter(|_| answer == Answer::Yes) {
            e.photo_at = now_ms + PHOTO;
        }
        answer
    }

    /// How many addresses paid today. A network and a developer's key are not addresses.
    pub fn callers(&self) -> usize {
        self.addresses.keys().filter(|name| !name.contains(':')).count()
    }

    /// A file that was no photo cost nothing, and the next one may come at once.
    pub fn photo_done(&mut self, caller: &str, spent: u64, now_ms: u64) {
        let address = names(caller).next().unwrap_or_default();
        if let Some(e) = self.addresses.get_mut(address) {
            e.photo_at = if spent > 0 { now_ms + PHOTO_REST } else { 0 };
        }
    }

    /// After the work: what was taken and what it cost in the end. Work that ran past midnight changes nothing.
    pub fn settle(&mut self, caller: &str, taken: u64, spent: u64, day: u64) {
        if day != self.day {
            return;
        }
        let fix = |sum: u64| (sum + spent).saturating_sub(taken);
        self.total = fix(self.total);
        if caller.starts_with(TELEGRAM) {
            self.telegram = fix(self.telegram);
        }
        for name in names(caller) {
            if let Some(e) = self.addresses.get_mut(name) {
                e.spent = fix(e.spent);
            }
        }
    }
}

/// The requests that were paid for a moment ago, by the number that the app gave them. When an answer got lost on one way in, the
/// app cannot know if the work was done, and sends the same request by the other way. It must not be paid or counted twice.
#[derive(Debug, Default)]
pub struct Seen(HashMap<String, u64>);

/// Longer than the app waits for an answer.
const REMEMBERED: u64 = 2 * MINUTE;

impl Seen {
    pub fn has(&self, request: &str, now_ms: u64) -> bool {
        self.0.get(request).is_some_and(|at| at + REMEMBERED > now_ms)
    }

    pub fn note(&mut self, request: &str, now_ms: u64) {
        if self.0.len() >= 1_000 {
            self.0.retain(|_, at| *at + REMEMBERED > now_ms);
        }
        self.0.insert(request.into(), now_ms);
    }
}

/// How often one address may knock in an hour: to sign in or to make a guest, and to write or change anything else.
pub const SIGN_INS: u32 = 150;
pub const WRITES: u32 = 1_500;

/// Counts the calls of each address to the account routes, before they reach the database. The account counts too, but there
/// a refused call still uses up the limit of the whole site, so one address could close the door for everybody.
#[derive(Debug, Default)]
pub struct Door {
    hour: u64,
    knocks: HashMap<String, u32>,
}

impl Door {
    /// `None`: come in. Else the seconds until the next hour.
    pub fn knock(&mut self, who: &str, most: u32, now_ms: u64) -> Option<u32> {
        let hour = now_ms / HOUR;
        if hour != self.hour {
            *self = Door { hour, knocks: HashMap::new() };
        }
        let n = self.knocks.entry(who.to_string()).or_default();
        *n = n.saturating_add(1);
        (*n > most).then(|| ((HOUR - now_ms % HOUR) / 1000 + 1) as u32)
    }
}

/// Spreads the listens of all players over the minute, so that Sarvam does not have to refuse them. A third of the
/// minute's listens may go at once, the rest come at an even pace: no 60 seconds hold more than the limit.
#[derive(Clone, Copy, Debug, Default)]
pub struct Lane {
    /// When all listens so far would be done at the even pace, in milliseconds.
    done_at: f64,
}

/// Nobody waits longer than this in front of the microphone. The answer is `busy` at once, and it costs nothing.
pub const LONGEST_WAIT: u32 = 8_000;

/// The longest pause in a talk that is worth a closer listen.
pub const LONGEST_PAUSE: u32 = 400;

impl Lane {
    fn step(per_minute: u32) -> f64 {
        MINUTE as f64 / (per_minute.max(3) as f64 * 2.0 / 3.0)
    }

    /// How many milliseconds to wait before these listens start. `None` when that is too long.
    pub fn enter(&mut self, listens: u32, per_minute: u32, now_ms: u64) -> Option<u32> {
        self.enter_with(LOUD, listens, per_minute, now_ms)
    }

    /// `room` is how much of the third that may go at once is open for this caller.
    fn enter_with(&mut self, room: f64, listens: u32, per_minute: u32, now_ms: u64) -> Option<u32> {
        let wait = self.wait(room, listens, per_minute, now_ms);
        (wait <= LONGEST_WAIT).then(|| {
            self.book(listens, per_minute, now_ms);
            wait
        })
    }

    fn wait(&self, room: f64, listens: u32, per_minute: u32, now_ms: u64) -> u32 {
        if listens == 0 {
            return 0;
        }
        let step = Lane::step(per_minute);
        let ahead = (self.done_at - now_ms as f64).max(0.0) + listens as f64 * step;
        // A long passage waits for others, and never for its own length.
        let at_once = (per_minute as f64 / 3.0 * room).max(listens as f64) * step;
        (ahead - at_once).max(0.0) as u32
    }

    fn book(&mut self, listens: u32, per_minute: u32, now_ms: u64) {
        self.done_at = self.done_at.max(now_ms as f64) + listens as f64 * Lane::step(per_minute);
    }

    /// The same for a turn of the game: a talk does not stand still. The second value: is there room for all listens?
    pub fn enter_a_talk(&mut self, listens: u32, per_minute: u32, now_ms: u64) -> Option<(u32, bool)> {
        self.talk(LOUD, listens, 1, per_minute, now_ms).map(|(wait, some)| (wait, some == listens))
    }

    /// Gives the wait and how many of the listens may go. `first` of them matter most, and they have more room.
    fn talk(&mut self, room: f64, listens: u32, first: u32, per_minute: u32, now_ms: u64) -> Option<(u32, u32)> {
        let first = first.clamp(1, listens.max(1));
        let fits = |room: f64, n: &u32| self.wait(room, *n, per_minute, now_ms) <= LONGEST_PAUSE;
        // All, or only the first ones. A part of the rest would take the room in which the next line is heard in full.
        let some = Some(listens).filter(|n| fits(room, n)).or_else(|| (2..=first).rev().find(|n| fits(FIRST, n))).unwrap_or(1);
        self.enter_with(FIRST, some, per_minute, now_ms).map(|wait| (wait, some))
    }

    /// After the work: how many listens were planned, and how many there were.
    pub fn settle(&mut self, planned: u32, made: u32, per_minute: u32) {
        self.done_at += (made as f64 - planned as f64) * Lane::step(per_minute);
    }
}

/// The room that a neighbourhood has while it asks for little, and when it asks for a lot. 1 is the third of a minute that
/// may go at once. What lies between the two is kept free for the quiet ones. Both stay inside what Sarvam took in our
/// test of 25 Dec 2026: 70 listens at once, and then more than 3 each second.
const QUIET: f64 = 1.3;
const LOUD: f64 = 1.0;
/// The room for the listens of a turn that matter most. What lies between `QUIET` and this is kept free for them. Without
/// it, the first people of a crowd take all, and the next ones get nothing but their whole line.
const FIRST: f64 = 1.4;
/// For a loud neighbourhood with several calls open at the same time. One call after the other never gets less than `LOUD`.
const CROWD: f64 = 0.7;
/// A call that never came back to settle counts as open for this time.
const LONGEST_CALL: u64 = 30_000;
/// A neighbourhood is loud when it asks for more than half of the lane.
const FAIR_PART: u32 = 2;
/// A loud neighbourhood is quiet again after this time, however much it had asked for.
const LONGEST_MEMORY: f64 = MINUTE as f64;

/// The answer of the lane.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Place {
    /// Start after `wait` milliseconds. `close`: is there room for the close listens too?
    Go { wait: u32, close: bool },
    /// Quiet callers come first. Nothing is booked: ask again after this many milliseconds.
    Later(u32),
    Full,
}

/// The lane of all listens, shared so that one caller cannot close it for the others.
///
/// A loud caller is not cut off: an office of players behind one address may use the whole pace while nobody else speaks.
#[derive(Debug, Default)]
pub struct Lanes {
    all: Lane,
    own: HashMap<String, Own>,
}

/// What one neighbourhood asked for.
#[derive(Clone, Debug, Default)]
struct Own {
    lane: Lane,
    /// When each call started that is not settled yet.
    open: Vec<u64>,
}

impl Lanes {
    /// `waited`: how long this caller has waited already, in milliseconds.
    pub fn enter(&mut self, caller: &str, listens: u32, talk: bool, waited: u32, per_minute: u32, now_ms: u64) -> Place {
        if talk {
            let turn = self.enter_a_turn(caller, listens, 1, per_minute, now_ms);
            return turn.map_or(Place::Full, |(wait, some)| Place::Go { wait, close: some == listens });
        }
        let room = self.room(caller, listens, per_minute, now_ms);
        let later = if room < QUIET { self.all.wait(room, listens, per_minute, now_ms) } else { 0 };
        if later > 0 {
            return if waited + later <= LONGEST_WAIT { Place::Later(later) } else { Place::Full };
        }
        let Some(wait) = self.all.enter_with(QUIET, listens, per_minute, now_ms) else { return Place::Full };
        self.book(caller, listens, per_minute, now_ms);
        Place::Go { wait, close: true }
    }

    /// How much of the lane is open for this caller.
    fn room(&self, caller: &str, listens: u32, per_minute: u32, now_ms: u64) -> f64 {
        let own = self.own.get(neighbourhood(caller));
        let loud = own.is_some_and(|o| o.lane.wait(LOUD, listens, per_minute / FAIR_PART, now_ms) > 0);
        let crowd = own.is_some_and(|o| o.open.iter().any(|from| from + LONGEST_CALL > now_ms));
        match (loud, crowd) {
            (false, _) => QUIET,
            (true, false) => LOUD,
            (true, true) => CROWD,
        }
    }

    /// Writes down what a neighbourhood took.
    fn book(&mut self, caller: &str, listens: u32, per_minute: u32, now_ms: u64) {
        if self.own.len() >= 1_000 {
            self.own.retain(|_, o| o.lane.done_at > now_ms as f64);
        }
        let own = self.own.entry(neighbourhood(caller).to_string()).or_default();
        own.lane.book(listens, per_minute / FAIR_PART, now_ms);
        own.lane.done_at = own.lane.done_at.min(now_ms as f64 + LONGEST_MEMORY);
        own.open.retain(|from| from + LONGEST_CALL > now_ms);
        own.open.push(now_ms);
    }

    /// A turn of the game. It never waits for its close listens: when there is no room for all, the ones that matter most go
    /// alone. `first` is how many those are, with the whole line. Gives the wait and the number of listens that may go.
    pub fn enter_a_turn(&mut self, caller: &str, listens: u32, first: u32, per_minute: u32, now_ms: u64) -> Option<(u32, u32)> {
        let room = self.room(caller, listens, per_minute, now_ms);
        let (wait, some) = self.all.talk(room, listens, first, per_minute, now_ms)?;
        self.book(caller, some, per_minute, now_ms);
        Some((wait, some))
    }

    /// See [`Lane::settle`].
    pub fn settle(&mut self, caller: &str, planned: u32, made: u32, per_minute: u32) {
        self.all.settle(planned, made, per_minute);
        if let Some(own) = self.own.get_mut(neighbourhood(caller)) {
            own.lane.settle(planned, made, per_minute / FAIR_PART);
            if !own.open.is_empty() {
                own.open.remove(0);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telegram_reservations_and_refunds_share_the_public_day() {
        let mut b = Book::default();
        let limits = Limits { day: 80_000_000, ..Limits::default() };
        for id in 0..4 {
            assert_eq!(b.take(&format!("tg-{id}"), 6_000_000, limits, 0), Answer::Yes);
        }
        assert_eq!(b.full("tg-0", 1, limits, 0), Some(Full::You));
        assert_eq!(b.take("tg-4", 1_000_000, limits, 0), Answer::Yes);
        assert_eq!(b.take("tg-5", 1, limits, 0), Answer::Spent);
        b.settle("tg-0", 6_000_000, 5_000_000, b.day);
        assert_eq!(b.take("tg-0", 1_000_000, limits, 0), Answer::Yes);
        assert_eq!(b.full("tg-5", 1, limits, 0), Some(Full::Street));
        assert_eq!(b.take("web", 20_000_000, limits, 0), Answer::Yes);
        assert_eq!(b.total, 45_000_000);
        assert_eq!(b.take("tg-0", 6_000_000, limits, DAY), Answer::Yes);
    }

    const LIMITS: Limits = Limits { day: 100, address: 60, per_minute: 3, listens: 150 };
    const NOON: u64 = 1_800_000_000_000;

    #[test]
    fn stops_at_the_limit_of_an_address_and_of_the_day_and_opens_again_the_next_day() {
        let mut b = Book::default();
        assert_eq!(b.take("a", 60, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take("a", 1, LIMITS, NOON), Answer::Spent);
        assert_eq!(b.take("b", 41, LIMITS, NOON), Answer::Spent);
        assert_eq!(b.take("b", 40, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take("c", 1, LIMITS, NOON), Answer::Spent);
        assert_eq!(b.take("c", 1, LIMITS, NOON + DAY), Answer::Yes);
    }

    /// The app tells a person to come back tomorrow, or that the street is full for everybody. A wrong one is a lie.
    #[test]
    fn a_closed_street_says_whose_limit_it_is_and_when_it_opens() {
        let mut b = Book::default();
        b.take("a", 55, LIMITS, NOON);
        assert_eq!((b.full("a", 5, LIMITS, NOON), b.full("a", 6, LIMITS, NOON)), (None, Some(Full::You)));
        assert_eq!((b.full("b", 45, LIMITS, NOON), b.full("b", 46, LIMITS, NOON)), (None, Some(Full::Street)));
        let opens = NOON + until_tomorrow(NOON) as u64 * 1000;
        assert_eq!(b.full("a", 60, LIMITS, opens - 2_000), Some(Full::Street), "a moment before midnight in India");
        assert_eq!(b.full("a", 60, LIMITS, opens), None);
    }

    #[test]
    fn what_was_not_used_comes_back_and_what_was_used_too_much_is_counted() {
        let mut b = Book::default();
        b.take("a", 50, LIMITS, NOON);
        let day = b.day;
        b.settle("a", 50, 10, day);
        assert_eq!(b.total, 10);
        assert_eq!(b.take("a", 50, LIMITS, NOON), Answer::Yes);
        b.settle("a", 50, 90, day);
        assert_eq!(b.total, 100);
        assert_eq!(b.take("b", 1, LIMITS, NOON), Answer::Spent);
        b.take("b", 1, LIMITS, NOON + DAY);
        b.settle("a", 50, 0, day);
        assert_eq!(b.total, 1, "yesterday's work must not change today");
    }

    #[test]
    fn who_comes_late_in_the_day_still_gets_a_live_answer() {
        let limits = Limits { address: 60_000_000, per_minute: 1_000, ..Limits::default() };
        let mut b = Book::default();
        // Three people talk until the street closes for them.
        for who in ["a", "b", "c"] {
            while b.take(who, 1_000_000, limits, NOON) == Answer::Yes {}
        }
        assert_eq!((b.total, b.full("c", 1_000_000, limits, NOON)), (135_000_000, Some(Full::Street)));
        let mut late = 0;
        while (0..3).all(|_| b.take(&format!("late{late}"), 1_000_000, limits, NOON) == Answer::Yes) {
            assert_eq!(b.take(&format!("late{late}"), 1_000_000, limits, NOON), Answer::Spent, "a first try, and not a whole evening");
            late += 1;
        }
        assert_eq!((late, b.total), (5, limits.day), "and the day never costs more than its limit");
    }

    #[test]
    fn phone_calls_leave_the_rides_their_money() {
        let limits = Limits { day: 100, address: 10, ..LIMITS };
        let mut b = Book::default();
        for who in ["a", "b", "c"] {
            assert_eq!(b.take(&format!("{who} {PHONE}"), 6, limits, NOON), Answer::Yes);
        }
        assert_eq!(b.take(&format!("d {PHONE}"), 6, limits, NOON), Answer::Spent, "all calls together stop at twice one address");
        assert_eq!(b.take("d", 6, limits, NOON), Answer::Yes, "a ride still goes");
        assert_eq!(b.take(&format!("a {PHONE}"), 6, limits, NOON), Answer::Spent, "and one address cannot pay for two");
    }

    #[test]
    fn one_photo_at_a_time_for_each_address() {
        let mut b = Book::default();
        assert_eq!(b.take_photo("a", 10, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take_photo("a", 10, LIMITS, NOON + 20_000), Answer::Photo, "the first one is still being read");
        assert_eq!(b.take_photo("b", 10, LIMITS, NOON + 20_000), Answer::Yes);
        assert_eq!(b.take("a", 10, LIMITS, NOON + 20_000), Answer::Yes, "the game goes on");
        b.photo_done("a", 10, NOON + 25_000);
        assert_eq!(b.take_photo("a", 10, LIMITS, NOON + 26_000), Answer::Photo);
        assert_eq!(b.take_photo("a", 10, LIMITS, NOON + 36_000), Answer::Yes);
        b.photo_done("a", 0, NOON + 37_000);
        assert_eq!(b.total, 40, "a photo that was refused costs nothing");
    }

    #[test]
    fn no_minute_holds_more_listens_than_sarvam_allows_and_a_long_queue_is_refused() {
        let (mut lane, mut starts, mut refused) = (Lane::default(), Vec::new(), 0);
        // Five players speak a line of 6 listens every second, for three minutes.
        for t in (0..180_000).step_by(200) {
            match lane.enter(6, 150, NOON + t) {
                Some(wait) => starts.push(t + wait as u64),
                None => refused += 1,
            }
        }
        let most = starts.iter().map(|s| starts.iter().filter(|o| (*s..s + MINUTE).contains(o)).count() * 6).max().unwrap();
        assert!((130..=156).contains(&most), "{most} listens in one minute");
        assert!(refused > 0);
        assert_eq!(starts[0], 0, "an empty street has no queue");
        // A quiet minute later, the longest passage may start soon.
        assert!(lane.enter(61, 150, NOON + 300_000).is_some());
        assert_eq!(Lane::default().enter(61, 30, NOON), Some(0), "a passage must fit in a narrow lane too");
    }

    /// A wait of seconds between a line and its answer kills the talk. Fewer close listens do not.
    #[test]
    fn a_crowded_talk_goes_on_without_the_close_listens() {
        let mut lane = Lane::default();
        let (mut close, mut far, mut listens) = (0, 0, 0);
        // Four players, each with a line of 8 listens every 5 seconds, for two minutes: 384 in a minute, and 150 are allowed.
        for t in (0..120_000).step_by(1_250) {
            let (wait, closer) = lane.enter_a_talk(8, 150, NOON + t).expect("a talk is not refused");
            assert!(wait <= LONGEST_PAUSE, "{wait} ms");
            *(if closer { &mut close } else { &mut far }) += 1;
            listens += if closer { 8 } else { 1 };
        }
        assert!(close > 10 && far > 10, "{close} with close listens, {far} without");
        assert!(listens <= 50 + 2 * 100, "{listens} listens in two minutes");
    }

    /// Ten people at the pace of a talk ask for three times as much as the lane has.
    #[test]
    fn in_a_crowd_the_listens_that_matter_most_still_go() {
        let mut lanes = Lanes::default();
        let (mut all, mut first, mut turns) = (0, 0, 0);
        // Each has a line of 7 listens every 13 seconds, for five minutes, and they do not speak at the same moment.
        for round in 0..23 {
            for person in 0..10 {
                let now = NOON + round * 13_000 + person * 1_300;
                let (_, some) = lanes.enter_a_turn(&format!("person-{person}"), 7, 2, 150, now).expect("a talk is not refused");
                (all, first, turns) = (all + (some == 7) as u32, first + (some >= 2) as u32, turns + 1);
            }
        }
        assert!(first * 100 >= turns * 95, "{first} of {turns} heard the words that matter");
        assert!(all >= 10, "{all} were heard in full");
    }

    /// One person sent short clips with long texts and closed the ear and the game for all others (review of 25 Dec, F2).
    #[test]
    fn one_loud_caller_does_not_close_the_lane_for_the_others() {
        let mut lanes = Lanes::default();
        let (mut loud, mut quiet_calls) = (0, 0);
        // The loud one asks for 20 listens five times a second, for two minutes, and never gives one back.
        for t in (0..120_000).step_by(200) {
            if let Place::Go { .. } = lanes.enter("loud", 20, false, 0, 150, NOON + t) {
                loud += 20;
            }
            // Three others: a turn, and a check with /v1/ear, each every 30 seconds.
            if t % 10_000 == 1_000 {
                let who = format!("quiet-{}", t / 10_000 % 3);
                let turn = lanes.enter(&who, 6, true, 0, 150, NOON + t);
                assert!(matches!(turn, Place::Go { wait: 0..=LONGEST_PAUSE, close: true }), "a turn at {t}: {turn:?}");
                let ear = lanes.enter(&who, 6, false, 0, 150, NOON + t + 50);
                assert!(matches!(ear, Place::Go { wait: 0..=2_000, close: true }), "a check at {t}: {ear:?}");
                quiet_calls += 1;
            }
        }
        assert_eq!(quiet_calls, 12);
        assert!((20..=250).contains(&loud), "{loud} listens in two minutes");
    }

    /// An office or a class has one address. With nobody else on the street, it gets the pace of the whole lane.
    #[test]
    fn a_class_behind_one_address_is_not_cut_off_when_the_street_is_empty() {
        let mut lanes = Lanes::default();
        // Fifteen lines of 6 listens in a minute, for three minutes: most of the lane.
        for t in (0..180_000).step_by(4_000) {
            let place = lanes.enter("class", 6, true, 0, 150, NOON + t);
            assert!(matches!(place, Place::Go { wait: 0..=LONGEST_PAUSE, close: true }), "at {t}: {place:?}");
        }
        // And a passage of 60 words right after it waits a moment, but it comes in.
        let (mut waited, mut now) = (0, NOON + 180_000);
        loop {
            match lanes.enter("class", 61, false, waited, 150, now) {
                Place::Later(ms) => (waited, now) = (waited + ms, now + ms as u64),
                place => break assert!(matches!(place, Place::Go { .. }), "{place:?} after {waited} ms"),
            }
        }
    }

    /// A person or a script that sends one call after the other waits only for the pace, never for being fast.
    #[test]
    fn one_call_after_the_other_never_waits_longer_than_on_an_empty_street() {
        let (mut lanes, mut plain) = (Lanes::default(), Lane::default());
        for t in 0..10 {
            let now = NOON + t * 1_000;
            assert!(matches!(lanes.enter("fast", 6, false, 0, 150, now), Place::Go { wait: 0, close: true }), "at {t} s");
            lanes.settle("fast", 6, 6, 150);
            plain.enter(6, 150, now);
        }
        let now = NOON + 10_000;
        let longest = plain.enter(18, 150, now).unwrap();
        match lanes.enter("fast", 18, false, 0, 150, now) {
            Place::Later(ms) => assert!(ms <= longest, "{ms} ms and not {longest}"),
            place => assert!(matches!(place, Place::Go { .. }), "{place:?}"),
        }
    }

    /// A key had the limit of an address for itself, so one person with three keys spent more than twice as much (F3).
    #[test]
    fn a_key_and_an_ipv6_network_pay_next_to_the_address() {
        let mut b = Book::default();
        assert_eq!(b.take("ip key:1", 40, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take("ip key:2", 30, LIMITS, NOON), Answer::Spent, "a second key gives no more room");
        assert_eq!(b.take("ip", 30, LIMITS, NOON), Answer::Spent, "and no key gives no more either");
        assert_eq!(b.take("other key:1", 30, LIMITS, NOON), Answer::Spent, "the key keeps its own limit");
        b.settle("ip key:1", 40, 10, b.day);
        assert_eq!((b.total, b.full("ip key:1", 50, LIMITS, NOON)), (10, None), "both get back what was not used");

        let limits = Limits { day: 1_000, ..LIMITS };
        let mut b = Book::default();
        let homes: Vec<Answer> = (0..4).map(|i| b.take(&format!("home-{i} net:a"), 60, limits, NOON)).collect();
        assert_eq!(homes, [Answer::Yes, Answer::Yes, Answer::Yes, Answer::Spent], "a network has three times the limit");
        assert_eq!(b.take("home-9 net:b", 60, limits, NOON), Answer::Yes);
    }

    #[test]
    fn one_address_that_knocks_too_often_is_sent_away_until_the_next_hour_and_others_come_in() {
        let mut d = Door::default();
        let start = NOON / HOUR * HOUR;
        assert_eq!((d.knock("a", 2, start), d.knock("a", 2, start)), (None, None));
        let wait = d.knock("a", 2, start + 60_000).unwrap() as u64;
        assert_eq!(d.knock("b", 2, start + 60_000), None);
        assert!(d.knock("a", 2, start + 58 * 60_000).is_some());
        assert_eq!(d.knock("a", 2, start + 60_000 + wait * 1_000), None);
    }

    #[test]
    fn too_many_requests_in_a_minute_are_slowed_down() {
        let mut b = Book::default();
        let got: Vec<Answer> = (0..4).map(|_| b.take("a", 1, LIMITS, NOON)).collect();
        assert_eq!(got, [Answer::Yes, Answer::Yes, Answer::Yes, Answer::Slow]);
        assert_eq!(b.take("b", 1, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take("a", 1, LIMITS, NOON + MINUTE), Answer::Yes);
    }
}
