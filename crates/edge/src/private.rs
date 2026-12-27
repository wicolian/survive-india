//! For a listening question both the state and the voice link must also hide their text.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chacha20poly1305::{aead::Aead, KeyInit, XChaCha20Poly1305, XNonce};
use serde::{de::DeserializeOwned, Serialize};
use sha2::{Digest, Sha256};

#[derive(Clone)]
pub(crate) struct Private(XChaCha20Poly1305);

impl Private {
    pub fn new(secret: &str, purpose: &[u8]) -> Self {
        let key = Sha256::new().chain_update(purpose).chain_update(secret).finalize();
        Self(XChaCha20Poly1305::new(&key))
    }

    pub fn close(&self, value: &impl Serialize) -> Option<String> {
        let mut nonce = XNonce::default();
        getrandom::fill(&mut nonce).ok()?;
        let body = serde_json::to_vec(value).ok()?;
        let encrypted = self.0.encrypt(&nonce, body.as_slice()).ok()?;
        Some(URL_SAFE_NO_PAD.encode([nonce.as_slice(), &encrypted].concat()))
    }

    pub fn open<T: DeserializeOwned>(&self, token: &str) -> Option<T> {
        let bytes = URL_SAFE_NO_PAD.decode(token).ok()?;
        let (nonce, encrypted) = bytes.split_at_checked(24)?;
        let body = self.0.decrypt(XNonce::from_slice(nonce), encrypted).ok()?;
        serde_json::from_slice(&body).ok()
    }
}
