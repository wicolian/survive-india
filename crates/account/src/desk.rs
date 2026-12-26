//! The front desk: it reads a request, finds out who asks, and sends it to the right place. It knows nothing of Cloudflare.

use crate::db::{Db, Row, Sql};
use crate::passkey::{Flaw, Site};
use crate::sql;
use hmac::{Hmac, KeyInit, Mac};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

const MINUTE: i64 = 60_000;
pub(crate) const HOUR: i64 = 60 * MINUTE;
pub(crate) const DAY: i64 = 24 * HOUR;
/// A session and a guest live this long after the last visit.
const REST: i64 = 30 * DAY;
/// An account signs in again after this, also with a visit every day.
const LONGEST: i64 = 180 * DAY;
/// What a player told us, see `notes.rs`. The privacy page says 90 days.
const KEEP_NOTES: i64 = 90 * DAY;
/// How long a passkey counts as "just used".
const FRESH: i64 = 10 * MINUTE;
/// A larger body is not read.
pub const LARGEST_BODY: usize = 64 * 1024;

/// The browser accepts a `__Host-` cookie only from this host itself, over HTTPS, for all paths.
const SESSION: &str = "__Host-survive";
/// Ties a passkey request to the browser that asked for it.
const ASKER: &str = "__Host-survive-ask";

/// A request, without the parts that we do not use.
#[derive(Clone, Debug, Default)]
pub struct Ask {
    pub method: String,
    pub path: String,
    pub query: Vec<(String, String)>,
    pub origin: Option<String>,
    pub cookies: Option<String>,
    /// From `Desk::seal`, so that no address is stored.
    pub address: Sealed,
    pub body: Vec<u8>,
    /// Milliseconds since 1970.
    pub now: i64,
}

/// Where a request comes from, in names that nobody can turn back into an address.
#[derive(Clone, Debug, Default)]
pub struct Sealed {
    /// An IPv4 address, or an IPv6 /64: one home.
    home: String,
    /// The IPv6 /48 around it. One customer can own all of its 65,536 homes.
    network: Option<String>,
}

/// A network may do as much as this many homes.
const HOMES: i64 = 5;

impl Sealed {
    /// Who is counted for a try from here, the smallest first, when one home may have `most`.
    pub(crate) fn steps(&self, most: i64) -> Vec<(&str, i64)> {
        let network = self.network.as_deref().map(|n| (n, most * HOMES));
        [(self.home.as_str(), most)].into_iter().chain(network).collect()
    }
}

/// The counts that one try goes through, in one window. The last one is for the whole site.
pub(crate) struct Counts {
    /// The name in the table and the most that it may reach.
    steps: Vec<(String, i64)>,
    ends: i64,
}

impl Counts {
    pub(crate) fn new(what: &str, whose: &[(&str, i64)], all: i64, window: i64, now: i64) -> Counts {
        let turn = now / window;
        let steps = whose.iter().chain([&("all", all)]).map(|(who, most)| (format!("{what}:{turn}:{who}"), *most)).collect();
        Counts { steps, ends: (turn + 1) * window }
    }

    /// The first `n` steps for `json_each`: name to limit.
    fn json(&self, n: usize) -> String {
        Value::Object(self.steps[..n].iter().map(|(name, most)| (name.clone(), (*most).into())).collect()).to_string()
    }

    /// All steps, for a statement that looks before it counts.
    pub(crate) fn all(&self) -> String {
        self.json(self.steps.len())
    }

    /// Counts a try, step by step. A step counts only when all steps before it are inside their limits. So the tries
    /// that one home is refused do not use up the count of its network, or of the whole site.
    pub(crate) fn count(&self) -> Vec<Sql> {
        let one = |(i, (name, _)): (usize, &(String, i64))| {
            sql!(
                "INSERT INTO limits (name, hits, ends_at) SELECT ?1, 1, ?2
                 WHERE NOT EXISTS (SELECT 1 FROM json_each(?3) j JOIN limits l ON l.name = j.key WHERE l.hits > j.value)
                 ON CONFLICT (name) DO UPDATE SET hits = hits + 1 RETURNING hits",
                name, self.ends, self.json(i)
            )
        };
        self.steps.iter().enumerate().map(one).collect()
    }

    /// Whether `count` found room. A step that did not count gives no row.
    pub(crate) fn passed(&self, rows: &[Vec<Row>]) -> bool {
        self.steps.iter().zip(rows).all(|((_, most), rows)| rows.first().is_some_and(|r| r.num("hits") <= *most))
    }

    /// Counts what was really made: one more on each step when `made` is the id of a key that exists.
    pub(crate) fn count_key(&self, made: &str) -> Sql {
        sql!(
            "INSERT INTO limits (name, hits, ends_at) SELECT j.key, 1, ?2 FROM json_each(?1) j WHERE EXISTS (SELECT 1 FROM api_keys WHERE id = ?3)
             ON CONFLICT (name) DO UPDATE SET hits = hits + 1",
            self.all(), self.ends, made
        )
    }

