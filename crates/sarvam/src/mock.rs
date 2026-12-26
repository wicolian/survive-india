//! A stand-in for Sarvam. It answers in the shapes of the docs and it can hear: [`speech`] writes text into sound, and
//! the mock's speech-to-text reads it back, also from a piece that was cut out.
//!
//! Like the real one, it is forgiving. In a clip of a whole line it writes the word that was meant (see
//! [`Mock::forgive`]). One word, or two words together, are written as they were said.

use crate::wav::Wav;
use crate::{NetError, Request, Response, Transport};
use serde_json::{json, Value};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, VecDeque};
use std::future::Future;

const RATE: u32 = 16_000;
/// 40 ms for each character.
const CHAR: usize = 640;
/// 160 ms of silence between words.
const GAP: usize = CHAR * 4;
/// Lifts the code points, so that Latin letters are not as quiet as silence.
const LIFT: i32 = 4_096;

/// A clip that the mock can hear.
pub fn speech(text: &str) -> Wav {
    let mut samples = vec![0i16; GAP];
    for word in text.split_whitespace() {
        for c in word.chars() {
            let level = c as i32 + LIFT;
            // The letters of Manipuri are so high that they go round to the negative levels.
            samples.extend(std::iter::repeat_n(u16::try_from(level).unwrap_or(0) as i16, CHAR));
        }
        samples.extend(std::iter::repeat_n(0, GAP));
    }
    Wav { rate: RATE, samples }
}

/// The words in a clip with their times. A character that was cut to less than half is lost.
pub fn hear(clip: &Wav) -> Vec<(String, f32, f32)> {
    let mut words: Vec<(String, f32, f32)> = Vec::new();
    let mut at = 0;
    let mut open = false;
    for run in clip.samples.chunk_by(|a, b| a == b) {
        let (start, end) = (at, at + run.len());
        at = end;
        let c = char::from_u32((run[0] as u16 as i32 - LIFT).max(0) as u32).filter(|c| run[0] != 0 && !c.is_control());
        let Some(c) = c else {
            open = false;
            continue;
        };
        let times = (run.len() + CHAR / 2) / CHAR;
        if times == 0 {
            continue;
        }
        let sec = |n: usize| n as f32 / clip.rate as f32;
        if !open {
            words.push((String::new(), sec(start), 0.0));
            open = true;
        }
        let word = words.last_mut().expect("a word is open");
        word.0.extend(std::iter::repeat_n(c, times));
        word.2 = sec(end);
    }
    words
}

