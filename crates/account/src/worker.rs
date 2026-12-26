//! The desk on Cloudflare: D1, vars and requests. The only file that knows about Workers.

use crate::db::{Db, Row, Sql, Val};
use crate::desk::{Answer, Ask, Caps, Desk, Outcome, Reason, Refusal, Sealed, LARGEST_BODY};
use crate::passkey::Site;
use crate::{door, Pass};
use futures_util::StreamExt;
use ::worker::wasm_bindgen::JsValue;
use ::worker::{console_error, D1Database, Date, Env, Headers, Method, Request, Response, Result};

pub struct D1(D1Database);

impl Db for D1 {
    async fn run(&self, batch: Vec<Sql>) -> std::result::Result<Vec<Vec<Row>>, String> {
        let mut statements = Vec::with_capacity(batch.len());
        for Sql(text, values) in &batch {
            let values: Vec<JsValue> = values
                .iter()
                .map(|v| match v {
                    Val::Null => JsValue::NULL,
                    // D1 takes no BigInt. Every number here is far below 2^53.
                    Val::Int(n) => JsValue::from_f64(*n as f64),
                    Val::Real(f) => JsValue::from_f64(*f),
                    Val::Text(s) => JsValue::from_str(s),
                })
                .collect();
            statements.push(self.0.prepare(*text).bind(&values).map_err(|e| e.to_string())?);
        }
        let results = self.0.batch(statements).await.map_err(|e| e.to_string())?;
        results.iter().map(|r| r.results::<Row>().map_err(|e| e.to_string())).collect()
    }
}

/// The database, for the parts that need nothing else of the desk.
pub fn d1(env: &Env) -> Outcome<D1> {
    env.d1("ACCOUNT_DB").map(D1).map_err(|e| Refusal::with(Reason::Server, format!("ACCOUNT_DB: {e}")))
}

/// Opens the desk with the bindings of the README. When one is missing, every call is refused.
fn desk(env: &Env) -> Outcome<Desk<D1>> {
    let missing = |name: &str| Refusal::with(Reason::Server, format!("{name} is not set"));
    let var = |name: &str| env.var(name).map(|v| v.to_string()).ok().filter(|v| !v.is_empty());
    let site = Site { rp_id: var("RP_ID").ok_or_else(|| missing("RP_ID"))?, origin: var("ORIGIN").ok_or_else(|| missing("ORIGIN"))? };
    if !fits(&site) {
        return Err(Refusal::with(Reason::Server, "ORIGIN must be https:// and RP_ID"));
    }
    let secret = env.secret("ACCOUNT_SECRET").map(|s| s.to_string()).ok().filter(|s| s.len() >= 32).ok_or_else(|| missing("ACCOUNT_SECRET (32 characters or more)"))?;
    let rupees = |name: &str, otherwise: i64| match var(name) {
        None => Ok(otherwise * 1_000_000),
        Some(v) => v.parse::<u32>().map(|r| i64::from(r) * 1_000_000).map_err(|_| Refusal::with(Reason::Server, format!("{name} is not a number"))),
    };
    let caps = Caps { account: rupees("ACCOUNT_DAILY_RUPEES", 20)?, all_keys: rupees("KEYS_DAILY_RUPEES", 40)? };
    Ok(Desk::new(d1(env)?, site, secret.as_bytes(), caps))
}

/// Plain HTTP only on a developer's own machine.
fn fits(site: &Site) -> bool {
    site.origin == format!("https://{}", site.rp_id)
        || (site.rp_id == "localhost" && site.origin.strip_prefix("http://localhost:").is_some_and(|port| port.parse::<u16>().is_ok()))
}

/// The secret of the front door, when this Worker has one.
fn front_door(env: &Env) -> Option<String> {
    env.secret("FRONT_DOOR_SECRET").ok().map(|s| s.to_string()).filter(|s| !s.is_empty())
}

/// The address of the visitor, for every limit that counts people.
pub fn visitor(req: &Request, env: &Env) -> String {
    door::visitor(front_door(env).as_deref(), |name| req.headers().get(name).ok().flatten())
}

/// True when this Worker has a front door and the request came past it.
pub fn round_the_front_door(req: &Request, env: &Env) -> bool {
    front_door(env).is_some() && !through_the_front_door(req, env)
}

pub fn through_the_front_door(req: &Request, env: &Env) -> bool {
    door::through(front_door(env).as_deref(), |name| req.headers().get(name).ok().flatten())
}

pub fn is_mine(path: &str) -> bool {
    Desk::<D1>::is_mine(path)
}

