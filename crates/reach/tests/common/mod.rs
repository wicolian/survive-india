//! Kept answers of Sarvam, given back without a network.

use reach::Get;
use sarvam::{NetError, Request, Response, Transport};
use serde_json::Value;
use std::cell::{Cell, RefCell};
use std::future::{ready, Future};
use std::rc::Rc;

/// Gives the kept answers back, in the order of the recording.
pub struct Replay {
    pub left: RefCell<Vec<Value>>,
    pub asked: RefCell<Vec<String>>,
    clock: Cell<u64>,
}

impl Replay {
    pub fn of(name: &str) -> Rc<Replay> {
        let file = format!("{}/fixtures/answers/{name}.json", env!("CARGO_MANIFEST_DIR"));
        Replay::with(serde_json::from_slice(&std::fs::read(file).unwrap()).unwrap())
    }

    pub fn with(left: Vec<Value>) -> Rc<Replay> {
        Rc::new(Replay { left: left.into(), asked: RefCell::default(), clock: Cell::new(0) })
    }

    fn answer(&self, url: &str) -> Result<Response, NetError> {
        let path = url.splitn(4, '/').nth(3).unwrap();
        self.asked.borrow_mut().push(path.into());
        if path.ends_with("/status") {
            return Ok(Response::whole(200, r#"{"status":"completed"}"#));
        }
        let mut left = self.left.borrow_mut();
        let at = left.iter().position(|a| a["path"] == path).ok_or(NetError(format!("no kept answer for {path}")))?;
        Ok(Response::whole(200, left.remove(at)["body"].to_string()))
    }

    #[allow(dead_code)] // The street tests count calls, the talk tests do not.
    pub fn asked(&self, what: &str) -> usize {
        self.asked.borrow().iter().filter(|p| p.ends_with(what)).count()
    }
}

impl Transport for Replay {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        self.answer(&r.url)
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        // Time limits never win. Only the short waits between two questions pass.
        let short = ms < 5000;
        self.clock.set(self.clock.get() + if short { ms as u64 } else { 0 });
        async move {
            if short { ready(()).await } else { std::future::pending().await }
        }
    }
    fn now_ms(&self) -> u64 {
        self.clock.get()
    }
}

impl Get for Replay {
    async fn get(&self, url: &str, _: &[(&'static str, String)]) -> Result<Response, NetError> {
        self.answer(url)
    }
}
