//! A value that goes to the app and comes back. The app can read it and cannot change it: the deposit of a phone call is
//! decided here, so it must come back as it left.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, KeyInit, Mac};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use sha2::Sha256;

const SIGNATURE: usize = 32;

pub struct Seal {
    mac: Hmac<Sha256>,
}

#[derive(Serialize, Deserialize)]
struct Sealed<V> {
    /// Milliseconds since 1970. After this moment it is not taken back.
    until: u64,
    value: V,
}

impl Seal {
    /// `secret` is any secret of the server. `what` keeps a seal of one kind from being used as another kind.
    pub fn new(secret: &str, what: &str) -> Seal {
        let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("any length is a key");
        mac.update(&(what.len() as u64).to_be_bytes());
        mac.update(what.as_bytes());
        Seal { mac }
    }

    pub fn close<V: Serialize>(&self, value: &V, until: u64) -> String {
        let body = serde_json::to_vec(&Sealed { until, value }).expect("plain fields");
        let mut all = self.mac.clone().chain_update(&body).finalize().into_bytes().to_vec();
        all.extend_from_slice(&body);
        URL_SAFE_NO_PAD.encode(all)
    }

    /// `None` when it was not made here, when somebody changed it, or when it is too old.
    pub fn open<V: DeserializeOwned>(&self, text: &str, now: u64) -> Option<V> {
        let all = URL_SAFE_NO_PAD.decode(text).ok()?;
        let (signature, body) = all.split_at_checked(SIGNATURE)?;
        self.mac.clone().chain_update(body).verify_slice(signature).ok()?;
        let sealed: Sealed<V> = serde_json::from_slice(body).ok()?;
        (now <= sealed.until).then_some(sealed.value)
    }
}
