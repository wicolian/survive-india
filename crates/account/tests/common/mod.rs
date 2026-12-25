//! A passkey in software: it makes a key, builds the bytes that an authenticator builds, and signs them.
//! Each public field is something that a test can set wrong.
#![allow(dead_code)]

pub mod street;

use account::passkey::b64;
use ciborium::cbor;
use p256::ecdsa::signature::Signer;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

pub const RP: &str = "street.example";
pub const ORIGIN: &str = "https://street.example";

pub const PRESENT: u8 = 0x01;
pub const VERIFIED: u8 = 0x04;
pub const CAN_SYNC: u8 = 0x08;
pub const SYNCED: u8 = 0x10;

pub enum Secret {
    Es256(p256::ecdsa::SigningKey),
    Rs256(Box<rsa::PrivateKey>),
}

pub struct Device {
    pub secret: Secret,
    pub id: Vec<u8>,
    /// The user handle that the website gave.
    pub user: Vec<u8>,
    pub rp_id: String,
    pub origin: String,
    pub flags: u8,
    pub count: u32,
}

impl Device {
    /// `seed` picks the key and the id, so a test with two devices uses two seeds.
    pub fn es256(seed: u8) -> Device {
        Device::with(Secret::Es256(p256::ecdsa::SigningKey::from_slice(&[seed; 32]).unwrap()), seed)
    }

    pub fn rs256(seed: u8) -> Device {
        let key = <rsa::PrivateKey as p256::elliptic_curve::Generate>::generate();
        Device::with(Secret::Rs256(Box::new(key)), seed)
    }

    fn with(secret: Secret, seed: u8) -> Device {
        Device {
            secret,
            id: vec![seed; 20],
            user: vec![seed; 16],
            rp_id: RP.into(),
            origin: ORIGIN.into(),
            flags: PRESENT | VERIFIED | CAN_SYNC | SYNCED,
            count: 0,
        }
    }

    fn cose(&self) -> Vec<u8> {
        let bytes = |b: &[u8]| ciborium::Value::Bytes(b.to_vec());
        let map = match &self.secret {
            Secret::Es256(key) => {
                let point = key.verifying_key().to_sec1_point(false);
                cbor!({ 1 => 2, 3 => -7, -1 => 1, -2 => bytes(point.x().unwrap()), -3 => bytes(point.y().unwrap()) })
            }
            Secret::Rs256(key) => {
                use rsa::traits::PublicKeyParts;
                let n = key.n().as_ref().to_be_bytes_trimmed_vartime();
                cbor!({ 1 => 3, 3 => -257, -1 => bytes(&n), -2 => bytes(&[1, 0, 1]) })
            }
        };
        encode(&map.unwrap())
    }

    pub fn sign(&self, message: &[u8]) -> Vec<u8> {
        match &self.secret {
            Secret::Es256(key) => {
                let signature: p256::ecdsa::Signature = key.sign(message);
                signature.to_der().as_bytes().to_vec()
            }
            Secret::Rs256(key) => key.pkcs1v15_sign::<Sha256>(message).unwrap(),
        }
    }

    fn auth_data(&self, more_flags: u8) -> Vec<u8> {
        let mut out = Sha256::digest(&self.rp_id).to_vec();
        out.push(self.flags | more_flags);
        out.extend(self.count.to_be_bytes());
        out
    }

    fn client(&self, kind: &str, challenge: &str) -> Vec<u8> {
        json!({ "type": kind, "challenge": challenge, "origin": self.origin, "crossOrigin": false }).to_string().into_bytes()
    }

    /// The answer of the browser after `navigator.credentials.create`. `challenge` is base64url, as the website sent it.
    pub fn create(&self, challenge: &str) -> Value {
        let mut auth = self.auth_data(0x40);
        auth.extend([0; 16]);
        auth.extend((self.id.len() as u16).to_be_bytes());
        auth.extend(&self.id);
        auth.extend(self.cose());
        self.create_from(challenge, auth)
    }

    /// The same with authenticator data that the test made.
    pub fn create_from(&self, challenge: &str, auth: Vec<u8>) -> Value {
        let object = cbor!({ "fmt" => "none", "attStmt" => {}, "authData" => ciborium::Value::Bytes(auth) }).unwrap();
        json!({
            "id": b64(&self.id), "rawId": b64(&self.id), "type": "public-key", "clientExtensionResults": {},
            "response": {
                "clientDataJSON": b64(&self.client("webauthn.create", challenge)),
                "attestationObject": b64(&encode(&object)),
                "transports": ["internal", "hybrid"],
            },
        })
    }

    /// The answer of the browser after `navigator.credentials.get`.
    pub fn get(&self, challenge: &str) -> Value {
        self.get_as("webauthn.get", challenge)
    }

    pub fn get_as(&self, kind: &str, challenge: &str) -> Value {
        let (auth, client) = (self.auth_data(0), self.client(kind, challenge));
        let signature = self.sign(&[&auth[..], &Sha256::digest(&client)].concat());
        json!({
            "id": b64(&self.id), "rawId": b64(&self.id), "type": "public-key", "clientExtensionResults": {},
            "response": {
                "clientDataJSON": b64(&client),
                "authenticatorData": b64(&auth),
                "signature": b64(&signature),
                "userHandle": b64(&self.user),
            },
        })
    }
}

pub fn encode(value: &ciborium::Value) -> Vec<u8> {
    let mut out = vec![];
    ciborium::into_writer(value, &mut out).unwrap();
    out
}
