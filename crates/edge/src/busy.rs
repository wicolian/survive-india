//! One turn of a ride at a time. The work of a turn is done in the Worker, next to Sarvam, and the object of the ride only keeps
//! the ride. So the object must remember that somebody is at work.

/// Longer than any turn takes. A Worker that died never says that it is done, and the ride must go on.
const LONGEST_TURN_MS: u64 = 45_000;

#[derive(Debug, Default)]
pub struct Busy {
    /// Zero: nobody is at work.
    ticket: u64,
    last: u64,
    until: u64,
}

impl Busy {
    /// The ticket of this turn. `None`: another turn is not done yet.
    pub fn enter(&mut self, now_ms: u64) -> Option<u64> {
        if self.ticket != 0 && now_ms < self.until {
            return None;
        }
        // Later than each ticket before it, also when the object was opened again in between.
        self.last = now_ms.max(self.last + 1);
        (self.ticket, self.until) = (self.last, now_ms + LONGEST_TURN_MS);
        Some(self.ticket)
    }

    /// The turn is done. False when it took so long that its place was given to another one: then it may change nothing.
    pub fn leave(&mut self, ticket: u64) -> bool {
        let mine = ticket != 0 && self.ticket == ticket;
        if mine {
            self.ticket = 0;
        }
        mine
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_turn_that_came_too_late_cannot_write_over_the_next_one() {
        let mut b = Busy::default();
        let first = b.enter(1_000).unwrap();
        assert_eq!(b.enter(1_000 + LONGEST_TURN_MS - 1), None, "two turns at once");
        let second = b.enter(1_000 + LONGEST_TURN_MS).expect("the first Worker died");
        assert!(!b.leave(first));
        assert!(b.leave(second));
        assert!(!b.leave(second), "only once");
        assert!(b.enter(1_000).is_some());
    }
}
