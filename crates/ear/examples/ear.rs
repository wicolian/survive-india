//! Listens to one recording and prints the likely slips, word by word.
//!
//! ```text
//! export SARVAM_API_KEY=...
//! cargo run -p strict-ear --example ear -- clip.wav "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ" kn-IN [--json]
//! ```
//!
//! The recording is a WAV file with 16-bit samples. The calls to Sarvam go
//! through `curl`, so this example needs no network crate. It also shows all that
//! a caller has to do: cut the span, add silence, run the listen, give it back.

use std::io::Write;
use std::process::{Command, Stdio};
use strict_ear::*;

type Res<T> = Result<T, Box<dyn std::error::Error>>;

/// Silence at both ends of a cut, in seconds. The bench used the same.
const SILENCE: f32 = 0.25;

struct Clip {
    rate: u32,
    samples: Vec<i16>,
}

impl Clip {
    fn read(path: &str) -> Res<Self> {
        let b = std::fs::read(path)?;
        if b.get(..4) != Some(b"RIFF") || b.get(8..12) != Some(b"WAVE") {
            return Err("not a WAV file. Make one with: ffmpeg -i in.m4a -ac 1 -ar 16000 out.wav".into());
        }
        let (mut at, mut rate, mut channels, mut bits) = (12, 0u32, 0usize, 0u16);
        while let Some(head) = b.get(at..at + 8) {
            let size = u32::from_le_bytes(head[4..8].try_into()?) as usize;
            let body = &b[at + 8..b.len().min((at + 8).saturating_add(size))];
            match &head[..4] {
                b"fmt " if body.len() >= 16 => {
                    channels = u16::from_le_bytes(body[2..4].try_into()?) as usize;
                    rate = u32::from_le_bytes(body[4..8].try_into()?);
                    bits = u16::from_le_bytes(body[14..16].try_into()?);
                }
                b"data" => {
                    if bits != 16 || channels == 0 || rate == 0 {
                        return Err("the WAV file must have 16-bit samples".into());
                    }
                    let all: Vec<i16> = body.chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]])).collect();
                    let mix = |f: &[i16]| (f.iter().map(|&s| s as i32).sum::<i32>() / channels as i32) as i16;
                    return Ok(Clip { rate, samples: all.chunks(channels).map(mix).collect() });
                }
                _ => {}
            }
            at = at.saturating_add(8 + size + size % 2);
        }
        Err("the WAV file holds no sound".into())
    }

    /// The span as a WAV file, with silence at both ends.
    fn wav(&self, span: Option<(f32, f32)>) -> Vec<u8> {
        let index = |t: f32| ((t * self.rate as f32) as usize).min(self.samples.len());
        let mut s: Vec<i16> = vec![];
        match span {
            None => s.extend(&self.samples),
            Some((a, b)) => {
                let quiet = vec![0i16; (SILENCE * self.rate as f32) as usize];
                s.extend(&quiet);
                s.extend(&self.samples[index(a)..index(b).max(index(a))]);
                s.extend(&quiet);
            }
        }
        let bytes = (s.len() * 2) as u32;
        let mut out = b"RIFF".to_vec();
        out.extend((36 + bytes).to_le_bytes());
        out.extend(b"WAVEfmt ");
        out.extend(16u32.to_le_bytes());
        out.extend(1u16.to_le_bytes());
        out.extend(1u16.to_le_bytes());
        out.extend(self.rate.to_le_bytes());
        out.extend((self.rate * 2).to_le_bytes());
        out.extend(2u16.to_le_bytes());
        out.extend(16u16.to_le_bytes());
        out.extend(b"data");
        out.extend(bytes.to_le_bytes());
        s.iter().for_each(|v| out.extend(v.to_le_bytes()));
        out
    }
}