/// A fault to give in place of the next answer on a path.
#[derive(Clone, Debug)]
pub enum Fault {
    Status(u16),
    RetryAfter(f32),
    Network,
    /// Answers with this body and status 200.
    Body(&'static str),
    /// Answers right, but this many milliseconds late.
    Slow(u32),
}

type ChatFn = Box<dyn Fn(&Value) -> String>;

/// A known recording and its word times. Unlike the square waves of speech(),
/// these can pass through a lossy codec. Match whole clips and cuts by their
/// 10 ms volume envelope, never by request order or a hint from the caller.
#[derive(serde::Deserialize)]
pub struct Recording {
    pub wav: String,
    pub words: Vec<(String, f32, f32)>,
}

fn levels(wav: &Wav) -> Vec<f32> {
    wav.samples.chunks(160).map(|c| (c.iter().map(|s| (*s as f32).powi(2)).sum::<f32>() / c.len() as f32).sqrt()).collect()
}

struct Sample {
    levels: Vec<f32>,
    words: Vec<(String, f32, f32)>,
}

impl Sample {
    fn matches(&self, clip: &[f32]) -> Option<(f32, usize)> {
        let power = clip.iter().map(|a| a * a).sum::<f32>();
        if power == 0.0 || clip.is_empty() {
            return None;
        }
        self.levels
            .windows(clip.len())
            .enumerate()
            .filter_map(|(at, part)| {
                let delta = part.iter().zip(clip).map(|(a, b)| (a - b).powi(2)).sum::<f32>() / power;
                (delta < 0.15).then_some((delta, at))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
    }
}

pub struct Mock {
    samples: Vec<Sample>,
    /// Heard word to the word that a forgiving listener writes.
    forgive: RefCell<HashMap<String, String>>,
    /// See [`Mock::strict_only_alone`].
    only_alone: Cell<bool>,
    faults: RefCell<HashMap<String, VecDeque<Fault>>>,
    /// Every request on this path is this slow.
    slow: RefCell<HashMap<String, u32>>,
    translations: RefCell<HashMap<String, String>>,
    chat: RefCell<ChatFn>,
    /// Lines that do not mean what they stand for, when Prism is asked.
    unlike: RefCell<Vec<String>>,
    log: RefCell<Vec<Request>>,
    /// The mock's own clock. Waiting costs no real time.
    clock: std::rc::Rc<Cell<u64>>,
}

impl Default for Mock {
    fn default() -> Mock {
        Mock {
            samples: vec![],
            forgive: RefCell::default(),
            only_alone: Cell::default(),
            faults: RefCell::default(),
            slow: RefCell::default(),
            translations: RefCell::default(),
            chat: RefCell::new(Box::new(|_| "ok".into())),
            unlike: RefCell::default(),
            log: RefCell::default(),
            clock: std::rc::Rc::new(Cell::new(1_000_000)),
        }
    }
}

impl Mock {
    pub fn with_recordings(mut self, files: Vec<Recording>) -> std::io::Result<Self> {
        for file in files {
            let wav = Wav::read(&std::fs::read(file.wav)?)
                .and_then(|w| w.expect_rate(RATE))
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            self.samples.push(Sample { levels: levels(&wav), words: file.words });
        }
        Ok(self)
    }

    fn listen(&self, clip: &Wav) -> Vec<(String, f32, f32)> {
        if self.samples.is_empty() {
            return hear(clip);
        }
        let envelope = levels(clip);
        let pad = envelope.iter().take_while(|x| **x == 0.0).count().min(25);
        let end = envelope.len().saturating_sub(envelope.iter().rev().take_while(|x| **x == 0.0).count().min(25));
        let Some(sound) = envelope.get(pad..end) else {
            return vec![];
        };
        let best = self
            .samples
            .iter()
            .filter_map(|s| s.matches(sound).map(|(d, at)| (d, at, s)))
            .min_by(|a, b| a.0.total_cmp(&b.0));
        let Some((_, at, sample)) = best else {
            return hear(clip);
        };
        let from = at as f32 / 100.0;
        let to = from + sound.len() as f32 / 100.0;
        let offset = pad as f32 / 100.0 - from;
        sample
            .words
            .iter()
            .filter(|(_, a, b)| (from..to).contains(&((a + b) * 0.5)))
            .map(|(word, a, b)| (word.clone(), (a + offset).max(0.0), (b + offset).min(clip.seconds())))
            .collect()
    }

    pub fn forgive(self, said: &str, written: &str) -> Self {
        self.forgive.borrow_mut().insert(said.into(), written.into());
        self
    }

    /// Forgives everywhere, but not in a close listen to one word. That is how a right word said fast can sound too.
    pub fn strict_only_alone(self) -> Self {
        self.only_alone.set(true);
        self
    }

    pub fn translation(self, text: &str, meaning: &str) -> Self {
        self.translations.borrow_mut().insert(text.into(), meaning.into());
        self
    }

    pub fn chat(self, answer: impl Fn(&Value) -> String + 'static) -> Self {
        *self.chat.borrow_mut() = Box::new(answer);
        self
    }

    pub fn unlike(self, lines: &[&str]) -> Self {
        self.unlike.borrow_mut().extend(lines.iter().map(|l| l.to_string()));
        self
    }

    pub fn fault(&self, path: &str, fault: Fault) {
        self.faults.borrow_mut().entry(path.into()).or_default().push_back(fault);
    }

    pub fn slow(&self, path: &str, ms: u32) {
        self.slow.borrow_mut().insert(path.into(), ms);
    }

    /// Moves the clock.
    pub fn pass(&self, ms: u64) {
        self.clock.set(self.clock.get() + ms);
    }

    pub fn calls(&self, path: &str) -> Vec<Request> {
        self.log.borrow().iter().filter(|r| r.url.ends_with(path)).cloned().collect()
    }

    /// The right answer to a request, in Sarvam's shape.
    pub fn answer(&self, r: &Request) -> (u16, Vec<u8>) {
        let refuse = |status: u16, why: &str| {
            let v = json!({"error": {"request_id": "mock", "message": why, "code": "invalid_request_error"}});
            (status, v.to_string().into_bytes())
        };
        let ok = |v: Value| (200, v.to_string().into_bytes());
        if r.header("api-subscription-key").unwrap_or("").is_empty() {
            return refuse(403, "no key");
        }
        // Two keys that show how a refusal looks.
        match r.header("api-subscription-key") {
            Some("sk_wrong_key_of_the_mock") => return refuse(403, "Invalid or missing authentication credentials"),
            Some("sk_empty_key_of_the_mock") => return refuse(402, "No credits"),
            _ => {}
        }
        let path = r.url.splitn(4, '/').nth(3).unwrap_or("");
        let body: Value = serde_json::from_slice(&r.body).unwrap_or_default();
        match path {
            "speech-to-text" => {
                let form = fields(r);
                let Some(clip) = form.get("file").and_then(|b| Wav::read(b).ok()) else {
                    return refuse(400, "the audio cannot be read");
                };
                let text = |k: &str| form.get(k).map(|v| String::from_utf8_lossy(v).into_owned()).unwrap_or_default();
                if text("model") != "saaras:v4" {
                    return refuse(400, "unknown model");
                }
                let mut terms: Vec<String> = serde_json::from_str(&text("keyterms")).unwrap_or_default();
                let all = terms.len();
                terms.sort();
                terms.dedup();
                if terms.len() < all {
                    return refuse(400, "Keyterms must not contain duplicates.");
                }
                let mut words = self.listen(&clip);
                if words.len() > 2 || (self.only_alone.get() && (words.len() > 1 || text("timestamp_granularity") == "word")) {
                    let table = self.forgive.borrow();
                    for w in &mut words {
                        if let Some(fixed) = table.get(&w.0) {
                            w.0.clone_from(fixed);
                        }
                    }
                }
                let line = words.iter().map(|w| w.0.as_str()).collect::<Vec<_>>().join(" ");
                let mut v = json!({"request_id": "mock", "transcript": line, "language_code": text("language_code")});
                if text("timestamp_granularity") == "word" {
                    v["words"] = words.iter().map(|w| json!({"text": w.0, "start": w.1, "end": w.2})).collect();
                }
                ok(v)
            }
            "text-to-speech/stream" => match (body["text"].as_str(), body["output_audio_codec"].as_str()) {
                (None | Some(""), _) => refuse(400, "no text"),
                (Some(t), Some("wav")) => (200, speech(t).write()),
                (Some(t), _) => (200, mp3(t)),
            },
            "voices/clone/stream" => {
                let form = fields(r);
                match (form.get("text"), form.get("ref_audio").and_then(|b| Wav::read(b).ok())) {
                    (Some(t), Some(_)) => (200, mp3(&String::from_utf8_lossy(t))),
                    _ => refuse(400, "exactly one of ref_audio or voice_id must be provided"),
                }
            }
            // Like the real one: it looks at the key first, and then it misses the text.
            "translate" if body["input"].as_str().is_none() => refuse(400, "input: Field required"),
            "translate" => {
                let input = body["input"].as_str().unwrap_or("");
                let known = self.translations.borrow().get(input).cloned();
                let text = known.unwrap_or_else(|| format!("({input})"));
                ok(json!({"request_id": "mock", "translated_text": text, "source_language_code": body["source_language_code"]}))
            }
            "v2/chat/completions" => {
                let text = self.chat.borrow()(&body);
                ok(json!({
                    "id": "mock", "object": "chat.completion", "model": body["model"],
                    "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": text}}],
                    "usage": {"prompt_tokens": 100, "completion_tokens": 20, "total_tokens": 120},
                }))
            }
            // A thought and its line mean the same here, but for the lines of [`Mock::unlike`]. Two sentences in one script are what
            // two people said, and those do not. Only the real one can tell.
            "v2/systemone" => {
                let line = |q: &String| body["state"][q.replacen('q', "line", 1)].as_str().unwrap_or("").to_string();
                let said = |q: &String| body["state"][q.replacen('q', "said", 1)].as_str().unwrap_or("").to_string();
                // Each script of India has 128 places of its own.
                let script = |text: &str| text.chars().find(|c| c.is_alphabetic()).map(|c| u32::from(c) / 128);
                let other = |q: &String| said(q) != line(q) && script(&said(q)) == script(&line(q));
                let sure = |q: &String| (q.clone(), json!({"noul": if self.unlike.borrow().contains(&line(q)) || other(q) { 0.1 } else { 0.9 }}));
                let answers: serde_json::Map<_, _> = body["questions"].as_object().into_iter().flat_map(|q| q.keys()).map(sure).collect();
                ok(json!({"answers": answers, "usage": {"input_tokens": 100, "output_tokens": 0}}))
            }
            _ => refuse(404, "no such path"),
        }
    }
}

