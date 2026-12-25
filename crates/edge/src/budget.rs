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
}

/// Whose limit is reached.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Full {
    /// The limit for everybody together.
    Street,
    /// The limit of this address.
    You,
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

impl Book {
    fn turn_page(&mut self, now_ms: u64) {
        let day = (now_ms + INDIA) / DAY;
        if day != self.day {
            *self = Book { day, ..Book::default() };
        }
    }

    /// Is there no room for this much money? Then whose limit is in the way.
    pub fn full(&mut self, address: &str, micros: u64, limits: Limits, now_ms: u64) -> Option<Full> {
        self.turn_page(now_ms);
        let own = self.addresses.get(address).map_or(0, |e| e.spent);
        if self.total + micros > limits.day {
            Some(Full::Street)
        } else {
            (own + micros > limits.address).then_some(Full::You)
        }
    }

    /// Asks for money before it is spent.
    pub fn take(&mut self, address: &str, micros: u64, limits: Limits, now_ms: u64) -> Answer {
        let full = self.full(address, micros, limits, now_ms);
        let e = self.addresses.entry(address.to_string()).or_default();
        let minute = now_ms / MINUTE;
        if e.minute != minute {
            (e.minute, e.asked) = (minute, 0);
        }
        if e.asked >= limits.per_minute {
            return Answer::Slow;
        }
        if full.is_some() {
            return Answer::Spent;
        }
        e.asked += 1;
        e.spent += micros;
        self.total += micros;
        Answer::Yes
    }

    /// The same for a photo: one at a time for each address.
    pub fn take_photo(&mut self, address: &str, micros: u64, limits: Limits, now_ms: u64) -> Answer {
        self.turn_page(now_ms);
        if self.addresses.get(address).is_some_and(|e| e.photo_at > now_ms) {
            return Answer::Photo;
        }
        let answer = self.take(address, micros, limits, now_ms);
        if let Some(e) = self.addresses.get_mut(address).filter(|_| answer == Answer::Yes) {
            e.photo_at = now_ms + PHOTO;
        }
        answer
    }

    /// A file that was no photo cost nothing, and the next one may come at once.
    pub fn photo_done(&mut self, address: &str, spent: u64, now_ms: u64) {
        if let Some(e) = self.addresses.get_mut(address) {
            e.photo_at = if spent > 0 { now_ms + PHOTO_REST } else { 0 };
        }
    }

    /// After the work: what was taken and what it cost in the end. Work that ran past midnight changes nothing.
    pub fn settle(&mut self, address: &str, taken: u64, spent: u64, day: u64) {
        if day != self.day {
            return;
        }
        let fix = |sum: u64| (sum + spent).saturating_sub(taken);
        self.total = fix(self.total);
        if let Some(e) = self.addresses.get_mut(address) {
            e.spent = fix(e.spent);
        }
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
        if listens == 0 {
            return Some(0);
        }
        let (now, step) = (now_ms as f64, Lane::step(per_minute));
        let done_at = self.done_at.max(now) + listens as f64 * step;
        // A long passage waits for others, and never for its own length.
        let at_once = (per_minute as f64 / 3.0).max(listens as f64) * step;
        let wait = (done_at - now - at_once).max(0.0) as u32;
        (wait <= LONGEST_WAIT).then(|| {
            self.done_at = done_at;
            wait
        })
    }

    /// The same for a turn of the game: a talk does not stand still. When the close listens have to wait, only the first
    /// one goes ahead. The second value: is there room for the close ones?
    pub fn enter_a_talk(&mut self, listens: u32, per_minute: u32, now_ms: u64) -> Option<(u32, bool)> {
        let before = *self;
        if let Some(wait) = self.enter(listens, per_minute, now_ms).filter(|ms| *ms <= LONGEST_PAUSE) {
            return Some((wait, true));
        }
        *self = before;
        self.enter(1, per_minute, now_ms).map(|wait| (wait, false))
    }

    /// After the work: how many listens were planned, and how many there were.
    pub fn settle(&mut self, planned: u32, made: u32, per_minute: u32) {
        self.done_at += (made as f64 - planned as f64) * Lane::step(per_minute);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