    pub(crate) fn refusal(&self, now: i64) -> Refusal {
        Refusal { reason: Reason::Limit, detail: None, retry_after: Some((self.ends - now) / 1000 + 1) }
    }
}

#[derive(Debug)]
pub struct Answer {
    pub status: u16,
    pub body: Value,
    /// Whole `Set-Cookie` lines.
    pub cookies: Vec<String>,
    /// Save it as a file with this name.
    pub file: Option<&'static str>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    Input,
    Session,
    PasskeyNeeded,
    Fresh,
    Origin,
    Challenge,
    Expired,
    Passkey,
    UnknownPasskey,
    Cloned,
    Limit,
    Full,
    NotFound,
    Key,
    Budget,
    Server,
}

impl Reason {
    /// The code, the status, and a sentence that is safe to show.
    fn parts(self) -> (&'static str, u16, &'static str) {
        match self {
            Reason::Input => ("input", 400, "Something in this request is not right."),
            Reason::Session => ("session", 401, "Nobody is signed in here."),
            Reason::PasskeyNeeded => ("passkey_needed", 403, "Save your progress with a passkey first."),
            Reason::Fresh => ("fresh", 403, "Use your passkey once more to do this."),
            Reason::Origin => ("origin", 403, "This request did not come from our page."),
            Reason::Challenge => ("challenge", 400, "This sign-in was used already. Start again."),
            Reason::Expired => ("expired", 400, "This took more than 5 minutes. Start again."),
            Reason::Passkey => ("passkey", 400, "Your device sent an answer that we cannot accept. Try again."),
            Reason::UnknownPasskey => ("unknown_passkey", 404, "We do not know this passkey. Its account was deleted."),
            Reason::Cloned => ("cloned", 403, "This passkey can be a copy, so it does not open the account."),
            Reason::Limit => ("limit", 429, "Too many tries. Wait a little."),
            Reason::Full => ("full", 409, "This list is full. Remove one first."),
            Reason::NotFound => ("not_found", 404, "There is nothing here."),
            Reason::Key => ("key", 401, "This API key does not work. It is wrong, or it was revoked."),
            Reason::Budget => ("budget", 429, "The daily limit of this API key is reached."),
            Reason::Server => ("server", 500, "Something broke on our side. Try again."),
        }
    }
}

#[derive(Debug)]
pub struct Refusal {
    pub reason: Reason,
    /// For a developer. Never for `Server`: that one goes to the log only.
    pub detail: Option<String>,
    pub retry_after: Option<i64>,
}

impl Refusal {
    pub fn with(reason: Reason, detail: impl Into<String>) -> Refusal {
        Refusal { reason, detail: Some(detail.into()), retry_after: None }
    }

    pub fn status(&self) -> u16 {
        self.reason.parts().1
    }

    pub fn body(&self) -> Value {
        let (code, _, message) = self.reason.parts();
        let mut body = json!({ "error": code, "message": message });
        if let Some(seconds) = self.retry_after {
            body["retryAfter"] = seconds.into();
        }
        if let Some(detail) = self.detail.as_ref().filter(|_| self.reason != Reason::Server) {
            body["detail"] = detail.as_str().into();
        }
        body
    }
}

impl From<Reason> for Refusal {
    fn from(reason: Reason) -> Refusal {
        Refusal { reason, detail: None, retry_after: None }
    }
}

impl From<Flaw> for Refusal {
    fn from(flaw: Flaw) -> Refusal {
        match flaw {
            Flaw::Counter => Reason::Cloned.into(),
            flaw => Refusal::with(Reason::Passkey, flaw.name()),
        }
    }
}

/// A database error.
impl From<String> for Refusal {
    fn from(e: String) -> Refusal {
        Refusal::with(Reason::Server, e)
    }
}

pub type Outcome<T = Answer> = Result<T, Refusal>;

/// The person behind the cookie.
#[derive(Clone, Debug)]
pub(crate) struct Here {
    /// The hash of the cookie: the key of the session row.
    pub session: String,
    pub player: String,
    pub name: Option<String>,
    pub since: i64,
    /// A guest is a player without a passkey.
    pub guest: bool,
    proved_at: Option<i64>,
}

impl Here {
    pub fn fresh_until(&self) -> i64 {
        self.proved_at.unwrap_or(0) + FRESH
    }

    pub fn needs_account(&self) -> Outcome<()> {
        if self.guest { Err(Reason::PasskeyNeeded.into()) } else { Ok(()) }
    }

    /// For steps that a stolen session must not be able to do. A guest has nothing to prove.
    pub fn needs_proof(&self, now: i64) -> Outcome<()> {
        if self.guest || now < self.fresh_until() { Ok(()) } else { Err(Reason::Fresh.into()) }
    }
}

