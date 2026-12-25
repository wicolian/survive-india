//! `read_street` against real answers of Sarvam, kept in `fixtures/answers`.

use reach::{Error, Get, Lesson, Part, Place, Reach};
use sarvam::{NetError, Request, Response, Transport};
use serde_json::{json, Value};
use std::cell::{Cell, RefCell};
use std::future::{ready, Future};
use std::rc::Rc;
use strict_ear::Lang;

/// Gives the kept answers back, in the order of the recording.
struct Replay {
    left: RefCell<Vec<Value>>,
    asked: RefCell<Vec<String>>,
    clock: Cell<u64>,
}

impl Replay {
    fn of(name: &str) -> Rc<Replay> {
        let file = format!("{}/fixtures/answers/{name}.json", env!("CARGO_MANIFEST_DIR"));
        Replay::with(serde_json::from_slice(&std::fs::read(file).unwrap()).unwrap())
    }

    fn with(left: Vec<Value>) -> Rc<Replay> {
        Rc::new(Replay { left: left.into(), asked: RefCell::default(), clock: Cell::new(0) })
    }

    fn answer(&self, url: &str) -> Result<Response, NetError> {
        let path = url.splitn(4, '/').nth(3).unwrap();
        self.asked.borrow_mut().push(path.into());
        if path.ends_with("/status") {
            return Ok(Response::whole(200, r#"{"status":"completed"}"#));
        }
        let mut left = self.left.borrow_mut();
        let at = left.iter().position(|a| a["path"] == path).ok_or(NetError(format!("no kept answer for {path}")))?;
        Ok(Response::whole(200, left.remove(at)["body"].to_string()))
    }

    fn asked(&self, what: &str) -> usize {
        self.asked.borrow().iter().filter(|p| p.ends_with(what)).count()
    }
}

impl Transport for Replay {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        self.answer(&r.url)
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        // Time limits never win. Only the short waits between two questions pass.
        let short = ms < 5000;
        self.clock.set(self.clock.get() + if short { ms as u64 } else { 0 });
        async move {
            if short { ready(()).await } else { std::future::pending().await }
        }
    }
    fn now_ms(&self) -> u64 {
        self.clock.get()
    }
}

impl Get for Replay {
    async fn get(&self, url: &str, _: &[(&'static str, String)]) -> Result<Response, NetError> {
        self.answer(url)
    }
}

async fn read(net: &Rc<Replay>, lang: Lang) -> Result<Lesson, Error> {
    let photo = [0xFF, 0xD8, 0xFF, 0xE0];
    Reach::new(net.clone(), "a key").read_street(&photo, lang, Lang::En).await.map(|r| r.value)
}

fn digits(s: &str) -> String {
    s.chars().filter(char::is_ascii_digit).collect()
}

#[tokio::test]
async fn a_menu_becomes_dishes_with_their_prices_and_lines_to_say() {
    let lesson = read(&Replay::of("menu-kn"), Lang::Kn).await.unwrap();
    assert_eq!(lesson.place, Place::Menu);
    assert_eq!(lesson.items.len(), 34);
    let coffee = lesson.items.iter().find(|i| i.text == "ಕಾಫಿ 8").unwrap();
    assert_eq!((coffee.roman.as_str(), coffee.meaning.as_str()), ("kaaphi 8", "Coffee 8"));
    for item in &lesson.items {
        assert_eq!(digits(&item.text), digits(&item.meaning), "{item:?}");
    }
    // The misread name of the shop is the only line that Document AI is sure of, so the dishes are shown as guesses.
    assert!(!coffee.sure);

    assert_eq!(lesson.say.len(), 3);
    assert_eq!(lesson.say[0].text, "ಒಂದು ಇಡ್ಲಿ ವಡ ಕೊಡಿ");
    assert_eq!(lesson.items[lesson.say[0].about as usize].text, "ಇಡ್ಲಿ ವಡ 25");
    for say in &lesson.say {
        assert!(!say.text.chars().any(|c| c.is_ascii_alphanumeric()), "{say:?}");
        assert!(!say.roman.is_empty() && !say.meaning.is_empty());
    }
}

#[tokio::test]
async fn one_word_on_a_wall_is_enough() {
    let lesson = read(&Replay::of("toilet-hi"), Lang::Hi).await.unwrap();
    assert_eq!(lesson.place, Place::Toilet);
    assert_eq!(lesson.items[0].text, "← पुरुष");
    assert!(lesson.say.iter().any(|s| s.text == "पुरुष शौचालय कहाँ है?"));
}

/// 105B wrote four lines about the joke on the auto. Prism gave three of them a low chance ("Who wrote the saree line?").
#[tokio::test]
async fn a_line_that_makes_no_sense_there_is_not_taught() {
    let net = Replay::of("auto-ta");
    let written = net.left.borrow().iter().find(|a| a["path"] == "v2/chat/completions").unwrap()["body"].to_string();
    let lesson = read(&net, Lang::Ta).await.unwrap();
    let from_model = |t: &str| written.contains(t) && lesson.items.iter().all(|i| i.text != t);
    let taught: Vec<&str> = lesson.say.iter().map(|s| s.text.as_str()).filter(|t| from_model(t)).collect();
    assert_eq!(taught, ["சமத்து என்றால் என்ன அர்த்தம்?"]);
    // The sign's own words take the free places.
    assert_eq!(lesson.say.len(), 3);
    assert_eq!(lesson.say[1].text, lesson.items[0].text);
}

/// The third paid reading of the same menu: Document AI copied the English column.
#[tokio::test]
async fn a_menu_read_in_english_gives_no_lesson() {
    let net = Replay::of("menu-kn-only-english");
    assert_eq!(read(&net, Lang::Kn).await, Err(Error::Unclear));
    assert_eq!(net.asked("translate") + net.asked("completions"), 0);
}

#[tokio::test]
async fn a_sign_in_another_script_is_named() {
    let answer = read(&Replay::of("auto-ta"), Lang::Kn).await;
    assert_eq!(answer, Err(Error::NoWords { seen: Some(Lang::Ta) }));
}

/// Seen live: Mayura joined two lines of a sign, and each meaning after them moved up by one.
#[tokio::test]
async fn a_price_never_moves_to_another_dish() {
    let job = |path: &str, body: Value| json!({"path": format!("doc-ai/v1/job/{path}"), "body": body});
    let line = |text: &str| json!({"text": text});
    let translated = |text: &str| json!({"path": "translate", "body": {"translated_text": text}});
    let net = Replay::with(vec![
        job("extract", json!({"job_id": "one"})),
        job("one/results", json!({"result": {"lines": [line("ಇಡ್ಲಿ 25"), line("ವಡೆ 10"), line("ಕಾಫಿ 8")]}})),
        translated("Idli 25 Vada\n10\nCoffee 8"),
        translated("Idli 25"),
        translated("Vada 10"),
        translated("Coffee 8"),
        translated("Idli"),
        translated("Vada"),
        translated("Coffee"),
    ]);
    let lesson = read(&net, Lang::Kn).await.unwrap();
    let meanings: Vec<&str> = lesson.items.iter().map(|i| i.meaning.as_str()).collect();
    assert_eq!(meanings, ["Idli 25", "Vada 10", "Coffee 8"]);
    // No model answered here, and the dishes themselves are still worth saying.
    let say: Vec<_> = lesson.say.iter().map(|s| (s.text.as_str(), s.meaning.as_str())).collect();
    assert_eq!(say, [("ಇಡ್ಲಿ", "Idli"), ("ವಡೆ", "Vada"), ("ಕಾಫಿ", "Coffee")]);
}

#[tokio::test]
async fn a_file_that_is_no_photo_is_never_sent() {
    let net = Replay::with(vec![]);
    let answer = Reach::new(net.clone(), "a key").read_street(b"<svg>", Lang::Kn, Lang::En).await;
    assert!(matches!(answer, Err(Error::File(_))));
    assert!(net.asked.borrow().is_empty());
}

/// Sarvam with its real pace, on a clock that jumps: `parse` and `extract` are ready after so many milliseconds.
struct Paced {
    start: tokio::time::Instant,
    parse: u64,
    extract: u64,
}

impl Paced {
    fn answer(&self, url: &str) -> Response {
        let body = match url.splitn(4, '/').nth(3).unwrap() {
            "doc-ai/v1/job/parse" => json!({"job_id": "parse"}),
            "doc-ai/v1/job/extract" => json!({"job_id": "extract"}),
            "doc-ai/v1/job/parse/status" => self.status(self.parse),
            "doc-ai/v1/job/extract/status" => self.status(self.extract),
            "doc-ai/v1/job/parse/results" => {
                let blocks = json!([{"layout_tag": "headline", "text": "ಕಾಫಿ ಬಾರ್"}, {"layout_tag": "image", "text": "ಇದು ಒಂದು ಅಂಗಡಿ."}]);
                json!({"documents": [{"pages": [{"blocks": blocks}]}]})
            }
            "doc-ai/v1/job/extract/results" => json!({"result": {"lines": [{"text": "ಕಾಫಿ 8"}]}}),
            "translate" => json!({"translated_text": "Coffee 8"}),
            _ => json!({}),
        };
        Response::whole(200, body.to_string())
    }

    fn status(&self, ready: u64) -> Value {
        json!({"status": if self.now_ms() >= ready { "completed" } else { "running" }})
    }
}

impl Transport for Paced {
    async fn send(&self, r: Request) -> Result<Response, NetError> {
        Ok(self.answer(&r.url))
    }
    fn sleep(&self, ms: u32) -> impl Future<Output = ()> + 'static {
        tokio::time::sleep(std::time::Duration::from_millis(ms as u64))
    }
    fn now_ms(&self) -> u64 {
        self.start.elapsed().as_millis() as u64
    }
}

impl Get for Paced {
    async fn get(&self, url: &str, _: &[(&'static str, String)]) -> Result<Response, NetError> {
        Ok(self.answer(url))
    }
}

/// What the player sees, and after how many milliseconds.
async fn watch(parse: u64, extract: u64) -> Vec<(u64, String)> {
    let start = tokio::time::Instant::now();
    let seen = RefCell::new(vec![]);
    let reach = Reach::new(Paced { start, parse, extract }, "a key");
    let tell = |part: Part| {
        let text = match part {
            Part::Glance(looks) => format!("glance {}", looks.iter().map(|l| l.text.as_str()).collect::<Vec<_>>().join("|")),
            Part::Items(items) => format!("items {}={}", items[0].text, items[0].meaning),
        };
        seen.borrow_mut().push((start.elapsed().as_millis() as u64, text));
    };
    reach.read_street_live(&[0xFF, 0xD8, 0xFF, 0xE0], Lang::Kn, Lang::En, tell).await.unwrap();
    seen.into_inner()
}

#[tokio::test(start_paused = true)]
async fn the_first_words_come_long_before_the_lesson_and_never_after_it() {
    let usual = watch(1000, 4000).await;
    let texts: Vec<&str> = usual.iter().map(|(_, t)| t.as_str()).collect();
    // The description of the photo is not on the sign.
    assert_eq!(texts, ["glance ಕಾಫಿ ಬಾರ್", "items ಕಾಫಿ 8=", "items ಕಾಫಿ 8=Coffee 8"]);
    assert!(usual[0].0 <= 1500, "{usual:?}");
    assert!((4000..=4500).contains(&usual[1].0), "{usual:?}");

    // A first look that is late would put rough words over the good ones.
    let late = watch(9000, 2000).await;
    assert!(late.iter().all(|(_, t)| t.starts_with("items")), "{late:?}");
}
