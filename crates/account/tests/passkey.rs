//! The checks of a passkey, one by one. The first two tests use the vectors that the W3C prints in the standard.

mod common;

use account::passkey::{b64, register, sign_in, unb64, Flaw, Passkey, Site};
use common::*;
use serde_json::{json, Value};

const CHALLENGE: &[u8] = &[7; 32];

fn site() -> Site {
    Site { rp_id: RP.into(), origin: ORIGIN.into() }
}

fn create(answer: Value) -> Result<Passkey, Flaw> {
    register(&site(), CHALLENGE, &serde_json::from_value(answer).unwrap())
}

fn get(known: &Passkey, owner: &Device, answer: Value) -> Result<Passkey, Flaw> {
    sign_in(&site(), CHALLENGE, known, &owner.user, &serde_json::from_value(answer).unwrap())
}

fn hex(text: &Value) -> Vec<u8> {
    let text = text.as_str().unwrap();
    (0..text.len()).step_by(2).map(|i| u8::from_str_radix(&text[i..i + 2], 16).unwrap()).collect()
}

fn w3c(name: &str) -> (Site, Value) {
    let all: Value = serde_json::from_str(include_str!("w3c.json")).unwrap();
    (Site { rp_id: "example.org".into(), origin: "https://example.org".into() }, all[name].clone())
}

fn w3c_create(v: &Value) -> account::passkey::Registration {
    let id = b64(&hex(&v["id"]));
    serde_json::from_value(json!({
        "id": id, "rawId": id, "type": "public-key",
        "response": { "clientDataJSON": b64(&hex(&v["client"])), "attestationObject": b64(&hex(&v["object"])) },
    }))
    .unwrap()
}

#[test]
fn w3c_vector_for_a_new_passkey() {
    let (site, v) = w3c("self_attestation");
    let made = register(&site, &hex(&v["challenge"]), &w3c_create(&v)).unwrap();
    assert_eq!((made.count, made.can_sync, made.synced), (0, true, true));

    // Its statement is signed by the passkey itself. One changed bit of that signature must not pass.
    let mut broken = v.clone();
    let object = v["object"].as_str().unwrap();
    broken["object"] = object.replacen("30440220067a", "30440220067b", 1).into();
    assert_eq!(register(&site, &hex(&v["challenge"]), &w3c_create(&broken)), Err(Flaw::Attestation));

    let (site, v) = w3c("cross_origin");
    assert_eq!(register(&site, &hex(&v["challenge"]), &w3c_create(&v)), Err(Flaw::CrossOrigin));
}

#[test]
fn w3c_vector_for_a_sign_in() {
    let (site, v) = w3c("es256");
    let object = hex(&v["object"]);
    let id = hex(&v["id"]);
    // The public key is the tail of the vector's authenticator data, right after the credential id.
    let at = object.windows(id.len()).position(|w| w == id).unwrap() + id.len();
    let known = Passkey { id: b64(&id), key: object[at..].to_vec(), count: 0, can_sync: true, synced: false };
    let answer = |signature: &[u8]| {
        serde_json::from_value(json!({
            "id": b64(&id), "rawId": b64(&id), "type": "public-key",
            "response": {
                "clientDataJSON": b64(&hex(&v["client2"])), "authenticatorData": b64(&hex(&v["auth"])),
                "signature": b64(signature), "userHandle": b64(b"owner"),
            },
        }))
        .unwrap()
    };
    let signature = hex(&v["signature"]);
    assert!(sign_in(&site, &hex(&v["challenge2"]), &known, b"owner", &answer(&signature)).is_ok());
    let mut changed = signature.clone();
    *changed.last_mut().unwrap() ^= 1;
    assert_eq!(sign_in(&site, &hex(&v["challenge2"]), &known, b"owner", &answer(&changed)), Err(Flaw::Signature));
}

#[test]
fn both_algorithms_register_and_sign_in() {
    for mut device in [Device::es256(1), Device::rs256(2)] {
        let known = create(device.create(&b64(CHALLENGE))).unwrap();
        assert!(get(&known, &device, device.get(&b64(CHALLENGE))).is_ok());
        // The key of another device does not open it.
        let mut thief = Device::es256(9);
        thief.id = device.id.clone();
        thief.user = device.user.clone();
        assert_eq!(get(&known, &device, thief.get(&b64(CHALLENGE))), Err(Flaw::Signature));
        device.count = 1;
        assert_eq!(get(&known, &device, device.get(&b64(CHALLENGE))).unwrap().count, 1);
    }
}

type Tweak = fn(&mut Device);

