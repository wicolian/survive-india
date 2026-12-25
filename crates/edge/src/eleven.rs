//! Only the server can mint a ride voice. Other uses of speech (photos, calls and dictation) stay with Bulbul.
use engine::Voice;
use futures_util::future::{select, Either};
use sarvam::{Request, Transport};
use std::pin::pin;

use crate::contract::{Fail, Failure};
use crate::sound::Sound;

pub const MODEL: &str = "eleven_v4_turbo";

/// The intersection of the game languages and the model's published languages.
pub fn language(lang: &str) -> Option<&str> {
    match lang {
        "od-IN" => Some("or"),
        "hi-IN" | "kn-IN" | "ta-IN" | "te-IN" | "mr-IN" | "bn-IN" | "ml-IN" | "gu-IN" | "pa-IN" => Some(&lang[..2]),
        _ => None,
    }
}

pub fn cast(scene: &str, lang: &str) -> Option<Voice> {
    language(lang)?;
    // Stock voices. Pick by character, including the two different sellers in Bengaluru.
    let speaker = match scene {
        "bengaluru-auto" | "hyderabad-auto" => "CwhRBWXzGAHq8TQ4Fs17", // Roger, easy going
        "bengaluru-flowers" | "bhubaneswar-auto" => "cjVigY5qzO86Huf0OWal", // Eric, calm
        "bengaluru-fruit" => "cgSgspJ2msm6clMCkdW9", // Jessica, playful
        "chennai-auto" => "iP95p4xoKVk53GoZ742B", // Chris, friendly
        "delhi-auto" => "JBFqnCBsd6RMkjVDRZzb", // George, storyteller
        "ahmedabad-auto" => "bIHbv24MWmeRgasZH58o", // Will, cheerful
        "amritsar-auto" | "mumbai-auto" => "IKne3meq5aSn9XLyUdCD", // Charlie, lively
        "kochi-auto" => "pqHfZKP75CvOlQylNhV4", // Bill, measured
        "kolkata-taxi" => "nPczCjzI2devNBz1zQrb", // Brian, gentle
        _ => return None,
    };
    Some(Voice { speaker: speaker.into(), model: MODEL.into(), pace: 1.0 })
}

pub fn fallback(error: &sarvam::Error) -> bool {
    matches!(error, sarvam::Error::Busy { .. } | sarvam::Error::NoCredit | sarvam::Error::Server { status: 500..=599 })
}

/// The caller has already checked the signature and charged the character guard. Never retry a charged request.
/// Do not forward provider errors, headers or the key to a player.
pub async fn speak(net: &impl Transport, sound: &Sound, key: String) -> Result<Vec<u8>, Failure> {
    let lang = language(&sound.lang).ok_or(Fail::Input)?;
    if sound.model != MODEL || sound.speaker.len() != 20 || !sound.speaker.bytes().all(|c| c.is_ascii_alphanumeric()) {
        return Err(Fail::Input.into());
    }
    let request = Request {
        url: format!("https://api.elevenlabs.io/v1/text-to-speech/{}/stream?output_format=mp3_44100_128", sound.speaker),
        headers: vec![("xi-api-key", key), ("content-type", "application/json".into())],
        body: serde_json::json!({"text": sound.text, "model_id": MODEL, "language_code": lang}).to_string().into_bytes(),
    };
    let work = async {
        let response = net.send(request).await.map_err(|_| Fail::Server)?;
        if response.status != 200 {
            return Err(if response.status == 429 { Fail::Busy } else { Fail::Server }.into());
        }
        let bytes = response.read().await.map_err(|_| Fail::Server)?;
        if bytes.len() < 100 || !(bytes.starts_with(b"ID3") || (bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0)) {
            return Err(Fail::Server.into());
        }
        Ok(bytes)
    };
    match select(pin!(work), pin!(net.sleep(8000))).await {
        Either::Left((result, _)) => result,
        Either::Right(_) => Err(Fail::Busy.into()),
    }
}