fn listen(clip: &Clip, probe: &Probe, lang: Lang, key: &str) -> Res<ProbeResult> {
    let file = std::env::temp_dir().join(format!("ear-{}-{}.wav", std::process::id(), probe.id));
    std::fs::write(&file, clip.wav(probe.span))?;
    let name = |v: serde_json::Value| v.as_str().unwrap_or("").to_string();
    let mut c = Command::new("curl");
    c.args(["-sS", "--max-time", "30", "-K", "-", "https://api.sarvam.ai/speech-to-text", "-F", "model=saaras:v4"]);
    c.arg("-F").arg(format!("mode={}", name(serde_json::to_value(probe.mode)?)));
    c.arg("-F").arg(format!("language_code={}", name(serde_json::to_value(lang)?)));
    if probe.times {
        c.args(["-F", "timestamp_granularity=word"]);
    }
    if !probe.keyterms.is_empty() {
        c.arg("--form-string").arg(format!("keyterms={}", serde_json::to_string(&probe.keyterms)?));
    }
    c.arg("-F").arg(format!("file=@{};type=audio/wav", file.display()));
    let mut child = c.stdin(Stdio::piped()).stdout(Stdio::piped()).spawn()?;
    // The key goes in through standard input, so it is not in the process list.
    child.stdin.take().ok_or("no input")?.write_all(format!("header = \"api-subscription-key: {key}\"\n").as_bytes())?;
    let out = child.wait_with_output()?;
    std::fs::remove_file(&file).ok();
    let v: serde_json::Value = serde_json::from_slice(&out.stdout)?;
    let Some(text) = v["transcript"].as_str() else { return Err(format!("speech-to-text said: {v}").into()) };
    let seconds = |v: &serde_json::Value| v.as_f64().unwrap_or(0.0) as f32;
    let words = v["words"].as_array().into_iter().flatten().map(|w| HeardWord {
        text: name(w["text"].clone()),
        start: seconds(&w["start"]),
        end: seconds(&w["end"]),
    });
    Ok(ProbeResult { id: probe.id, text: text.to_string(), words: words.collect() })
}

fn main() -> Res<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [file, line, lang, ..] = args.as_slice() else {
        return Err("use: ear <file.wav> \"<line>\" <language, for example kn-IN> [--json]".into());
    };
    let lang: Lang = serde_json::from_value(serde_json::json!(lang)).map_err(|_| "the language is not one of the ten")?;
    let key = std::env::var("SARVAM_API_KEY").map_err(|_| "set SARVAM_API_KEY first")?;
    let clip = Clip::read(file)?;
    let plan = plan(line, lang);
    let (mut heard, mut listens, mut rounds) = (vec![], 0, 0);
    loop {
        let probes = next_careful(&plan, &heard);
        if probes.is_empty() {
            break;
        }
        (listens, rounds) = (listens + probes.len(), rounds + 1);
        // All listens of a round run at the same time.
        let answers: Vec<ProbeResult> = std::thread::scope(|s| {
            let jobs: Vec<_> = probes.iter().map(|p| (p, s.spawn(|| listen(&clip, p, lang, &key).map_err(|e| e.to_string())))).collect();
            jobs.into_iter()
                .map(|(p, job)| match job.join().unwrap_or_else(|_| Err("the listen stopped".into())) {
                    Ok(r) => r,
                    Err(e) => {
                        eprintln!("listen {} failed: {e}", p.id);
                        ProbeResult { id: p.id, text: String::new(), words: vec![] }
                    }
                })
                .collect()
        });
        heard.extend(answers);
    }
    let r = report(&plan, &heard);
    if args.iter().any(|a| a == "--json") {
        println!("{}", serde_json::to_string_pretty(&r)?);
        return Ok(());
    }
    println!("meant  {}\nheard  {}\nscore  {}   ({listens} listens in {rounds} rounds)\n", r.meant, r.heard, r.score);
    for w in &r.words {
        let what = match (&w.verdict, &w.slip) {
            (Verdict::Slip, Some(s)) => format!("{:?} at {}", s.kind, s.at.iter().filter_map(|&i| w.aksharas.get(i as usize)).map(|a| a.text.as_str()).collect::<Vec<_>>().join(" ")),
            _ => String::new(),
        };
        println!("{:7} {:5.2}s  {} ({})  {} ({})  {what}", format!("{:?}", w.verdict), w.start, w.meant, roman(&w.meant, lang), w.heard, roman(&w.heard, lang));
    }
    Ok(())
}
