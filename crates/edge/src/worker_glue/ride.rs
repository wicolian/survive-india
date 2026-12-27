//! A turn or a drill of a ride. The object of the ride keeps the ride and takes the money from the guard, in one call. Then the
//! Worker, next to Sarvam, listens and finds the answer, and gives the ride back: see [`objects::Begun`] and [`objects::Done`].

use super::net::{Payer, Purse, PLACE};
use super::objects::{self, patient, priced, Begun, Done, Need};
use super::reach::wait_until;
use super::{broken, refuse, shop, Answer, RUPEES};
use crate::contract::{Fail, Failure};
use crate::desk::Desk;
use crate::play::Street;
use crate::sound::PATH;
use sarvam::wav::Wav;
use std::cell::Cell;
use std::rc::Rc;
use worker::*;

pub struct Turn<'a> {
    pub ride: &'a str,
    /// A drill has the word.
    pub word: Option<&'a str>,
    pub line: Option<&'a str>,
    pub loud: &'a str,
    /// The number of the turn that this answers, as the app says it.
    pub at: &'a str,
}

/// The sounds of this turn. The receipt at the end of a ride waits for those that are late.
#[derive(Default)]
struct Sounds {
    open: Cell<i32>,
    /// The object of the ride knows how many are open, so from now on it hears when one is ready.
    told: Cell<bool>,
}

fn now_ms() -> u64 {
    Date::now().as_millis()
}

pub async fn turn(env: &Env, ask: Turn<'_>, clip: &Wav, payer: &Payer) -> Answer {
    let from = now_ms();
    let shop = shop(env)?;
    let (line, word) = (ask.line.unwrap_or_default(), ask.word.unwrap_or_default());
    let fields = [("line", line), ("word", word), ("seconds", &*clip.seconds().to_string()), ("request", payer.request()), ("at", ask.at)];
    // An empty number is no number.
    let fields = &fields[..fields.len() - ask.at.is_empty() as usize];
    let mut begun = objects::ask_session(env, ask.ride, "begin", fields, vec![], Some(payer)).await?;
    if begun.status_code() != 200 {
        return Ok(begun);
    }
    let place = begun.headers().get(PLACE).ok().flatten().map(|city| format!(", ride-city;desc=\"{city}\"")).unwrap_or_default();
    let Begun { ticket, session, purse, listens } = begun.json().await.map_err(broken)?;
    let purse = Purse::handed_over(env, purse, listens)?;
    let needed = Need::of(&shop.library, &session, ask.line, ask.word, clip.seconds()).listens;
    let sarvam = shop.sarvam(env, payer);
    let desk = Desk::new(&sarvam, &shop.library).with_loudness(ask.loud.parse().ok());
    let street = Street { desk, signer: &shop.signer }.with_room(listens, needed);
    let opened = street.desk.now().saturating_sub(from);

    let sounds = Rc::new(Sounds::default());
    // Starts to make the character's sound now, so that it is ready when the app asks for it.
    let warm = |link: &str| {
        let Some(key) = link.strip_prefix(PATH).map(String::from) else { return };
        let (env, payer, ride, sounds) = (env.clone(), payer.for_request(None), ask.ride.to_string(), sounds.clone());
        sounds.open.set(sounds.open.get() + 1);
        wait_until(async move {
            // A failure shows when the app asks for the sound itself.
            let price = objects::sound(&env, &key, &payer).await.ok().and_then(|r| r.headers().get(RUPEES).ok()?);
            let late = sounds.told.get();
            sounds.open.set(sounds.open.get() - 1);
            if late || price.is_some() {
                objects::note_sound(&env, &ride, &key, &price.unwrap_or_default(), late).await;
            }
        });
    };
    let answer = patient(|| async {
        let mut next = session.clone();
        let answer = match ask.word {
            Some(word) => {
                let mut out = street.drill(&mut next, word, clip, from).await?;
                out.sarvam = Some(street.desk.receipt(from));
                if let Some(link) = out.turn.as_ref().and_then(|t| t.npc.audio.as_ref()) {
                    warm(link);
                }
                Response::from_json(&out)
            }
            None => {
                let mut out = street.turn_with(&mut next, clip, ask.line, from, &warm).await?;
                out.sarvam = Some(street.desk.receipt(from));
                Response::from_json(&out)
            }
        };
        Ok((next, answer.map_err(broken)?))
    })
    .await;
    wait_until(purse.close(street.desk.spent().micros, street.desk.listens()));
    for note in street.desk.notes() {
        console_warn!("{note}");
    }
    let (next, answer) = match answer {
        Ok((next, answer)) => (Some(next), Ok(answer)),
        Err(f) => (None, Err(f)),
    };
    let saving = street.desk.now();
    sounds.told.set(true);
    let done = Done { session: next, bill: street.desk.bill(), ms: saving.saturating_sub(from), sounds: sounds.open.get() };
    let saved = save(env, ask.ride, ticket, &done).await;
    let answer = match answer.and_then(|answer| saved.map(|_| answer)) {
        Ok(answer) => answer,
        Err(f) => return refuse(&f.for_payer(payer.is_own()), &session.ui).map_err(broken),
    };
    let answer = priced(answer, street.desk.spent().micros)?;
    let saved = street.desk.now().saturating_sub(saving);
    let timing = format!("ride;dur={opened}{place}, {}, save;dur={saved}", street.desk.timing());
    answer.headers().set("server-timing", &timing).map_err(broken)?;
    Ok(answer)
}

async fn save(env: &Env, ride: &str, ticket: u64, done: &Done) -> std::result::Result<(), Failure> {
    let body = serde_json::to_vec(done).map_err(|e| Failure::with(Fail::Server, e.to_string()))?;
    let answer = objects::ask_session(env, ride, "done", &[("ticket", &ticket.to_string())], body, None).await?;
    match answer.status_code() {
        200 | 204 => Ok(()),
        503 => Err(Fail::Busy.into()),
        status => Err(Failure::with(Fail::Server, format!("the ride was not kept: status {status}"))),
    }
}