/// Daily limits for developer keys, in micros.
#[derive(Clone, Copy, Debug)]
pub struct Caps {
    pub account: i64,
    pub all_keys: i64,
}

pub struct Desk<D> {
    pub(crate) db: D,
    pub(crate) site: Site,
    pub(crate) caps: Caps,
    secret: Vec<u8>,
}

impl<D: Db> Desk<D> {
    pub fn new(db: D, site: Site, secret: &[u8], caps: Caps) -> Desk<D> {
        Desk { db, site, secret: secret.to_vec(), caps }
    }

    /// Whether a path belongs to this crate.
    pub fn is_mine(path: &str) -> bool {
        ["/v1/account", "/v1/keys", "/v1/usage"].iter().any(|p| path.strip_prefix(p).is_some_and(|rest| rest.is_empty() || rest.starts_with('/')))
    }

    /// A name for an address that nobody can turn back. IPv6 homes own a /64, so that is one address.
    pub fn seal(&self, ip: &str) -> Sealed {
        let (home, network) = match ip.parse::<std::net::IpAddr>() {
            Ok(std::net::IpAddr::V6(v6)) => match v6.to_ipv4_mapped() {
                Some(v4) => (v4.to_string(), None),
                None => (format!("{:x?}", &v6.segments()[..4]), Some(format!("{:x?}", &v6.segments()[..3]))),
            },
            _ => (ip.to_string(), None),
        };
        let name = |text: String| {
            let mut mac = Hmac::<Sha256>::new_from_slice(&self.secret).expect("HMAC takes a key of any length");
            mac.update(text.as_bytes());
            hex(&mac.finalize().into_bytes()[..16])
        };
        Sealed { home: name(home), network: network.map(name) }
    }

    pub async fn answer(&self, ask: &Ask) -> Outcome {
        let change = ask.method != "GET";
        // Browsers send Origin with each request that is not a GET, and a page cannot set it.
        if change && ask.origin.as_deref() != Some(&self.site.origin) {
            return Err(Reason::Origin.into());
        }
        let path = ask.path.strip_prefix("/v1/").unwrap_or_default();
        match (ask.method.as_str(), path) {
            ("GET", "account") => self.me(ask).await,
            ("POST", "account/guest") => self.guest(ask).await,
            ("PATCH", "account") => self.rename(ask).await,
            ("DELETE", "account") => self.delete(ask).await,
            ("GET", "account/export") => self.export(ask).await,
            ("POST", "account/passkeys/begin") => self.create_begin(ask).await,
            ("POST", "account/passkeys/finish") => self.create_finish(ask).await,
            ("DELETE", p) if p.starts_with("account/passkeys/") => self.remove_passkey(ask, &p["account/passkeys/".len()..]).await,
            ("POST", "account/signin/begin") => self.sign_in_begin(ask).await,
            ("POST", "account/signin/finish") => self.sign_in_finish(ask).await,
            ("POST", "account/signout") => self.sign_out(ask).await,
            ("GET", "account/progress") => self.progress(ask).await,
            ("POST", "account/plays") => self.add_play(ask).await,
            ("GET", "account/slips/due") => self.due(ask).await,
            ("POST", "account/slips/later") => self.later(ask).await,
            ("POST", "account/slips/practise") => self.practise(ask).await,
            ("GET", "account/slips") => self.slips(ask).await,
            ("POST", "account/slips") => self.add_slips(ask).await,
            ("POST", "account/slips/forget") => self.forget_slip(ask).await,
            ("POST", "account/note") => self.add_note(ask).await,
            ("GET", "keys") => self.keys(ask).await,
            ("POST", "keys") => self.make_key(ask).await,
            ("DELETE", "keys") => self.revoke_all_keys(ask).await,
            ("DELETE", p) if p.starts_with("keys/") => self.revoke_key(ask, &p["keys/".len()..]).await,
            ("GET", "usage") => self.usage(ask).await,
            _ => Err(Refusal::with(Reason::NotFound, "no such path")),
        }
    }

    /// Who asks, if the cookie is good.
    pub(crate) async fn who(&self, ask: &Ask) -> Outcome<Option<Here>> {
        let Some(token) = cookie(ask, SESSION) else { return Ok(None) };
        let session = hash(token.as_bytes());
        let rows = self
            .db
            .run(vec![sql!(
                "SELECT p.id, p.name, p.made_at, p.saved_at, s.seen_at, s.proved_at FROM sessions s JOIN players p ON p.id = s.player
                 WHERE s.hash = ?1 AND s.seen_at > ?2 AND (p.saved_at IS NULL OR s.made_at > ?3)",
                &session, ask.now - REST, ask.now - LONGEST
            )])
            .await?;
        let Some(row) = rows[0].first() else { return Ok(None) };
        // Once a day is enough to know that somebody still comes.
        if row.num("seen_at") < ask.now - DAY {
            self.db
                .run(vec![
                    sql!("UPDATE sessions SET seen_at = ?1 WHERE hash = ?2", ask.now, &session),
                    sql!("UPDATE players SET seen_at = ?1 WHERE id = ?2", ask.now, row.str("id")),
                ])
                .await?;
        }
        Ok(Some(Here {
            session,
            player: row.str("id"),
            name: row.text("name"),
            since: row.num("made_at"),
            guest: row.int("saved_at").is_none(),
            proved_at: row.int("proved_at"),
        }))
    }

