//! Two pots of money over all days: one for the public and one for the judges. Each request is paid from one of them, and
//! none pays for the other. So the judges find a voice, however many people came before them.

use crate::budget::{Answer, Book, Full, Limits};
use serde::{Deserialize, Serialize};

/// The start of the name of a caller who came by the judge link. All other callers are the public.
pub const JUDGE: &str = "judge: ";

/// What a pot may give. All in micros.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Share {
    /// Over all days. It does not start again at midnight.
    pub ever: u64,
    pub day: Limits,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Shares {
    pub public: Share,
    pub judges: Share,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Pot {
    /// Spent over all days, with what is held for calls that still run.
    pub ever: u64,
    /// The part of `ever` that calls hold now. Most of it comes back in some seconds. Not stored: after a restart it counts as
    /// spent until it is given back.
    #[serde(skip)]
    held: u64,
    pub today: Book,
}

impl Pot {
    pub fn full(&mut self, caller: &str, micros: u64, share: Share, now_ms: u64) -> Option<Full> {
        // The book turns its page here, also when the pot is empty.
        let today = self.today.full(caller, micros, share.day, now_ms);
        if (self.ever - self.held).saturating_add(micros) > share.ever { Some(Full::Ever) } else { today }
    }

    /// Asks for money before it is spent, for a photo or for anything else.
    pub fn take(&mut self, caller: &str, micros: u64, photo: bool, share: Share, now_ms: u64) -> Answer {
        if self.full(caller, micros, share, now_ms) == Some(Full::Ever) {
            return Answer::Spent;
        }
        // "Used up" is for ever, so nobody hears it only because others hold money now.
        if self.ever.saturating_add(micros) > share.ever {
            return Answer::Slow;
        }
        let take = if photo { Book::take_photo } else { Book::take };
        let answer = take(&mut self.today, caller, micros, share.day, now_ms);
        if answer == Answer::Yes {
            self.ever += micros;
            self.held += micros;
        }
        answer
    }

    /// See [`Book::settle`]. Here work that ran past midnight counts too.
    pub fn settle(&mut self, caller: &str, taken: u64, spent: u64, day: u64) {
        self.held = self.held.saturating_sub(taken);
        self.ever = (self.ever + spent).saturating_sub(taken).max(self.held);
        self.today.settle(caller, taken, spent, day);
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Pots {
    pub public: Pot,
    pub judges: Pot,
}

impl Pots {
    /// From the book of the version that knew only days. What it holds for today was spent by the public.
    pub fn from_a_book(today: Book) -> Pots {
        Pots { public: Pot { ever: today.total, today, ..Pot::default() }, ..Pots::default() }
    }

    /// The pot that pays for this caller, what it may give, and the name of the caller in it.
    pub fn of<'c>(&mut self, caller: &'c str, shares: &Shares) -> (&mut Pot, Share, &'c str) {
        match caller.strip_prefix(JUDGE) {
            Some(name) => (&mut self.judges, shares.judges, name),
            None => (&mut self.public, shares.public, caller),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOON: u64 = 1_800_000_000_000;
    const DAY: u64 = 86_400_000;
    const DAILY: Limits = Limits { day: 100, address: 60, per_minute: 1_000, listens: 150 };
    const SHARES: Shares = Shares {
        public: Share { ever: 150, day: DAILY },
        judges: Share { ever: 90, day: Limits { day: 90, address: 20, ..DAILY } },
    };

    /// Takes the money and spends all of it.
    fn take(pots: &mut Pots, caller: &str, micros: u64, now: u64) -> Answer {
        let (pot, share, name) = pots.of(caller, &SHARES);
        let answer = pot.take(name, micros, false, share, now);
        if answer == Answer::Yes {
            pot.settle(name, micros, micros, pot.today.day);
        }
        answer
    }

    fn full(pots: &mut Pots, caller: &str, micros: u64, now: u64) -> Option<Full> {
        let (pot, share, name) = pots.of(caller, &SHARES);
        pot.full(name, micros, share, now)
    }

    #[test]
    fn the_total_of_the_public_does_not_start_again_at_midnight() {
        let mut pots = Pots::default();
        assert_eq!([take(&mut pots, "a", 60, NOON), take(&mut pots, "b", 40, NOON)], [Answer::Yes; 2]);
        assert_eq!(full(&mut pots, "c", 1, NOON), Some(Full::Street), "the day is full, and tomorrow there is more");
        let tomorrow = NOON + DAY;
        assert_eq!(take(&mut pots, "a", 50, tomorrow), Answer::Yes);
        for later in [tomorrow, tomorrow + DAY, tomorrow + 300 * DAY] {
            assert_eq!((full(&mut pots, "c", 1, later), take(&mut pots, "c", 1, later)), (Some(Full::Ever), Answer::Spent));
        }
    }

    #[test]
    fn the_public_and_the_judges_never_pay_for_each_other() {
        let mut pots = Pots::default();
        for day in 0..2 {
            for who in ["a", "b", "c"] {
                take(&mut pots, who, 50, NOON + day * DAY);
            }
        }
        let later = NOON + 2 * DAY;
        assert_eq!(full(&mut pots, "a", 1, later), Some(Full::Ever));
        // The same address, with the judge link: an own share of the day, and an own total.
        let judges: Vec<Answer> = (0..6).map(|i| take(&mut pots, &format!("{JUDGE}{}", ["a", "b", "c", "d", "e", "f"][i]), 20, later)).collect();
        assert_eq!(judges, [Answer::Yes, Answer::Yes, Answer::Yes, Answer::Yes, Answer::Spent, Answer::Spent]);
        assert_eq!(full(&mut pots, "judge: a", 1, later), Some(Full::You), "20 a day for one address");
        assert_eq!(full(&mut pots, "judge: g", 11, later + DAY), Some(Full::Ever), "90 in total");
        assert_eq!((pots.public.ever, pots.judges.ever), (150, 80));

        // And the other way round: judges who spend all of theirs take nothing from the public.
        let mut pots = Pots::default();
        for who in 0..5 {
            take(&mut pots, &format!("{JUDGE}{who}"), 18, NOON);
        }
        assert_eq!(full(&mut pots, "judge: g", 1, NOON), Some(Full::Ever));
        assert_eq!((full(&mut pots, "a", 60, NOON), pots.public.ever), (None, 0));
    }

    /// The book of the day forgets a call that ends after midnight. The total must not: that money is gone, or it is free again.
    #[test]
    fn a_call_that_ends_after_midnight_still_counts_in_the_total() {
        let mut pots = Pots::default();
        pots.public.take("a", 50, false, SHARES.public, NOON);
        let day = pots.public.today.day;
        take(&mut pots, "b", 10, NOON + DAY);
        pots.public.settle("a", 50, 5, day);
        assert_eq!((pots.public.ever, pots.public.today.total), (15, 10));
    }

    /// A crowd holds the last money for some seconds. The others must wait a little, and not hear that it is used up for ever.
    #[test]
    fn money_that_others_only_hold_is_busy_and_not_used_up() {
        let mut pot = Pot::default();
        let share = Share { ever: 50, ..SHARES.public };
        assert_eq!(pot.take("a", 40, false, share, NOON), Answer::Yes);
        assert_eq!((pot.take("b", 40, false, share, NOON), pot.full("b", 40, share, NOON)), (Answer::Slow, None));
        pot.settle("a", 40, 5, pot.today.day);
        assert_eq!(pot.take("b", 40, false, share, NOON), Answer::Yes, "it came back");
        pot.settle("b", 40, 40, pot.today.day);
        assert_eq!((pot.take("c", 40, false, share, NOON), pot.full("c", 40, share, NOON)), (Answer::Spent, Some(Full::Ever)));
    }

    /// A deploy in the middle of a day must not give the day's money out a second time.
    #[test]
    fn the_book_that_was_stored_before_the_pots_goes_on() {
        let mut book = Book::default();
        book.take("a", 60, DAILY, NOON);
        let stored = serde_json::to_string(&book).unwrap();
        let mut pots = Pots::from_a_book(serde_json::from_str(&stored).unwrap());
        assert_eq!((pots.public.ever, full(&mut pots, "a", 1, NOON), full(&mut pots, "b", 41, NOON)), (60, Some(Full::You), Some(Full::Street)));
    }
}
