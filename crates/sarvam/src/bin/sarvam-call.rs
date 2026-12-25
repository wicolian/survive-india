//! One call to real Sarvam from the command line. Answers are kept in ~/.cache/survive-india/sarvam, so a second run is
//! free. The key comes from SARVAM_API_KEY.
//!
//! sarvam-call speak <lang> <speaker> <text> <out.wav> [pace]
//! sarvam-call listen <lang> <mode> <in.wav> [keyterm ...]
//! sarvam-call translate <from> <to> <text>
//! sarvam-call chat <system> <user>

use sarvam::native::{key, Native};
use sarvam::*;

const LIMIT: Limit = Limit::new(20_000, 3);

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let home = std::env::var("HOME")?;
    let s = Sarvam::new(Native::cached(format!("{home}/.cache/survive-india/sarvam")), key().ok_or("SARVAM_API_KEY is not set")?);
    let (cost, ms) = match args.as_slice() {
        ["speak", lang, speaker, text, out, pace @ ..] => {
            let pace = pace.first().map_or(Ok(1.0), |p| p.parse())?;
            let r = s.speak(Speak { text, lang, model: VOICE, speaker, pace, codec: Codec::Wav }, LIMIT).await?;
            std::fs::write(out, &r.value)?;
            println!("{} bytes", r.value.len());
            (r.cost, r.ms)
        }
        ["listen", lang, mode, file, terms @ ..] => {
            let clip = wav::Wav::read(&std::fs::read(file)?)?;
            let mode = [Mode::Transcribe, Mode::Verbatim, Mode::Translit, Mode::Codemix]
                .into_iter()
                .find(|m| m.name() == *mode)
                .ok_or("the mode is transcribe, verbatim, translit or codemix")?;
            let keyterms: Vec<String> = terms.iter().map(|t| t.to_string()).collect();
            let ask = Listen { wav: clip.write(), seconds: clip.seconds(), lang, mode, keyterms: &keyterms, times: true };
            let r = s.listen(ask, LIMIT).await?;
            println!("{}", serde_json::to_string(&r.value)?);
            (r.cost, r.ms)
        }
        ["translate", from, to, text] => {
            let r = s.translate(text, from, to, LIMIT).await?;
            println!("{}", r.value);
            (r.cost, r.ms)
        }
        ["chat", system, user] => {
            let messages = [("user", user.to_string())];
            let ask = Chat { model: TALK, system, messages: &messages, max_tokens: 200, temperature: 0.3, schema: None };
            let r = s.chat(ask, LIMIT).await?;
            println!("{}", r.value);
            (r.cost, r.ms)
        }
        _ => return Err("see the top of sarvam-call.rs for the commands".into()),
    };
    let from = if s.net.free.get() > 0 { "from the cache, free" } else { "from Sarvam" };
    eprintln!("{:.4} rupees, {ms} ms, {from}", cost.rupees());
    Ok(())
}
