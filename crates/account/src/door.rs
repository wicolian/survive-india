//! Who the visitor is when a front door of ours stands before the Worker. Then `cf-connecting-ip` is the front door, and all
//! people would share its limits. So the front door names the visitor, and a secret shows that it is the front door.
//! Never write one of the two headers to a log.

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;

const SECRET: &str = "x-front-door-secret";
const VISITOR: &str = "x-visitor-ip";

/// Did this request come through the front door? `ours` is the secret of the Worker. Without one nobody comes through it.
pub fn through(ours: Option<&str>, header: impl Fn(&str) -> Option<String>) -> bool {
    let (Some(ours), Some(sent)) = (ours.filter(|s| !s.is_empty()), header(SECRET)) else { return false };
    let seal = |text: &str| Hmac::<Sha256>::new_from_slice(b"front door").expect("HMAC takes a key of any length").chain_update(text);
    // `verify_slice` takes the same time for every wrong answer.
    seal(ours).verify_slice(&seal(&sent).finalize().into_bytes()).is_ok()
}

/// The address of the visitor. What a visitor writes in these headers without the secret changes nothing.
pub fn visitor(ours: Option<&str>, header: impl Fn(&str) -> Option<String>) -> String {
    let named = header(VISITOR).filter(|ip| ip.parse::<std::net::IpAddr>().is_ok() && through(ours, &header));
    named.or_else(|| header("cf-connecting-ip")).unwrap_or_else(|| "none".into())
}
