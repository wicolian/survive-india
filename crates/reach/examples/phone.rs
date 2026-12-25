//! One whole call with an agent of `agents/`, in real sound. Another Bulbul voice plays the caller.
//!
//! `cargo run -p reach --example phone --features native -- agents/landlord-kn first-call > transcript.json`
//!
//! `REACH_CACHE` is the folder for answers. The sound of the call goes to `REACH_SOUND`, one WAV file, when it is set, and
//! Sarvam's answers to the folder `REACH_TAPE`, for the tests.

use reach::{code, native::*, Agent, Reach, Said};
use sarvam::{wav::Wav, Codec, Cost, Limit, Sarvam, Speak};
use serde_json::{json, Value};
use std::{fs::read_to_string, rc::Rc, time::Instant};
use strict_ear::Lang;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [folder, name] = args.as_slice() else { panic!("phone FOLDER CALL") };
    let agent = Agent::read(&read_to_string(format!("{folder}/agent.json")).unwrap()).unwrap();
    let script: Value = serde_json::from_str(&read_to_string(format!("{folder}/calls/{name}.json")).unwrap()).unwrap();
    let mut net = Native::cached(std::env::var("REACH_CACHE").unwrap_or("cache/reach".into()));
    net.offline = std::env::var("REACH_OFFLINE").is_ok();
    let net = Rc::new(net);
    let key = key().expect("SARVAM_API_KEY");
    let (reach, bulbul) = (Reach::new(net.clone(), key.clone()), Sarvam::new(net.clone(), key));
    let (mut total, mut sound) = (Cost::default(), Vec::new());
    let mut say = async |text: &str, lang: Lang, speaker: &str| {
        let ask = Speak { text, lang: code(lang), model: &agent.voice.model, speaker, pace: 1.0, codec: Codec::Wav };
        let r = bulbul.speak(ask, Limit::new(15_000, 1)).await.unwrap();
        total += r.cost;
        sound.push(Wav::read(&r.value).unwrap());
        r.value
    };

    let mut call = agent.pick_up();
    say(&agent.greeting, agent.lang, &agent.voice.speaker).await;
    let (mut turns, mut said, mut spent) = (vec![], vec![], Cost::default());
    for line in script["says"].as_array().unwrap() {
        let lang: Lang = serde_json::from_value(line["lang"].clone()).unwrap();
        let voice = script["voices"][code(lang)].as_str().unwrap_or(script["voice"].as_str().unwrap());
        let clip = say(line["text"].as_str().unwrap(), lang, voice).await;
        let before = call.talk.last().unwrap().text.clone();
        let start = Instant::now();
        let r = reach.answer_call(&agent, &mut call, &clip, Wav::read(&clip).unwrap().seconds(), Lang::En).await.unwrap();
        let ms = start.elapsed().as_millis();
        spent += r.cost;
        let a = r.value;
        say(&a.text, agent.lang, &agent.voice.speaker).await;
        said.push(Said { before, text: a.heard.text.clone(), switched: a.switched });
        turns.push(json!({
            "caller": {"said": line["text"], "meaning": line["meaning"], "heard": a.heard.text, "lang": a.heard.lang, "sure": a.heard.sure},
            "agent": {"text": a.text, "roman": a.roman, "meaning": a.meaning},
            "move": a.did, "deposit": call.deposit, "agreed": call.agreed, "ms": ms,
        }));
    }
    let review = reach.review(&said, &agent.place, agent.lang, Limit::new(5000, 1)).await.unwrap();
    spent += review.cost;
    total += spent;
    let out = json!({"agent": agent.id, "greeting": agent.greeting, "turns": turns, "review": review.value,
        "rupees": {"without_voice": spent.rupees(), "all": total.rupees()}});
    println!("{}", serde_json::to_string_pretty(&out).unwrap());
    if let Ok(dir) = std::env::var("REACH_TAPE") {
        std::fs::write(format!("{dir}/{name}.json"), serde_json::to_string_pretty(&net.tape.take()).unwrap()).unwrap();
    }
    if let Ok(file) = std::env::var("REACH_SOUND") {
        let mut all = sound[0].clone();
        for part in &sound[1..] {
            all = all.with_silence(0.4);
            all.samples.extend(&part.samples);
        }
        std::fs::write(file, all.write()).unwrap();
    }
}
