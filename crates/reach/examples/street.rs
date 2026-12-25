//! Reads photos with the real Sarvam and prints each lesson.
//!
//! `cargo run -p reach --example street --features native -- kn-IN en-IN photo.jpg...`
//!
//! `REACH_CACHE` is the folder for answers. With `REACH_TAPE` set, the answers of each photo are kept there as well, one
//! file for each photo, for the tests. With `REACH_OFFLINE` set, nothing is bought. With `REACH_LIVE` set,
//! each part is printed as soon as it is ready.

use reach::{native::*, Part, Reach};
use strict_ear::Lang;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [lang, player, photos @ ..] = args.as_slice() else { panic!("street LANG PLAYER PHOTO...") };
    let read = |code: &str| serde_json::from_value::<Lang>(code.into()).expect("a language such as kn-IN");
    let (lang, player) = (read(lang), read(player));
    let cache = &std::env::var("REACH_CACHE").unwrap_or("cache/reach".into());
    futures_util::future::join_all(photos.iter().map(|path| async move {
        let mut net = Native::cached(cache);
        net.offline = std::env::var("REACH_OFFLINE").is_ok();
        let net = std::rc::Rc::new(net);
        let reach = Reach::new(net.clone(), key().expect("SARVAM_API_KEY"));
        let photo = std::fs::read(path).expect("a photo");
        let start = std::time::Instant::now();
        // What a player would see, and when.
        let tell = |part: Part| eprintln!("{path} {} ms {}", start.elapsed().as_millis(), serde_json::json!(part));
        let answer = match std::env::var("REACH_LIVE") {
            Ok(_) => reach.read_street_live(&photo, lang, player, tell).await,
            Err(_) => reach.read_street(&photo, lang, player).await,
        };
        let name = std::path::Path::new(path).file_stem().unwrap().to_string_lossy().into_owned();
        match answer {
            Ok(r) => {
                println!("{}", serde_json::json!({"photo": name, "ms": r.ms, "rupees": r.cost.rupees(), "lesson": r.value}));
                if let Ok(dir) = std::env::var("REACH_TAPE") {
                    let tape: Vec<_> = net.tape.take().into_iter().filter(|a| !a["path"].as_str().unwrap().ends_with("status")).collect();
                    std::fs::write(format!("{dir}/{name}.json"), serde_json::to_string_pretty(&tape).unwrap()).unwrap();
                }
            }
            Err(e) => println!("{}", serde_json::json!({"photo": name, "error": e.to_string()})),
        }
    }))
    .await;
}