/// What the model answers about "Practise your own talk", found by the shape that it is asked for. `None`: another question.
/// The talk is about a tap in Kannada, and about a shirt in every other language, in Hindi words.
pub fn own_talk(body: &Value) -> Option<String> {
    let asks = |field: &str| body["response_format"]["json_schema"]["schema"]["properties"].get(field).is_some();
    let (rules, user) = (body["messages"][0]["content"].as_str().unwrap_or(""), body["messages"][1]["content"].as_str().unwrap_or(""));
    let kannada = rules.contains("Kannada") || user.contains("Kannada");
    let v = if asks("a_kind") {
        let kind = if user.contains("joke") { "no_talk" } else if user.contains("beat") { "harmful" } else { "talk" };
        let (person, goal, say) = match (kind, kannada) {
            ("talk", true) => ("landlord", "Get the tap repaired tomorrow", ["The tap in our house is broken", "A lot of water is leaking", "Please get it repaired tomorrow"]),
            ("talk", false) => ("shopkeeper", "Change the shirt for a bigger one", ["This shirt is small", "I bought it here yesterday", "Please give me a bigger one"]),
            _ => ("-", "-", ["-"; 3]),
        };
        json!({"a_kind": kind, "b_topic": "other", "c_person": person, "d_goal": goal, "e_hello": "Hello, tell me, what happened?", "e_say1": say[0], "e_say2": say[1], "e_say3": say[2]})
    } else if asks("line1") && kannada {
        json!({"hello": "ನಮಸ್ಕಾರ, ಹೇಳಿ, ಏನಾಯ್ತು?", "line1": "ನಮ್ಮ ಮನೆ ನಲ್ಲಿ ಕೆಟ್ಟಿದೆ", "line1b": "ಮನೆ ನಲ್ಲಿ ಸರಿ ಇಲ್ಲ", "line2": "ನೀರು ತುಂಬಾ ಸೋರುತ್ತಿದೆ",
            "line2b": "ತುಂಬಾ ನೀರು ಹೋಗ್ತಿದೆ", "line3": "ದಯವಿಟ್ಟು ನಾಳೆ ಸರಿ ಮಾಡಿಸಿ", "line3b": "ನಾಳೆ ರಿಪೇರಿ ಮಾಡಿಸಿ"})
    } else if asks("line1") {
        json!({"hello": "नमस्ते, बताइए, क्या चाहिए?", "line1": "यह कमीज़ छोटी है", "line1b": "कमीज़ छोटी पड़ती है", "line2": "कल यहीं से ली थी",
            "line2b": "यह कल यहीं ली", "line3": "कृपया बड़ी वाली दीजिए", "line3b": "बड़ी कमीज़ दीजिए"})
    } else if asks("a_role") {
        json!({"a_role": "मकान मालिक", "b_goal": "कल नल ठीक करवाइए"})
    } else if asks("answer1") && kannada {
        json!({"answer1": "ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ ಹೀಗಾಗಿದೆ?", "meaning1": "Oh no, since when is it like this?",
            "answer2": "ಹೌದಾ? ಬಕೆಟ್ ಇಟ್ಟಿದ್ದೀರಾ?", "meaning2": "Really? Did you put a bucket there?",
            "answer3": "ಆಯ್ತು, ಬೆಳಿಗ್ಗೆ ಪ್ಲಂಬರ್ ಬರ್ತಾರೆ", "meaning3": "Fine, the plumber comes in the morning"})
    } else if asks("answer1") {
        json!({"answer1": "अच्छा, कब ली थी आपने?", "meaning1": "I see, when did you buy it?",
            "answer2": "हाँ, याद आया, तो अब?", "meaning2": "Yes, I remember, so what now?",
            "answer3": "ठीक है, अभी निकालता हूँ", "meaning3": "All right, I will take one out now"})
    } else if asks("a_fits") && kannada {
        // The landlord answers the clip and not the plan: a word that no line has comes back in his answer.
        let said = serde_json::from_str::<Value>(user).unwrap_or_default()["they_said"].as_str().unwrap_or("").to_string();
        let (fits, line, meaning) = match () {
            _ if said.contains("ಅಡುಗೆ") => ("yes", "ಅಡುಗೆ ಮನೇಲಾ? ಸರಿ, ನೋಡೋಣ", "In the kitchen? All right, let us see"),
            _ if said.contains("ಕ್ರಿಕೆಟ್") => ("no", "-", "-"),
            _ if said.contains("ನಲ್ಲಿ") => ("yes", "ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ ಹೀಗಾಗಿದೆ?", "Oh no, since when is it like this?"),
            _ if said.contains("ಸೋರು") => ("yes", "ಹೌದಾ? ಬಕೆಟ್ ಇಟ್ಟಿದ್ದೀರಾ?", "Really? Did you put a bucket there?"),
            _ => ("yes", "ಆಯ್ತು, ಬೆಳಿಗ್ಗೆ ಪ್ಲಂಬರ್ ಬರ್ತಾರೆ", "Fine, the plumber comes in the morning"),
        };
        json!({"a_fits": fits, "b_thought": meaning, "c_line": line})
    } else if asks("a_fits") {
        json!({"a_fits": "yes", "b_thought": "All right, I will take one out now", "c_line": "ठीक है, अभी निकालता हूँ"})
    } else if asks("d") && kannada {
        json!({"a": "Hello, tell me, what happened?", "b": "The tap in our house is broken", "c": "A lot of water is leaking", "d": "Please get it repaired tomorrow"})
    } else if asks("d") {
        json!({"a": "Hello, tell me, what do you need?", "b": "This shirt is small", "c": "I bought it here yesterday", "d": "Please give me a bigger one"})
    } else if asks("line") && user.contains("you_heard") {
        json!({"line": "ಮಣೆನಾ? ಮಣೆಗೆ ಯಾಕೆ ನೀರು?", "meaning": "A stool? Why does a stool need water?"})
    } else if asks("b") && user.contains("ಮಣೆ") {
        json!({"a": {"real": true, "meaning": "house"}, "b": {"real": true, "meaning": "low stool"}})
    } else {
        return None;
    };
    Some(v.to_string())
}

