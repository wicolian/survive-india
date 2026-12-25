//! What a website must check about a passkey (WebAuthn level 3, sections 7.1 and 7.2). No storage, no clock.
//!
//! The signatures are checked by the RustCrypto crates `p256` and `rsa`. This file only reads the parts and compares them.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ciborium::Value;
use p256::ecdsa::signature::Verifier;
use rsa::BoxedUint;
use serde::Deserialize;
use sha2::{Digest, Sha256};

/// The algorithms we ask for, best first: ES256 and RS256.
pub const ALGORITHMS: [i64; 2] = [-7, -257];
/// The standard's limit for a credential id.
const LONGEST_ID: usize = 1023;

/// The site that a passkey belongs to.
#[derive(Clone, Debug)]
pub struct Site {
    /// The host name, for example `survive-india.kelashik.workers.dev`.
    pub rp_id: String,
    /// The address with its scheme, exactly as the browser writes it.
    pub origin: String,
}

/// The check that did not pass. Its name goes to the caller as `detail`: it tells nothing secret.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Flaw {
    Shape,
    Type,
    Challenge,
    Origin,
    CrossOrigin,
    RpId,
    NotPresent,
    NotVerified,
    Backup,
    Algorithm,
    Key,
    Attestation,
    CredentialId,
    Owner,
    Signature,
    Counter,
}

impl Flaw {
    pub fn name(self) -> &'static str {
        match self {
            Flaw::Shape => "shape",
            Flaw::Type => "type",
            Flaw::Challenge => "challenge",
            Flaw::Origin => "origin",
            Flaw::CrossOrigin => "cross_origin",
            Flaw::RpId => "rp_id",
            Flaw::NotPresent => "user_not_present",
            Flaw::NotVerified => "user_not_verified",
            Flaw::Backup => "backup_flags",
            Flaw::Algorithm => "algorithm",
            Flaw::Key => "public_key",
            Flaw::Attestation => "attestation",
            Flaw::CredentialId => "credential_id",
            Flaw::Owner => "user_handle",
            Flaw::Signature => "signature",
            Flaw::Counter => "counter",
        }
    }
}

type Checked<T> = Result<T, Flaw>;

/// `RegistrationResponseJSON` of the standard.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Registration {
    pub id: String,
    pub raw_id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub response: RegistrationParts,
}

#[derive(Deserialize)]
pub struct RegistrationParts {
    #[serde(rename = "clientDataJSON")]
    pub client_data: String,
    #[serde(rename = "attestationObject")]
    pub attestation_object: String,
    #[serde(default)]
    pub transports: Vec<String>,
}

/// `AuthenticationResponseJSON` of the standard.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignIn {
    pub id: String,
    pub raw_id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub response: SignInParts,
}

#[derive(Deserialize)]
pub struct SignInParts {
    #[serde(rename = "clientDataJSON")]
    pub client_data: String,
    #[serde(rename = "authenticatorData")]
    pub authenticator_data: String,
    pub signature: String,
    #[serde(rename = "userHandle")]
    pub user_handle: Option<String>,
}

/// What we keep of a passkey.
#[derive(Clone, Debug, PartialEq)]
pub struct Passkey {
    /// base64url, as the browser sends it.
    pub id: String,
    /// The public key as the authenticator wrote it (COSE).
    pub key: Vec<u8>,
    pub count: u32,
    /// It can be copied to the person's other devices. This never changes for a passkey.
    pub can_sync: bool,
    pub synced: bool,
}

