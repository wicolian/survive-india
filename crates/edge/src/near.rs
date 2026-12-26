//! The two ways in. The front door is the home of the site and the default. From some cities a voice that goes through it reaches
//! Cloudflare in Los Angeles, so a page may send the voice straight to the address of the Worker when that is faster.
//!
//! The browser sends no cookie there. So the front door gives a pass that says who pays, and only a pass counts there:
//!
//! 1. The page sends a tiny post straight here, and gets a ticket: a sealed note of the address that it comes from.
//! 2. It shows the ticket at the front door, which knows who the visitor is, and gets the pass.
//! 3. Each voice that goes straight shows the pass. It is good for some minutes, and only from the address of the ticket.
//!
//! So both ways are paid from the same pot, under the same name. Never write a ticket or a pass to a log.

use reach::Seal;
use serde::{Deserialize, Serialize};

/// The tiny post. With the header [`FOR`] it is a voice post: one address for all of them, so the browser asks only once if it
/// may send the pass there, and does that before the player speaks.
pub const PATH: &str = "/v1/near";
/// Where the front door gives a pass.
pub const WAY: &str = "/v1/way";
/// The header with the pass.
pub const PASS: &str = "x-way";
/// The header with the path that a post to [`PATH`] is for.
pub const FOR: &str = "x-for";
/// Each answer of ours has it. Without it somebody on the way answered, and the voice never came here.
pub const OURS: &str = "x-survive";

/// Nothing else can be asked for through [`PATH`]. The list in `web/src/net/near.ts` is the same.
const VOICE: [&str; 10] = [
    "/v1/ear", "/v1/say", "/v1/talk", "/v1/talk/turn", "/v1/call", "/v1/phrases", "/api/start", "/api/turn", "/api/drill", "/api/carry-on",
];

const TICKET_MS: u64 = 60_000;
/// Longer than a ride takes to its next line, and short enough that a lost pass is worth little.
pub const PASS_MS: u64 = 10 * 60_000;

/// The path that a request is for.
pub fn meant<'a>(path: &'a str, wanted: Option<&str>) -> &'a str {
    if path != PATH {
        return path;
    }
    VOICE.into_iter().find(|v| Some(*v) == wanted).unwrap_or(path)
}

#[derive(Serialize, Deserialize)]
struct Pass {
    /// Who pays, in the words of the guard: a hash, with the mark of the judges before it.
    who: String,
    /// The address that may use it, as a hash.
    here: String,
}

fn tickets(secret: &str) -> Seal {
    Seal::new(secret, "near ticket")
}

fn passes(secret: &str) -> Seal {
    Seal::new(secret, "near pass")
}

/// `here`: the address that the straight way sees.
pub fn ticket(secret: &str, here: &str, now_ms: u64) -> String {
    tickets(secret).close(&here, now_ms + TICKET_MS)
}

/// At the front door. `who` pays there, so `who` pays on the straight way too.
pub fn pass(secret: &str, ticket: &str, who: &str, now_ms: u64) -> Option<String> {
    let here = tickets(secret).open(ticket, now_ms)?;
    Some(passes(secret).close(&Pass { who: who.into(), here }, now_ms + PASS_MS))
}

/// On the straight way: who pays. `None` when the pass was not made here, is too old, or belongs to another address.
pub fn payer(secret: &str, pass: &str, here: &str, now_ms: u64) -> Option<String> {
    passes(secret).open::<Pass>(pass, now_ms).filter(|p| p.here == here).map(|p| p.who)
}
