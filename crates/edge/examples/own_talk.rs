//! Real plans of "My own talk", to be read by a person: who hears the lines, and is each line said TO them?
//!
//! `cargo run -p edge --example own_talk <answers.jsonl> [wishes.json] [id ...]`. It needs SARVAM_API_KEY. Text calls only, one wish after the other.
//! `PLANS=1` stops after the plan. `PART=0` and `PART=1` are the two halves of the table, to run next to each other.
//! No answer is kept from an earlier run. One line of the file for each wish: the plan in English, the lines, their meaning, and what the person
//! answers when the player says each line.

use edge::desk::{lang, Desk};
use edge::play::Street;
use edge::sound::Signer;
use edge::talk::Planned;
use engine::Library;
use futures_util::StreamExt;
use sarvam::native::{key, Native};
use sarvam::{NetError, Request, Response, Sarvam, Transport};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::future::Future;
use std::io::Write;
use std::rc::Rc;

/// Remembers what the model wrote, so the plan in English can be read too.
struct Loud {
    net: Native,
    told: Rc<RefCell<Vec<Value>>>,
}

impl Transport for Loud {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        let answer = self.net.send(r).await?;
        if !(200..300).contains(&answer.status) {
            self.told.borrow_mut().push(json!({"status": answer.status}));
            return Ok(answer);
        }
        let mut body = vec![];
        let mut parts = answer.body;
        while let Some(part) = parts.next().await {
            body.extend(part?);
        }
        let whole: Value = serde_json::from_slice(&body).unwrap_or_default();
        if let Some(text) = whole["choices"][0]["message"]["content"].as_str() {
            self.told.borrow_mut().push(serde_json::from_str(text).unwrap_or_else(|_| json!(text)));
        }
        Ok(Response::whole(200, body))
    }

    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        self.net.sleep(ms)
    }

    fn now_ms(&self) -> u64 {
        self.net.now_ms()
    }
}

/// Two questions right after each other can meet the limit of the model.
async fn rest() {
    tokio::time::sleep(std::time::Duration::from_secs(2)).await;
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let mut out = std::fs::File::create(args.next().ok_or("give the file for the answers")?)?;
    let file = args.next().unwrap_or_else(|| concat!(env!("CARGO_MANIFEST_DIR"), "/eval/wishes.json").into());
    let only: Vec<String> = args.collect();
    let rows: Value = serde_json::from_str(&std::fs::read_to_string(file)?)?;
    let (library, signer, told) = (Library::built_in(), Signer::new("k"), Rc::new(RefCell::new(vec![])));
    let sarvam = Sarvam::new(Loud { net: Native::new(), told: told.clone() }, key().ok_or("SARVAM_API_KEY is not set")?);
    let (plans, part) = (std::env::var("PLANS").is_ok(), std::env::var("PART").ok().and_then(|p| p.parse::<usize>().ok()));
    let mut micros = 0;
    for (n, row) in rows["rows"].as_array().ok_or("no rows")?.iter().enumerate() {
        if part.is_some_and(|p| n % 2 != p) {
            continue;
        }
        let id = row["id"].as_str().unwrap_or_default();
        if !only.is_empty() && !only.iter().any(|o| o == id) {
            continue;
        }
        told.borrow_mut().clear();
        let street = Street { desk: Desk::new(&sarvam, &library), signer: &signer };
        let scene = street.player_of(row["lang"].as_str().and_then(lang).ok_or("no such language")?).map_err(|f| format!("{f:?}"))?;
        let wish = row["wish"].as_str().ok_or("no wish")?;
        let since = street.desk.now();
        // The Worker tries a busy plan once more too.
        let mut planned = street.desk.plan_talk(wish, scene, "en-IN").await;
        if planned.is_err() {
            planned = street.desk.plan_talk(wish, scene, "en-IN").await;
        }
        let ms = street.desk.now() - since;
        let mut one = json!({"id": id, "kind": row["kind"], "lang": row["lang"], "hears": row["hears"], "wish": wish, "plan_ms": ms});
        match planned {
            Ok(Planned::Talk(plan, _)) if plans => {
                one["role"] = json!(plan.role);
                one["lines"] = plan.lines.iter().map(|l| json!([l, ""])).collect();
            }
            Ok(Planned::Talk(plan, topic)) => {
                rest().await;
                let own = street.own_talk(plan, topic, scene, "en-IN").await;
                match own {
                    Ok(mut own) => {
                        let shown = street.own_out(&own).map_err(|f| format!("{f:?}"))?;
                        one["role"] = json!(shown.role);
                        one["goal"] = json!(shown.goal);
                        one["opening"] = json!([shown.opening.text, shown.opening.meaning]);
                        one["lines"] = shown.lines.iter().map(|l| json!([l.text, l.meaning])).collect();
                        let mut replies = vec![];
                        for (i, line) in own.plan.lines.clone().into_iter().enumerate() {
                            rest().await;
                            replies.push(json!(street.desk.reply(&own, scene, i, &line, false).await.1.inspect(|r| own.told.push((line, r.0.clone())))));
                        }
                        one["replies"] = json!(replies);
                    }
                    Err(f) => one["failed"] = json!(format!("{f:?}")),
                }
            }
            Ok(Planned::No(why)) => one["no"] = json!(why),
            Err(f) => one["failed"] = json!(format!("{f:?}")),
        }
        one["model"] = json!(*told.borrow());
        one["notes"] = json!(street.desk.notes());
        micros += street.desk.spent().micros;
        writeln!(out, "{one}")?;
        println!("{id} ({wish})\n   {} | {}\n   {}", one["role"], one["goal"], one["failed"]);
        one["lines"].as_array().into_iter().flatten().for_each(|l| println!("   {} | {}", l[0], l[1]));
        one["replies"].as_array().into_iter().flatten().for_each(|l| println!("      > {} | {}", l[0], l[1]));
        rest().await;
    }
    println!("{:.3} rupees", micros as f64 / 1e6);
    Ok(())
}
