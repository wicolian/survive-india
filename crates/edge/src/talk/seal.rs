//! The old seal keeps a talk from being changed and leaves it readable. While a listening question is open the talk also
//! holds the answer, so then nobody can read it. Kept cards still open.
use super::OwnTalk;
use crate::contract::{Fail, Failure};
use crate::private::Private;
use reach::Seal;

pub struct TalkSeal {
    old: Seal,
    private: Private,
}

impl TalkSeal {
    pub fn new(secret: &str) -> Self {
        Self { old: Seal::new(secret, "own talk"), private: Private::new(secret, b"survive-india own talk v2") }
    }

    pub fn close(&self, own: &OwnTalk, until: u64) -> Result<String, Failure> {
        if own.ending.is_none() {
            return Ok(self.old.close(own, until));
        }
        self.private.close(&(until, own)).ok_or(Fail::Server.into())
    }

    pub fn open(&self, token: &str, now: u64) -> Option<OwnTalk> {
        if let Some((until, own)) = self.private.open::<(u64, OwnTalk)>(token) {
            return (now <= until).then_some(own);
        }
        self.old.open::<OwnTalk>(token, now).filter(|own| own.ending.is_none())
    }
}
