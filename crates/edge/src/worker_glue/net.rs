use crate::budget::Answer;
use crate::contract::{Fail, Failure};
use futures_util::StreamExt;
use sarvam::{NetError, Request as Out, Response as In, Transport};
use serde_json::json;
use std::future::Future;
use std::time::Duration;
use worker::js_sys::Uint8Array;
use worker::*;

/// The Worker's own way to the internet.
pub struct Net;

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
        init.with_method(Method::Post).with_headers(headers).with_body(Some(Uint8Array::from(out.body.as_slice()).into()));
        let request = Request::new_with_init(&out.url, &init).map_err(fail)?;
        let controller = AbortController::default();
        let signal = controller.signal();
        let mut stop = Stop(Some(controller));
        let mut answer = Fetch::Request(request).send_with_signal(&signal).await.map_err(fail)?;
        stop.0 = None;
        let retry_after = answer.headers().get("retry-after").ok().flatten().and_then(|v| v.parse().ok());
        let status = answer.status_code();
        let body = answer.stream().map_err(fail)?.map(|b| b.map_err(|e| NetError(e.to_string())));
        Ok(In { status, retry_after, body: Box::pin(body) })
    }

    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        Delay::from(Duration::from_millis(ms as u64))
    }

    fn now_ms(&self) -> u64 {
        Date::now().as_millis()
    }
}

/// Money that was taken from the guard for one request.
pub struct Purse {
    guard: Stub,
    address: String,
    taken: u64,
    day: u64,
}

impl Purse {
    /// Takes the worst case before anything is spent. No answer from the guard means no.
    pub async fn open(env: &Env, address: &str, micros: u64) -> std::result::Result<Purse, Failure> {
        let closed = |e: Error| Failure::with(Fail::Budget, format!("the spend guard did not answer: {e}"));
        let guard = env.durable_object("GUARD").and_then(|g| g.get_by_name("one")).map_err(closed)?;
        let ask = json!({"address": address, "micros": micros});
        let (answer, day): (Answer, u64) = post(&guard, "take", &ask).await.map_err(closed)?;
        match answer {
            Answer::Yes => Ok(Purse { guard, address: address.into(), taken: micros, day }),
            Answer::Spent => Err(Fail::Budget.into()),
            Answer::Slow => Err(Fail::Busy.into()),
        }
    }

    /// Gives back what was not used. When this fails, the guard only thinks that we spent more.
    pub fn close(self, spent: u64) -> impl Future<Output = ()> + 'static {
        async move {
            let body = json!({"address": self.address, "taken": self.taken, "spent": spent, "day": self.day});
            if let Err(e) = post::<serde_json::Value>(&self.guard, "settle", &body).await {
                console_error!("the guard did not settle: {e}");
            }
        }
    }
}

async fn post<T: serde::de::DeserializeOwned>(guard: &Stub, what: &str, body: &serde_json::Value) -> Result<T> {
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_body(Some(body.to_string().into()));
    let mut answer = guard.fetch_with_request(Request::new_with_init(&format!("https://guard/{what}"), &init)?).await?;
    if answer.status_code() != 200 {
        return Err(Error::RustError(format!("status {}", answer.status_code())));
    }
    answer.json().await
}