pub fn b64(bytes: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn unb64(text: &str) -> Checked<Vec<u8>> {
    URL_SAFE_NO_PAD.decode(text).map_err(|_| Flaw::Shape)
}

/// Checks a new passkey. `challenge` is the one that we made for this request.
pub fn register(site: &Site, challenge: &[u8], answer: &Registration) -> Checked<Passkey> {
    same_id(&answer.kind, &answer.id, &answer.raw_id)?;
    let client = unb64(&answer.response.client_data)?;
    check_client(site, "webauthn.create", challenge, &client)?;

    let object = unb64(&answer.response.attestation_object)?;
    let object = Map::read(&mut object.as_slice(), true, ENTRIES)?;
    let auth_bytes = object.bytes("authData").ok_or(Flaw::Shape)?;
    let auth = AuthData::read(auth_bytes)?;
    auth.check(site)?;
    let made = auth.made.as_ref().ok_or(Flaw::Shape)?;
    if made.id.is_empty() || made.id.len() > LONGEST_ID || b64(made.id) != answer.id {
        return Err(Flaw::CredentialId);
    }
    let key = PublicKey::read(made.key)?;

    // We ask for no attestation, so a browser sends "none". It may also leave a "packed" one that the passkey signed itself.
    let statement = object.get("attStmt").and_then(Value::as_map).ok_or(Flaw::Attestation)?;
    match object.get("fmt").and_then(Value::as_text) {
        Some("none") if statement.is_empty() => {}
        Some("packed") => {
            let part = |name: &str| statement.iter().find(|(k, _)| k.as_text() == Some(name)).map(|(_, v)| v);
            let alg = part("alg").and_then(int).ok_or(Flaw::Attestation)?;
            let signature = part("sig").and_then(Value::as_bytes).ok_or(Flaw::Attestation)?;
            if part("x5c").is_some() || alg != key.algorithm() {
                return Err(Flaw::Attestation);
            }
            key.verify(&signed(auth_bytes, &client), signature).map_err(|_| Flaw::Attestation)?;
        }
        _ => return Err(Flaw::Attestation),
    }
    Ok(Passkey { id: answer.id.clone(), key: made.key.to_vec(), count: auth.count, can_sync: auth.can_sync(), synced: auth.synced() })
}

/// Checks a sign-in with a passkey that we know. `owner` is the user handle of the player it belongs to.
/// Gives the passkey back with its new counter.
pub fn sign_in(site: &Site, challenge: &[u8], known: &Passkey, owner: &[u8], answer: &SignIn) -> Checked<Passkey> {
    same_id(&answer.kind, &answer.id, &answer.raw_id)?;
    if answer.id != known.id {
        return Err(Flaw::CredentialId);
    }
    // Nobody typed a name, so the passkey itself must say whose it is.
    let handle = answer.response.user_handle.as_deref().ok_or(Flaw::Owner)?;
    if unb64(handle)? != owner {
        return Err(Flaw::Owner);
    }
    let client = unb64(&answer.response.client_data)?;
    check_client(site, "webauthn.get", challenge, &client)?;
    let auth_bytes = unb64(&answer.response.authenticator_data)?;
    let auth = AuthData::read(&auth_bytes)?;
    auth.check(site)?;
    if auth.can_sync() != known.can_sync {
        return Err(Flaw::Backup);
    }
    let signature = unb64(&answer.response.signature)?;
    PublicKey::read(&known.key)?.verify(&signed(&auth_bytes, &client), &signature)?;
    // Last, so that only the real passkey can reach it. Both 0: this passkey does not count.
    if (auth.count != 0 || known.count != 0) && auth.count <= known.count {
        return Err(Flaw::Counter);
    }
    Ok(Passkey { count: auth.count, synced: auth.synced(), ..known.clone() })
}

/// The challenge that an answer talks about, to find the open request. Nothing is checked yet.
pub fn challenge_in(client_data: &str) -> Checked<Vec<u8>> {
    unb64(&read_client(&unb64(client_data)?)?.challenge)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClientData {
    #[serde(rename = "type")]
    kind: String,
    challenge: String,
    origin: String,
    #[serde(default)]
    cross_origin: bool,
    top_origin: Option<String>,
}

fn read_client(json: &[u8]) -> Checked<ClientData> {
    serde_json::from_slice(json).map_err(|_| Flaw::Shape)
}

fn check_client(site: &Site, kind: &str, challenge: &[u8], json: &[u8]) -> Checked<()> {
    let client = read_client(json)?;
    if client.kind != kind {
        return Err(Flaw::Type);
    }
    if client.challenge != b64(challenge) {
        return Err(Flaw::Challenge);
    }
    if client.origin != site.origin {
        return Err(Flaw::Origin);
    }
    // Our pages are never inside a frame of another site.
    if client.cross_origin || client.top_origin.is_some() {
        return Err(Flaw::CrossOrigin);
    }
    Ok(())
}

fn same_id(kind: &str, id: &str, raw_id: &str) -> Checked<()> {
    if kind != "public-key" {
        return Err(Flaw::Type);
    }
    if id != raw_id {
        return Err(Flaw::CredentialId);
    }
    Ok(())
}

/// The bytes that a passkey signs.
fn signed(auth: &[u8], client: &[u8]) -> Vec<u8> {
    [auth, &Sha256::digest(client)].concat()
}

const PRESENT: u8 = 0x01;
const VERIFIED: u8 = 0x04;
const CAN_SYNC: u8 = 0x08;
const SYNCED: u8 = 0x10;
const HAS_KEY: u8 = 0x40;
const HAS_EXTENSIONS: u8 = 0x80;

struct AuthData<'a> {
    rp_id_hash: &'a [u8],
    flags: u8,
    count: u32,
    made: Option<Made<'a>>,
}

struct Made<'a> {
    id: &'a [u8],
    key: &'a [u8],
}