/// Not real sound, but it starts like an MP3 and holds the text, so a test can see what was said.
fn mp3(text: &str) -> Vec<u8> {
    let mut b = b"ID3\x04\0\0\0\0\0\0".to_vec();
    b.extend_from_slice(text.as_bytes());
    b.resize(b.len().max(400), 0);
    b
}

/// The parts of a form by name.
pub fn fields(r: &Request) -> HashMap<String, Vec<u8>> {
    let kind = r.header("content-type").unwrap_or("");
    let Some(boundary) = kind.split("boundary=").nth(1).map(|b| format!("--{}", b.trim_matches('"'))) else {
        return HashMap::new();
    };
    let find = |from: usize, what: &[u8]| {
        r.body[from..].windows(what.len()).position(|w| w == what).map(|i| i + from)
    };
    let mut out = HashMap::new();
    let mut at = find(0, boundary.as_bytes());
    while let Some(start) = at {
        let next = find(start + boundary.len(), boundary.as_bytes());
        if let (Some(end), Some(head)) = (next, find(start, b"\r\n\r\n")) {
            let names = String::from_utf8_lossy(&r.body[start..head]).into_owned();
            if let Some(name) = names.split("name=\"").nth(1).and_then(|n| n.split('"').next()) {
                if head + 4 <= end - 2 {
                    out.insert(name.to_string(), r.body[head + 4..end - 2].to_vec());
                }
            }
        }
        at = next;
    }
    out
}

