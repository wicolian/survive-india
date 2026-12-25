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
}

impl Default for Limits {
    fn default() -> Limits {
        Limits { day: 150_000_000, address: 20_000_000, per_minute: 90 }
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
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Book {
    /// The day in India, counted from 1970.
    pub day: u64,
    pub total: u64,
    addresses: HashMap<String, Entry>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
struct Entry {
    spent: u64,
    minute: u64,
    asked: u32,
}

const MINUTE: u64 = 60_000;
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

    /// Asks for money before it is spent.
    pub fn take(&mut self, address: &str, micros: u64, limits: Limits, now_ms: u64) -> Answer {
        self.turn_page(now_ms);
        let e = self.addresses.entry(address.to_string()).or_default();
        let minute = now_ms / MINUTE;
        if e.minute != minute {
            (e.minute, e.asked) = (minute, 0);
        }
        if e.asked >= limits.per_minute {
            return Answer::Slow;
        }
        if self.total + micros > limits.day || e.spent + micros > limits.address {
            return Answer::Spent;
        }
        e.asked += 1;
        e.spent += micros;
        self.total += micros;
        Answer::Yes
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

#[cfg(test)]
mod tests {
    use super::*;

    const LIMITS: Limits = Limits { day: 100, address: 60, per_minute: 3 };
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
    fn too_many_requests_in_a_minute_are_slowed_down() {
        let mut b = Book::default();
        let got: Vec<Answer> = (0..4).map(|_| b.take("a", 1, LIMITS, NOON)).collect();
        assert_eq!(got, [Answer::Yes, Answer::Yes, Answer::Yes, Answer::Slow]);
        assert_eq!(b.take("b", 1, LIMITS, NOON), Answer::Yes);
        assert_eq!(b.take("a", 1, LIMITS, NOON + MINUTE), Answer::Yes);
    }
}