impl<'a> AuthData<'a> {
    fn read(bytes: &'a [u8]) -> Checked<AuthData<'a>> {
        let mut rest = bytes;
        let rp_id_hash = take(&mut rest, 32)?;
        let flags = take(&mut rest, 1)?[0];
        let count = u32::from_be_bytes(take(&mut rest, 4)?.try_into().map_err(|_| Flaw::Shape)?);
        let made = if flags & HAS_KEY != 0 {
            let _model = take(&mut rest, 16)?;
            let length = take(&mut rest, 2)?;
            let id = take(&mut rest, usize::from(u16::from_be_bytes([length[0], length[1]])))?;
            let start = rest;
            Map::read(&mut rest, false, KEY_ENTRIES)?;
            let key = &start[..start.len() - rest.len()];
            if key.len() > LONGEST_KEY {
                return Err(Flaw::Key);
            }
            Some(Made { id, key })
        } else {
            None
        };
        if flags & HAS_EXTENSIONS != 0 {
            Map::read(&mut rest, false, ENTRIES)?;
        }
        if !rest.is_empty() {
            return Err(Flaw::Shape);
        }
        Ok(AuthData { rp_id_hash, flags, count, made })
    }

    fn check(&self, site: &Site) -> Checked<()> {
        if self.rp_id_hash != &Sha256::digest(&site.rp_id)[..] {
            return Err(Flaw::RpId);
        }
        if self.flags & PRESENT == 0 {
            return Err(Flaw::NotPresent);
        }
        // The passkey is the only proof, so a stolen phone must not be enough: we always ask for the face, finger or PIN.
        if self.flags & VERIFIED == 0 {
            return Err(Flaw::NotVerified);
        }
        if self.synced() && !self.can_sync() {
            return Err(Flaw::Backup);
        }
        Ok(())
    }

    fn can_sync(&self) -> bool {
        self.flags & CAN_SYNC != 0
    }

    fn synced(&self) -> bool {
        self.flags & SYNCED != 0
    }
}

fn take<'a>(rest: &mut &'a [u8], n: usize) -> Checked<&'a [u8]> {
    let (head, tail) = rest.split_at_checked(n).ok_or(Flaw::Shape)?;
    *rest = tail;
    Ok(head)
}

/// A key has 4 or 5 entries, and the longest one that we take (RSA with 4096 bits) is near 530 bytes. We keep it as it
/// came, so a longer one is only a load.
const LONGEST_KEY: usize = 1024;
const KEY_ENTRIES: (usize, Flaw) = (8, Flaw::Key);
/// For the other maps. They are not kept.
const ENTRIES: (usize, Flaw) = (32, Flaw::Shape);