impl Transport for Mock {
    async fn send(&self, request: Request) -> Result<Response, NetError> {
        let path = request.url.splitn(4, '/').nth(3).map(|p| format!("/{p}")).unwrap_or_default();
        self.log.borrow_mut().push(request.clone());
        let fault = self.faults.borrow_mut().get_mut(&path).and_then(VecDeque::pop_front);
        let mut wait = self.slow.borrow().get(&path).copied().unwrap_or(0);
        let answer = match fault {
            Some(Fault::Network) => return Err(NetError("the line is cut".into())),
            Some(Fault::Status(s)) => Response::whole(s, r#"{"error":{"request_id":null,"message":"mock fault","code":"x"}}"#),
            Some(Fault::RetryAfter(s)) => Response { retry_after: Some(s), ..Response::whole(429, "{}") },
            Some(Fault::Body(b)) => Response::whole(200, b),
            other => {
                if let Some(Fault::Slow(ms)) = other {
                    wait = ms;
                }
                let (status, body) = self.answer(&request);
                Response::whole(status, body)
            }
        };
        if wait > 0 {
            self.sleep(wait).await;
        }
        Ok(answer)
    }

    /// Time moves only when everything waits: the sleeper that ends first moves the clock.
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        let clock = self.clock.clone();
        let until = clock.get() + ms as u64;
        let mut idle = 0;
        std::future::poll_fn(move |cx| {
            if clock.get() >= until {
                return std::task::Poll::Ready(());
            }
            // Give the others a few turns first, then let a millisecond pass.
            idle += 1;
            if idle > 3 {
                clock.set(clock.get() + 1);
            }
            cx.waker().wake_by_ref();
            std::task::Poll::Pending
        })
    }

    fn now_ms(&self) -> u64 {
        self.clock.get()
    }
}
