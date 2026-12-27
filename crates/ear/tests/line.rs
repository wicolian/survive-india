use serde_json::Value;
use std::collections::HashMap;
use strict_ear::{other_line, Lang};

fn lab(path: &str) -> String {
    std::fs::read_to_string(format!("{}/../../lab/human/{path}", env!("CARGO_MANIFEST_DIR"))).unwrap()
}

fn rows(path: &str) -> Vec<Value> {
    lab(path).lines().map(|l| serde_json::from_str(l).unwrap()).collect()
}

fn text(v: &Value) -> String {
    v.as_str().unwrap().into()
}

/// Real people read a line aloud, and Saaras wrote what it heard: see lab/human. Each clip is held against its own line, and
/// against the line of the next clip, which the person did not say.
#[test]
fn a_line_that_a_real_person_read_is_that_line_and_not_the_next_one() {
    for (lang, lines, answers) in [
        (Lang::Kn, "clips/kn-IN.json", "answers/kn-IN.jsonl"),
        (Lang::Ta, "clips/ta-IN.json", "answers/ta-IN.jsonl"),
        (Lang::Hi, "tune/hi/lines.json", "tune/hi/answers.jsonl"),
    ] {
        let lines: Value = serde_json::from_str(&lab(lines)).unwrap();
        let lines = lines.get("clips").unwrap_or(&lines).as_array().unwrap().iter();
        let lines: HashMap<String, String> = lines.map(|l| (text(&l["id"]), text(&l["text"]))).collect();
        let clips: Vec<(&String, String)> = rows(answers).iter().map(|a| (&lines[a["id"].as_str().unwrap()], text(&a["heard"][0]["text"]))).collect();
        assert!(clips.len() >= 40);
        let mut mixed = 0;
        for (i, (line, said)) in clips.iter().enumerate() {
            let offered: Vec<&str> = (1..6).map(|k| clips[(i + k) % clips.len()].0.as_str()).collect();
            assert!(!other_line(line, said, &offered, lang), "{line} / {said}");
            mixed += usize::from(!other_line(offered[0], said, &offered, lang));
        }
        println!("{lang:?}: {} clips, {mixed} taken for the next line", clips.len());
        assert!(mixed * 20 <= clips.len(), "{lang:?}: {mixed} of {} clips passed as a line that nobody said", clips.len());
    }
    // One word of a real clip was replaced by its near word. That is the line with a slip.
    for a in rows("tune/hi/slip-answers.jsonl") {
        let (line, said) = (text(&a["line"]), text(&a["heard"][0]["text"]));
        assert!(!other_line(&line, &said, &[], Lang::Hi), "{line} / {said}");
    }
}