/// Everything that both ceremonies must refuse.
const WRONG: [(Flaw, Tweak); 7] = [
    (Flaw::Origin, |d| d.origin = "https://street.example.evil.example".into()),
    (Flaw::Origin, |d| d.origin = "http://street.example".into()),
    (Flaw::Origin, |d| d.origin = "https://street.example:8443".into()),
    (Flaw::RpId, |d| d.rp_id = "evil.example".into()),
    (Flaw::NotPresent, |d| d.flags &= !PRESENT),
    (Flaw::NotVerified, |d| d.flags &= !VERIFIED),
    (Flaw::Backup, |d| d.flags &= !CAN_SYNC),
];

#[test]
fn a_wrong_site_or_an_absent_person_is_refused() {
    for (flaw, tweak) in WRONG {
        let mut device = Device::es256(1);
        let known = create(device.create(&b64(CHALLENGE))).unwrap();
        tweak(&mut device);
        assert_eq!(create(device.create(&b64(CHALLENGE))), Err(flaw), "register");
        assert_eq!(get(&known, &device, device.get(&b64(CHALLENGE))), Err(flaw), "sign in");
    }
}

#[test]
fn the_answer_must_be_for_this_challenge_and_this_ceremony() {
    let device = Device::es256(1);
    let known = create(device.create(&b64(CHALLENGE))).unwrap();
    assert_eq!(create(device.create(&b64(&[8; 32]))), Err(Flaw::Challenge));
    assert_eq!(get(&known, &device, device.get(&b64(&[8; 32]))), Err(Flaw::Challenge));
    // Signed well, but as a registration.
    assert_eq!(get(&known, &device, device.get_as("webauthn.create", &b64(CHALLENGE))), Err(Flaw::Type));
}

