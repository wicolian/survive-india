//! Cowork can change a letter when copying a whole signed talk. A short code
//! travels in the fragment and then in a form field. Never log it or the talk.
use super::{hex, Shop};
use crate::private::Private;
use account::{db::Db, sql, worker::d1};
use sha2::{Digest, Sha256};
use worker::{console_error, Date, Env};

const WEEK: u64 = 7 * 86_400_000;
const LIMIT: i64 = 10_000;
const LETTERS: &[u8; 31] = b"23456789abcdefghjkmnpqrstuvwxyz";
const LENGTH: usize = 10;

fn code() -> Option<String> {
    // Ten independent choices from 31 characters, just under 50 bits.
    let mut bytes = [0; 20];
    getrandom::fill(&mut bytes).ok()?;
    let id: String = bytes.into_iter().filter(|b| *b < 248).take(LENGTH).map(|b| LETTERS[b as usize % LETTERS.len()] as char).collect();
    (id.len() == LENGTH).then_some(id)
}

fn hash(id: &str) -> String {
    hex(&Sha256::digest(id.as_bytes()))
}

// A TalkSeal at the start of a talk is signed but still readable. Hide it in D1
// and bind it to the code, so two stored talks cannot be swapped.
fn private(shop: &Shop, id: &str) -> Private {
    Private::new(&shop.key, format!("survive-india practice link {id}").as_bytes())
}

pub(super) async fn save(env: &Env, shop: &Shop, token: &str) -> Option<String> {
    let id = code()?;
    let sealed = private(shop, &id).close(&token)?;
    let expires = (Date::now().as_millis() + WEEK) as i64;
    // Count and insert in one statement. Full table, collision or missing migration:
    // the caller still has the three lines and can offer a wish link.
    let rows = d1(env)
        .ok()?
        .run(vec![sql!(
            "INSERT INTO practice_links (hash, sealed, expires_at)
         SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM practice_links) < ?4 RETURNING hash",
            hash(&id),
            sealed,
            expires,
            LIMIT
        )])
        .await
        .ok()?;
    rows.first()?.first().map(|_| id)
}

/// The first turn also accepts the same short token as the page. Later turns
/// and old links already carry their own seals and need no database read.
pub(super) async fn resolve(env: &Env, shop: &Shop, token: &str) -> Option<String> {
    if token.len() != LENGTH {
        return Some(token.into());
    }
    if !token.bytes().all(|b| LETTERS.contains(&b)) {
        return None;
    }
    let rows = d1(env).ok()?.run(vec![sql!("SELECT sealed, expires_at FROM practice_links WHERE hash = ?1", hash(token))]).await.ok()?;
    let row = rows.first()?.first()?;
    if row.int("expires_at")? <= Date::now().as_millis() as i64 {
        return None;
    }
    private(shop, token).open(&row.text("sealed")?)
}

pub(super) async fn daily(env: &Env) {
    let now = Date::now().as_millis() as i64;
    if let Ok(db) = d1(env) {
        if db.run(vec![sql!("DELETE FROM practice_links WHERE expires_at <= ?1", now)]).await.is_ok() {
            return;
        }
    }
    console_error!("practice links: the clean-up failed");
}