/// Answers a request for one of our paths. Do not add CORS headers to it.
pub async fn answer(req: Request, env: &Env, enrich: impl FnOnce(&mut Answer)) -> Result<Response> {
    let outcome = async {
        let desk = desk(env)?;
        let address = desk.seal(&visitor(&req, env));
        let ask = read(req, address).await?;
        desk.answer(&ask).await
    };
    match outcome.await {
        Ok(mut answer) => {
            enrich(&mut answer);
            write(answer)
        }
        Err(refusal) => refuse(&refusal),
    }
}

async fn read(mut req: Request, address: Sealed) -> Outcome<Ask> {
    let broken = |e: ::worker::Error| Refusal::with(Reason::Input, e.to_string());
    let headers = req.headers().clone();
    let header = |name: &str| headers.get(name).ok().flatten();
    let url = req.url().map_err(broken)?;
    let mut body = vec![];
    if !matches!(req.method(), Method::Get | Method::Head) {
        // Read piece by piece: the length in the header can be missing or wrong.
        if let Ok(mut stream) = req.stream() {
            while let Some(piece) = stream.next().await {
                body.extend(piece.map_err(broken)?);
                if body.len() > LARGEST_BODY {
                    return Err(Refusal::with(Reason::Input, "the body is too large"));
                }
            }
        }
    }
    Ok(Ask {
        method: req.method().to_string(),
        path: url.path().to_string(),
        query: url.query_pairs().map(|(n, v)| (n.into_owned(), v.into_owned())).collect(),
        origin: header("origin"),
        cookies: header("cookie"),
        address,
        body,
        now: Date::now().as_millis() as i64,
    })
}

fn write(answer: Answer) -> Result<Response> {
    let headers = Headers::new();
    headers.set("content-type", "application/json")?;
    headers.set("cache-control", "no-store")?;
    headers.set("x-content-type-options", "nosniff")?;
    for line in &answer.cookies {
        headers.append("set-cookie", line)?;
    }
    if let Some(name) = answer.file {
        headers.set("content-disposition", &format!("attachment; filename=\"{name}\""))?;
    }
    Ok(Response::ok(answer.body.to_string())?.with_status(answer.status).with_headers(headers))
}

/// The response for a refusal. The cause of a `server` error goes to the log and not to the caller.
pub fn refuse(refusal: &Refusal) -> Result<Response> {
    if refusal.reason == Reason::Server {
        console_error!("account: {}", refusal.detail.as_deref().unwrap_or("no detail"));
    }
    let answer = write(Answer { status: refusal.status(), body: refusal.body(), cookies: vec![], file: None })?;
    if let Some(seconds) = refusal.retry_after {
        answer.headers().set("retry-after", &seconds.to_string())?;
    }
    Ok(answer)
}

/// The right to make one call to `/v1/ear` with a key.
#[must_use]
pub struct EarPass {
    desk: Desk<D1>,
    pass: Pass,
}

/// For `POST /v1/ear`, before the body is read. `worst` is the most that the call can cost, in micros (millionths of a rupee).
///
/// `Ok(None)`: the request has no key. `Err`: send this refusal, with `refuse`. Without the database no key works.
pub async fn open_ear(req: &Request, env: &Env, worst: u64) -> Outcome<Option<EarPass>> {
    let Some(header) = req.headers().get("authorization").ok().flatten() else { return Ok(None) };
    let secret = header.split_once(' ').filter(|(kind, _)| kind.eq_ignore_ascii_case("bearer")).map(|(_, s)| s.trim());
    let secret = secret.ok_or_else(|| Refusal::with(Reason::Key, "send Authorization: Bearer si_ear_..."))?;
    let desk = desk(env)?;
    let pass = desk.open(secret, i64::try_from(worst).unwrap_or(i64::MAX / 4), Date::now().as_millis() as i64).await?;
    Ok(Some(EarPass { desk, pass }))
}

impl EarPass {
    /// A name for the spend guard, in the place of an address.
    pub fn who(&self) -> String {
        format!("key:{}", self.pass.key)
    }

    /// After the call, also when it failed (then 0 and 0). An error here is only logged: the money then stays taken until
    /// midnight, so a limit can be too strict but never too loose.
    pub async fn close(self, seconds: f64, micros: u64) {
        let ms = (seconds.clamp(0.0, 3600.0) * 1000.0).round() as i64;
        if let Err(e) = self.desk.close(self.pass, ms, i64::try_from(micros).unwrap_or(i64::MAX / 4)).await {
            console_error!("account: a key was not settled: {}", e.detail.unwrap_or_default());
        }
    }
}