#[test]
fn a_change_to_anything_that_was_signed_is_refused() {
    let device = Device::es256(1);
    let known = create(device.create(&b64(CHALLENGE))).unwrap();
    let good = device.get(&b64(CHALLENGE));

    // A higher counter, written in after the signature.
    let mut auth = unb64(good["response"]["authenticatorData"].as_str().unwrap()).unwrap();
    auth[36] = 5;
    let mut changed = good.clone();
    changed["response"]["authenticatorData"] = b64(&auth).into();
    assert_eq!(get(&known, &device, changed), Err(Flaw::Signature));

    // The same fields in another order.
    let mut client = good.clone();
    let text = format!(r#"{{"origin":"{ORIGIN}","type":"webauthn.get","challenge":"{}"}}"#, b64(CHALLENGE));
    client["response"]["clientDataJSON"] = b64(text.as_bytes()).into();
    assert_eq!(get(&known, &device, client), Err(Flaw::Signature));
}

#[test]
fn a_counter_that_does_not_go_up_is_a_copy() {
    let mut device = Device::es256(1);
    device.count = 5;
    let known = create(device.create(&b64(CHALLENGE))).unwrap();
    for (count, right) in [(6, true), (5, false), (4, false), (0, false)] {
        device.count = count;
        let answer = get(&known, &device, device.get(&b64(CHALLENGE)));
        assert_eq!(answer.is_ok(), right, "from 5 to {count}");
        assert!(right || answer == Err(Flaw::Counter));
    }
}

#[test]
fn the_passkey_must_say_whose_it_is() {
    let mut device = Device::es256(1);
    let known = create(device.create(&b64(CHALLENGE))).unwrap();
    let owner = Device::es256(1);
    device.user = vec![3; 16];
    assert_eq!(get(&known, &owner, device.get(&b64(CHALLENGE))), Err(Flaw::Owner));
    let mut nobody = owner.get(&b64(CHALLENGE));
    nobody["response"]["userHandle"] = Value::Null;
    assert_eq!(get(&known, &owner, nobody), Err(Flaw::Owner));
}

/// Authenticator data for a new passkey with this key in it, and `tail` after it.
fn auth_with(device: &Device, key: ciborium::Value, tail: &[u8]) -> Vec<u8> {
    let mut auth = <sha2::Sha256 as sha2::Digest>::digest(RP).to_vec();
    auth.push(PRESENT | VERIFIED | 0x40);
    auth.extend([0; 4 + 16]);
    auth.extend((device.id.len() as u16).to_be_bytes());
    auth.extend(&device.id);
    auth.extend(encode(&key));
    auth.extend(tail);
    auth
}

#[test]
fn a_weak_or_strange_key_is_refused() {
    use ciborium::cbor;
    let bytes = |b: Vec<u8>| ciborium::Value::Bytes(b);
    let device = Device::es256(1);
    let ok = cbor!({ 1 => 3, 3 => -257, -1 => bytes(vec![0xff; 256]), -2 => bytes(vec![1, 0, 1]) }).unwrap();
    let cases = [
        // Not on the curve: with such a point the maths of the curve does not hold.
        (Flaw::Key, cbor!({ 1 => 2, 3 => -7, -1 => 1, -2 => bytes(vec![1; 32]), -3 => bytes(vec![1; 32]) })),
        (Flaw::Key, cbor!({ 1 => 3, 3 => -257, -1 => bytes(vec![0xff; 128]), -2 => bytes(vec![1, 0, 1]) })),
        // 2048 bits on paper, 1024 in fact.
        (Flaw::Key, cbor!({ 1 => 3, 3 => -257, -1 => bytes([vec![0; 128], vec![0xff; 128]].concat()), -2 => bytes(vec![1, 0, 1]) })),
        // With the exponent 1 anybody can write a signature.
        (Flaw::Key, cbor!({ 1 => 3, 3 => -257, -1 => bytes(vec![0xff; 256]), -2 => bytes(vec![1]) })),
        // RS1, with SHA-1.
        (Flaw::Algorithm, cbor!({ 1 => 3, 3 => -65535, -1 => bytes(vec![0xff; 256]), -2 => bytes(vec![1, 0, 1]) })),
        // The key says elliptic curve, the algorithm says RSA.
        (Flaw::Algorithm, cbor!({ 1 => 2, 3 => -257, -1 => bytes(vec![0xff; 256]), -2 => bytes(vec![1, 0, 1]) })),
    ];
    assert!(create(device.create_from(&b64(CHALLENGE), auth_with(&device, ok.clone(), &[]))).is_ok(), "the case that the others change");
    for (i, (flaw, key)) in cases.into_iter().enumerate() {
        let auth = auth_with(&device, key.unwrap(), &[]);
        assert_eq!(create(device.create_from(&b64(CHALLENGE), auth)), Err(flaw), "case {i}");
    }
    let auth = auth_with(&device, ok, &[0]);
    assert_eq!(create(device.create_from(&b64(CHALLENGE), auth)), Err(Flaw::Shape), "bytes after the end");
}

#[test]
fn broken_bytes_never_panic() {
    let device = Device::es256(1);
    let known = create(device.create(&b64(CHALLENGE))).unwrap();
    let (new, old) = (device.create(&b64(CHALLENGE)), device.get(&b64(CHALLENGE)));
    let cut = |answer: &Value, field: &str| {
        let whole = unb64(answer["response"][field].as_str().unwrap()).unwrap();
        (0..whole.len())
            .map(|n| {
                let mut a = answer.clone();
                a["response"][field] = b64(&whole[..n]).into();
                a
            })
            .collect::<Vec<_>>()
    };
    for a in cut(&new, "attestationObject").into_iter().chain(cut(&new, "clientDataJSON")) {
        assert!(create(a).is_err());
    }
    for a in cut(&old, "authenticatorData").into_iter().chain(cut(&old, "signature")) {
        assert!(get(&known, &device, a).is_err());
    }
    // A map that says it is very long, and 60,000 lists inside each other.
    for bomb in [vec![0xbb, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], vec![0x81; 60_000]] {
        let mut a = new.clone();
        a["response"]["attestationObject"] = b64(&bomb).into();
        assert_eq!(create(a), Err(Flaw::Shape));
    }
}

#[test]
fn a_key_with_a_heavy_load_is_refused() {
    use ciborium::{cbor, Value as Cbor};
    let device = Device::es256(1);
    // A good key of 4 entries, and more that no passkey needs. We would keep all of it and read it at each sign-in.
    let key = |more: Vec<(Cbor, Cbor)>| {
        let good = cbor!({ 1 => 3, 3 => -257, -1 => Cbor::Bytes(vec![0xff; 256]), -2 => Cbor::Bytes(vec![1, 0, 1]) }).unwrap();
        let mut entries = good.into_map().unwrap();
        entries.extend(more);
        create(device.create_from(&b64(CHALLENGE), auth_with(&device, Cbor::Map(entries), &[])))
    };
    let extra = |n: i64| (0..n).map(|i| (Cbor::from(1_000 + i), Cbor::from(0))).collect::<Vec<_>>();
    assert!(key(extra(4)).is_ok());
    assert_eq!(key(extra(5)), Err(Flaw::Key));
    assert_eq!(key(extra(9_000)), Err(Flaw::Key));
    assert_eq!(key(vec![(Cbor::from(1_000), Cbor::Bytes(vec![0; 1_024]))]), Err(Flaw::Key));
}
