//! The work of POST /v1/ear and POST /v1/phrases. It runs in the Worker itself, which has its place next to Mumbai. In a Durable
//! Object each listen would cross the sea to Singapore and back: see `objects.rs`.
//!
//! When the caller hangs up, the work still ends and the guard hears the price: see `wait_until` in `mod.rs`.

use super::net::{Payer, Purse};
use super::objects::{self, patient, priced};
use super::reach::wait_until;
use super::{broken, refuse, shop, Answer};
use crate::contract::EarReport;
use crate::desk::{clip, fits, judged, listens_for, phrase_of, worst_case, worst_listen, Desk, LONGEST_CLIP, LONGEST_LISTEN};
use crate::kept::{self, Kept};
use crate::play::Street;
use worker::*;

fn now_ms() -> u64 {
    Date::now().as_millis()
}

/// What to listen for, and the language of the answer.
#[derive(Clone, Copy)]
pub struct Ask<'a> {
    pub text: &'a str,
    pub lang: &'a str,
    pub ui: &'a str,
}

/// An error is an answer too: with no price, it did cost nothing.
fn told(answer: Answer, payer: &Payer, ui: &str) -> Answer {
    answer.or_else(|f| refuse(&f.for_payer(payer.is_own()), ui).map_err(broken))
}

/// `sample`: the clip is a file of a page, so the answer may be a kept one. `lesson`: see `Street::line_out`.
pub async fn hear(env: &Env, ask: Ask<'_>, audio: &[u8], sample: bool, lesson: Option<&str>, payer: &Payer) -> Answer {
    told(heard(env, ask, audio, sample, lesson, payer).await, payer, ask.ui)
}

async fn heard(env: &Env, ask: Ask<'_>, audio: &[u8], sample: bool, lesson: Option<&str>, payer: &Payer) -> Answer {
    let from = now_ms();
    // The kept answers are the plain ones.
    let key = (sample && lesson.is_none()).then(|| kept::key(ask.text, ask.lang, ask.ui, audio));
    if let Some(key) = &key {
        if let Some(kept) = objects::kept(env, key).await {
            return Response::from_json(&kept.again(now_ms().saturating_sub(from))).map_err(broken);
        }
    }
    let clip = clip(audio, LONGEST_LISTEN)?;
    let lang = judged(ask.lang)?;
    let shop = shop(env)?;
    let words = ask.text.split_whitespace().count();
    fits(words, clip.seconds())?;
    let asked = now_ms();
    let purse = Purse::open(env, payer, worst_case(clip.seconds(), words), listens_for(words, clip.seconds())).await?;
    let sarvam = shop.sarvam(env, payer);
    let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
    street.desk.mark("guard", asked);
    let since = street.desk.now();
    let out = match patient(|| street.desk.hear(&clip, ask.text, lang)).await {
        Ok(ear) => {
            let report = street.desk.first_hearing(ear.report);
            let from = street.desk.now();
            let out = street.line_out(&report, ask.ui, ear.ms, lesson).await;
            street.desk.mark("meanings", from);
            Ok(EarReport { other: ear.other, sarvam: Some(street.desk.receipt(since)), ..out })
        }
        Err(e) => Err(e),
    };
    wait_until(purse.close(street.desk.spent().micros, street.desk.listens()));
    if let (Some(key), Ok(out)) = (key, &out) {
        let first = js_sys::Date::from(Date::now()).to_iso_string().into();
        let kept = serde_json::to_value(out).ok().and_then(|r| Kept::new(r, &objects::version(env), now_ms(), first));
        if let Some(kept) = kept {
            let env = env.clone();
            wait_until(async move { objects::keep(&env, &key, &kept).await });
        }
    }
    // A failure can cost money too, and a developer's key must pay for it.
    let answer = told(out.and_then(|out| Response::from_json(&out).map_err(broken)), payer, ask.ui)?;
    let answer = priced(answer, street.desk.spent().micros)?;
    answer.headers().set("server-timing", &street.desk.timing()).map_err(broken)?;
    Ok(answer)
}

/// `ask.text` is the id of the phrase.
pub async fn phrase(env: &Env, ask: Ask<'_>, audio: &[u8], payer: &Payer) -> Answer {
    told(phrase_heard(env, ask, audio, payer).await, payer, ask.ui)
}

async fn phrase_heard(env: &Env, ask: Ask<'_>, audio: &[u8], payer: &Payer) -> Answer {
    let clip = clip(audio, LONGEST_CLIP)?;
    let shop = shop(env)?;
    let (lang, phrase) = phrase_of(&shop.library, ask.lang, ask.text)?;
    let purse = Purse::open(env, payer, worst_listen(clip.seconds()), 1).await?;
    let sarvam = shop.sarvam(env, payer);
    let desk = Desk::new(&sarvam, &shop.library);
    let out = patient(|| desk.phrase(&clip, lang, phrase)).await;
    wait_until(purse.close(desk.spent().micros, desk.listens()));
    let answer = told(out.and_then(|out| Response::from_json(&out).map_err(broken)), payer, ask.ui)?;
    priced(answer, desk.spent().micros)
}