/// A CBOR map with no key twice.
struct Map(Vec<(Value, Value)>);

impl Map {
    /// Reads one map of at most `most` entries and moves `from` behind it. `whole`: nothing may follow.
    fn read(from: &mut &[u8], whole: bool, (most, too_many): (usize, Flaw)) -> Checked<Map> {
        let Ok(Value::Map(pairs)) = ciborium::from_reader::<Value, _>(&mut *from) else {
            return Err(Flaw::Shape);
        };
        // First, because the look for doubles goes through all pairs of entries.
        if pairs.len() > most {
            return Err(too_many);
        }
        let twice = pairs.iter().enumerate().any(|(i, (key, _))| pairs[..i].iter().any(|(k, _)| k == key));
        if twice || (whole && !from.is_empty()) {
            return Err(Flaw::Shape);
        }
        Ok(Map(pairs))
    }

    fn get(&self, key: impl Into<Value>) -> Option<&Value> {
        let key = key.into();
        self.0.iter().find(|(k, _)| *k == key).map(|(_, v)| v)
    }

    fn bytes(&self, key: impl Into<Value>) -> Option<&[u8]> {
        self.get(key).and_then(Value::as_bytes).map(Vec::as_slice)
    }
}

fn int(v: &Value) -> Option<i64> {
    v.as_integer().and_then(|i| i.try_into().ok())
}

enum PublicKey {
    Es256(p256::ecdsa::VerifyingKey),
    Rs256(rsa::PublicKey),
}

impl PublicKey {
    /// Reads a COSE key. The numbers are from RFC 9053 and RFC 8230.
    fn read(cose: &[u8]) -> Checked<PublicKey> {
        let map = Map::read(&mut &cose[..], true, KEY_ENTRIES)?;
        let number = |key: i64| map.get(key).and_then(int);
        match (number(1), number(3)) {
            (Some(2), Some(-7)) => {
                let (Some(1), Some(x), Some(y)) = (number(-1), map.bytes(-2), map.bytes(-3)) else {
                    return Err(Flaw::Key);
                };
                if x.len() != 32 || y.len() != 32 {
                    return Err(Flaw::Key);
                }
                // This refuses a point that is not on the curve.
                let point = [&[4], x, y].concat();
                p256::ecdsa::VerifyingKey::from_sec1_bytes(&point).map(PublicKey::Es256).map_err(|_| Flaw::Key)
            }
            (Some(3), Some(-257)) => {
                let (Some(n), Some(e)) = (map.bytes(-1), map.bytes(-2)) else {
                    return Err(Flaw::Key);
                };
                let number = |b: &[u8]| BoxedUint::from_be_slice_vartime(&b[b.iter().take_while(|x| **x == 0).count()..]);
                if n.len() > 513 || e.len() > 8 {
                    return Err(Flaw::Key);
                }
                let n = number(n);
                if !(2048..=4096).contains(&n.bit_width()) {
                    return Err(Flaw::Key);
                }
                rsa::PublicKey::new(n, number(e)).map(PublicKey::Rs256).map_err(|_| Flaw::Key)
            }
            _ => Err(Flaw::Algorithm),
        }
    }

    fn algorithm(&self) -> i64 {
        match self {
            PublicKey::Es256(_) => -7,
            PublicKey::Rs256(_) => -257,
        }
    }

    fn verify(&self, message: &[u8], signature: &[u8]) -> Checked<()> {
        match self {
            PublicKey::Es256(key) => {
                let signature = p256::ecdsa::Signature::from_der(signature).map_err(|_| Flaw::Signature)?;
                key.verify(message, &signature).map_err(|_| Flaw::Signature)
            }
            PublicKey::Rs256(key) => key.pkcs1v15_verify::<Sha256>(message, signature).map_err(|_| Flaw::Signature),
        }
    }
}
