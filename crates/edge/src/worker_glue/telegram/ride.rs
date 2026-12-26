use super::{broken, objects, schedule, Action, Chat, Fail, Outcome, LIFE_MS, RIDE};
use crate::contract::{EarWord, Line, StageName, TurnOut};
use crate::desk::{code, Desk};
use crate::play::{Session, Street};
use crate::sound::PATH;
use crate::worker_glue::{shop, Purse, ROOM_FOR_A_RIDE};
use engine::Mood;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use strict_ear::{roman, Proof, Verdict};
use worker::Date;

#[derive(Serialize, Deserialize)]
pub(super) struct Ride {
    pub session: Session,
    menu: u64,
    choice: Option<Choice>,
    retry: Option<String>,
}

#[derive(Serialize, Deserialize)]
enum Choice {
    Line(String),
    Word(String),
}

fn now() -> u64 {
    Date::now().as_millis()
}

fn button(title: &str, data: String) -> Value {
    json!({"text":title,"callback_data":data})
}

fn show(line: &Line) -> String {
    format!("{}\n{}\n{}", line.text, line.roman, line.meaning)
}

impl Chat<'_> {
    pub(super) async fn play(&self, action: Action, id: u64) -> Outcome<()> {
        match action {
            Action::Privacy => {
                self.bot.text(&format!("{}\nhttps://survive.kelashik.in/privacy/", self.line("bot.privacy"))).await
            }
            Action::Stop => {
                self.storage.delete(RIDE).await.map_err(broken)?;
                self.bot.text(&self.line("bot.stop")).await
            }
            Action::InvalidNote => Err(Fail::Audio.into()),
            Action::Other => self.bot.text(&self.line("bot.note")).await,
            Action::Cities => {
                let shop = shop(self.env)?;
                let cities: Vec<_> = shop
                    .library
                    .scenes
                    .iter()
                    .filter(|s| s.id.ends_with("-auto") || s.id.ends_with("-taxi"))
                    .map(|s| button(&s.city, format!("city/{}", s.city)))
                    .collect();
                let rows: Vec<_> = cities.chunks(2).collect();
                self.bot
                    .call("sendMessage", json!({"text":self.line("bot.city"),"reply_markup":{"inline_keyboard":rows}}))
                    .await
                    .map(drop)
            }
            Action::Start(city) => self.start(&city, id).await,
            Action::Button { data, .. } => {
                if let Some(city) = data.strip_prefix("city/") {
                    return self.start(city, id).await;
                }
                let mut ride = self.current().await?;
                let Some(index) = data.strip_prefix(&format!("{}/", ride.menu)) else {
                    return self.bot.text(&self.line("bot.latest")).await;
                };
                let scene = shop(self.env)?.library.scene(&ride.session.game.scene).ok_or(Fail::Gone)?.lang;
                let message = if index == "word" {
                    let word = ride.retry.as_ref().ok_or(Fail::Gone)?;
                    ride.choice = Some(Choice::Word(word.clone()));
                    format!("{}\n{}", word, roman(word, scene))
                } else {
                    let line = ride.session.say.get(index.parse::<usize>().map_err(|_| Fail::Gone)?).ok_or(Fail::Gone)?;
                    ride.choice = Some(Choice::Line(line.id.clone()));
                    format!("{}\n{}\n{}", line.text, roman(&line.text, scene), line.meaning)
                };
                self.storage.put(RIDE, &ride).await.map_err(broken)?;
                self.bot.text(&format!("{message}\n\n{}", self.line("bot.note"))).await
            }
            Action::Note { file, size } => self.turn(&file, size, id).await,
        }
    }

    async fn current(&self) -> Outcome<Ride> {
        self.storage
            .get::<Ride>(RIDE)
            .await
            .map_err(broken)?
            .filter(|r| now() < r.session.started_ms + LIFE_MS)
            .ok_or(Fail::Gone.into())
    }

    async fn start(&self, city: &str, id: u64) -> Outcome<()> {
        let shop = shop(self.env)?;
        let scene = shop.library.in_city(city, None).ok_or(Fail::Gone)?;
        Purse::look(self.env, &self.payer, ROOM_FOR_A_RIDE).await?;
        let sarvam = shop.sarvam(self.env, &self.payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library), signer: &shop.signer };
        let (session, out) = street.start(scene, id.to_string(), code(self.ui), now());
        schedule(&self.storage, session.started_ms + LIFE_MS).await.map_err(broken)?;
        self.reply(session, out, None, id).await
    }

    async fn turn(&self, file: &str, size: usize, id: u64) -> Outcome<()> {
        let Ride { mut session, choice, .. } = self.current().await?;
        let _ = self.bot.call("sendChatAction", json!({"action":"record_voice"})).await;
        let clip = self.bot.download(file, size).await?;
        let shop = shop(self.env)?;
        let sarvam = shop.sarvam(self.env, &self.payer);
        let street = Street { desk: Desk::new(&sarvam, &shop.library).fixed_replies(), signer: &shop.signer };
        let (line, word) = match &choice {
            Some(Choice::Line(s)) => (Some(s.as_str()), None),
            Some(Choice::Word(w)) => (None, Some(w.as_str())),
            None => (None, None),
        };
        let asked = word.is_some() && word == session.game.asking();
        let (street, purse) =
            objects::for_turn(self.env, &self.payer, street, &session, (line, word), asked, clip.seconds()).await?;
        let result: Outcome<_> = async {
            if let Some(w) = word {
                let mut drill = street.drill(&mut session, w, &clip, now()).await?;
                let out = match drill.turn.take() {
                    Some(t) => *t,
                    None => {
                        // A voluntary drill leaves the previous NPC line in
                        // place. Read the next suggestion instead of replaying
                        // a joke about the word they just corrected.
                        let mut out = street.carry_on(&mut session, now())?;
                        if let Some(next) = out.say.first() {
                            out.npc.audio.clone_from(&next.audio);
                            out.npc.meaning.clear();
                        }
                        out
                    }
                };
                Ok((out, Some(drill)))
            } else {
                Ok((street.turn(&mut session, &clip, line, now()).await?, None))
            }
        }
        .await;
        purse.close(street.desk.spent().micros, street.desk.listens()).await;
        let (out, drill) = result?;
        self.reply(session, out, drill, id).await
    }

    async fn reply(&self, session: Session, out: TurnOut, drill: Option<EarWord>, id: u64) -> Outcome<()> {
        let words = drill.as_slice();
        let words = out.ear.as_ref().map_or(words, |r| r.words.as_slice());
        let slip = words.iter().find(|w| w.verdict == Verdict::Slip && w.proof != Some(Proof::Alone));
        let retry = out.ask.as_ref().map(|a| a.word.clone()).or_else(|| slip.map(|w| w.meant.clone()));
        let mut caption = format!("{}\n{}", out.scene.npc.name, out.npc.meaning).trim_end().to_owned();
        let mut link = out.npc.audio.as_deref();
        if out.turn == 0 {
            caption = format!("{}\n{caption}\n\n/cities   /privacy", out.scene.goal);
        }
        if let Some(ask) = &out.ask {
            // The game's provisional trap must not blame a learner before the drill.
            if out.misheard.is_some() {
                link = words.iter().find(|w| w.meant == ask.word).and_then(|w| w.audio.as_deref());
                caption = format!("{}\n{}", ask.word, ask.roman);
            }
        }
        let mut rows = Vec::new();
        if out.stage == StageName::Talk {
            if out.money.asked > 0 {
                caption.push_str(&format!("\n₹{}", out.money.asked));
            }
            if let Some(w) = &retry {
                rows.push(json!([button(&format!("{} {}", self.line("bot.again"), w), format!("{id}/word"))]));
            }
            if let Some(first) = out.say.first() {
                caption.push_str(&format!("\n\n{}\n{}", self.line("bot.choose"), show(first)));
            }
            for (i, l) in out.say.iter().enumerate() {
                rows.push(json!([button(&l.meaning, format!("{id}/{i}"))]));
            }
            self.storage.put(RIDE, &Ride { session, menu: id, choice: None, retry }).await.map_err(broken)?;
        } else {
            self.storage.delete(RIDE).await.map_err(broken)?;
            if let Some(receipt) = out.receipt {
                caption.push_str(&format!("\n{} ₹{}", self.line("bot.deal"), receipt.paid));
            }
            caption.push_str("\n/new");
        }
        if out.turn != 0 {
            let feedback = if let Some(w) = slip {
                let s = w.slip.as_ref();
                let meant = s.and_then(|s| s.meant_meaning.as_deref()).unwrap_or(&w.meant);
                let heard = s.and_then(|s| s.heard_meaning.as_deref()).unwrap_or(&w.heard);
                self.line("bot.slip").replace("{meant}", meant).replace("{heard}", heard)
            } else if out.ask.is_some() || out.mood == Mood::Confused || words.iter().any(|w| w.verdict != Verdict::Ok) {
                self.line("bot.unsure")
            } else {
                self.line("bot.ok")
            };
            self.bot.text(&feedback).await?;
        }
        let key = link.and_then(|u| u.strip_prefix(PATH)).ok_or(Fail::Server)?;
        let mut sound = objects::sound(self.env, key, &self.payer).await?;
        match sound.status_code() {
            200 => self.bot.voice(&sound.bytes().await.map_err(broken)?, &caption, rows).await,
            429 => Err(Fail::Budget.into()),
            _ => Err(Fail::Server.into()),
        }
    }
}
