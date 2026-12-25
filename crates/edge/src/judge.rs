//! The judge link, `/judge/<code>`. The code is a secret of the Worker. The right one gives a cookie that is signed with it,
//! and then the pot of the judges pays: see [`crate::pots`]. A new code makes every old cookie void.
//! Never write a code or a cookie to a log.

use reach::Seal;

pub const PATH: &str = "/judge/";
/// The browser takes a `__Host-` cookie only from this host itself, over HTTPS, for all paths.
const COOKIE: &str = "__Host-judge";
/// A shorter code could be guessed, so it opens nothing.
pub const SHORTEST_CODE: usize = 16;
const DAYS: u64 = 60;

fn seal(code: &str) -> Seal {
    Seal::new(code, "judge link")
}

fn holds(ours: Option<&str>, cookie: &str, now_ms: u64) -> bool {
    ours.filter(|code| code.len() >= SHORTEST_CODE).is_some_and(|code| seal(code).open::<bool>(cookie, now_ms) == Some(true))
}

/// The `Set-Cookie` line for the code of a link. `None` when it is not our code.
///
/// The cookie is made with the code that came, and then checked with ours. That check takes the same time for each wrong code.
pub fn ticket(ours: Option<&str>, code: &str, now_ms: u64) -> Option<String> {
    let cookie = seal(code).close(&true, now_ms + DAYS * 86_400_000);
    // Strict: a page of somebody else cannot spend the money of a judge who looks at it.
    let line = format!("{COOKIE}={cookie}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={}", DAYS * 86_400);
    holds(ours, &cookie, now_ms).then_some(line)
}

/// Did this browser open the judge link? `cookies` is the `cookie` header.
pub fn is_judge(ours: Option<&str>, cookies: Option<&str>, now_ms: u64) -> bool {
    let all = cookies.unwrap_or_default().split(';').filter_map(|c| c.trim().split_once('='));
    all.filter(|(name, _)| *name == COOKIE).any(|(_, cookie)| holds(ours, cookie, now_ms))
}