    pub(crate) async fn need(&self, ask: &Ask) -> Outcome<Here> {
        self.who(ask).await?.ok_or_else(|| Reason::Session.into())
    }

    /// Counts a try. `most` is for one address and `all` for the whole site, in one window.
    pub(crate) async fn limit(&self, what: &str, from: &Sealed, (most, all): (i64, i64), window: i64, now: i64) -> Outcome<()> {
        let counts = Counts::new(what, &from.steps(most), all, window, now);
        let rows = self.db.run(counts.count()).await?;
        if counts.passed(&rows) { Ok(()) } else { Err(counts.refusal(now)) }
    }

    /// Removes what is over. It runs with each request that adds a guest, a challenge or a note, a part at a time.
    pub(crate) fn sweep(&self, now: i64) -> Vec<Sql> {
        vec![
            sql!("DELETE FROM challenges WHERE ends_at < ?1", now),
            sql!("DELETE FROM limits WHERE ends_at < ?1", now),
            sql!("DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions WHERE seen_at < ?1 LIMIT 50)", now - REST),
            sql!("DELETE FROM players WHERE id IN (SELECT id FROM players WHERE saved_at IS NULL AND seen_at < ?1 LIMIT 50)", now - REST),
            sql!("DELETE FROM key_totals WHERE day < ?1", crate::day::day(now) - 1),
            sql!("DELETE FROM notes WHERE at < ?1", now - KEEP_NOTES),
        ]
    }
}

impl Answer {
    pub fn json(body: Value) -> Answer {
        Answer { status: 200, body, cookies: vec![], file: None }
    }

    pub(crate) fn cookie(mut self, line: String) -> Answer {
        self.cookies.push(line);
        self
    }
}

/// The cookie that keeps a session. The page's own scripts cannot read it.
pub(crate) fn session_cookie(token: &str) -> String {
    format!("{SESSION}={token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age={}", REST / 1000)
}

pub(crate) fn no_session_cookie() -> String {
    format!("{SESSION}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0")
}

pub(crate) fn asker_cookie(token: &str) -> String {
    format!("{ASKER}={token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=600")
}

/// The hash of the cookie of the browser that asked for a challenge.
pub(crate) fn asker(ask: &Ask) -> Option<String> {
    cookie(ask, ASKER).map(|t| hash(t.as_bytes()))
}

fn cookie<'a>(ask: &'a Ask, name: &str) -> Option<&'a str> {
    let all = ask.cookies.as_deref()?;
    all.split(';').filter_map(|c| c.trim().split_once('=')).find(|(n, v)| *n == name && !v.is_empty()).map(|(_, v)| v)
}

pub(crate) fn read<T: DeserializeOwned>(ask: &Ask) -> Outcome<T> {
    serde_json::from_slice(&ask.body).map_err(|e| Refusal::with(Reason::Input, e.to_string()))
}

/// The same for a body that may be left out.
pub(crate) fn read_or_default<T: DeserializeOwned + Default>(ask: &Ask) -> Outcome<T> {
    if ask.body.is_empty() { Ok(T::default()) } else { read(ask) }
}

/// One line of text from a person or from the app: no control signs, and none of the signs that turn the text around.
pub(crate) fn line(field: &str, text: &str, most: usize) -> Outcome<String> {
    let text = text.trim();
    let bad = |c: char| c.is_control() || matches!(c, '\u{2028}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{feff}');
    let length = text.chars().count();
    if length == 0 || length > most || text.chars().any(bad) {
        return Err(Refusal::with(Reason::Input, format!("{field}: 1 to {most} characters in one line")));
    }
    Ok(text.into())
}

/// 32 random bytes, base64url. The caller sends it out and stores only its hash.
pub(crate) fn token() -> Outcome<String> {
    Ok(crate::passkey::b64(&random::<32>()?))
}

pub(crate) fn random<const N: usize>() -> Outcome<[u8; N]> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(|e| Refusal::with(Reason::Server, e.to_string()))?;
    Ok(bytes)
}

/// SHA-256. Enough for what we store, because each value is long and random: there is nothing to guess.
pub(crate) fn hash(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}

pub(crate) fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
