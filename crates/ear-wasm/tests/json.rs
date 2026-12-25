//! What JavaScript sees: JSON text in, JSON text out, and a clear error in place of a panic.

use serde_json::{json, Value};

fn value(text: Result<String, String>) -> Value {
    serde_json::from_str(&text.unwrap()).unwrap()
}

const LINE: [(&str, &str, f64, f64); 3] = [("ನಮ್ಮ", "ನಮ್ಮ", 0.0, 0.4), ("ಹಳ್ಳಿ", "ಹಲ್ಲಿ", 0.5, 0.9), ("ದೂರ", "ದೂರ", 1.0, 1.4)];

/// Runs every round. The whole line hides the slip, a shorter listen shows it. `lost`: the listens to the slip fail.
fn check(plan: &str, lost: bool) -> Value {
    let mut heard: Vec<Value> = vec![];
    loop {
        let probes = value(ear_wasm::next(plan, &json!(heard).to_string()));
        if probes.as_array().unwrap().is_empty() {
            return value(ear_wasm::report(plan, &json!(heard).to_string()));
        }
        for probe in probes.as_array().unwrap() {
            let Some(from) = probe["span"][0].as_f64() else {
                let words: Vec<Value> = LINE.iter().map(|(meant, _, start, end)| json!({"text": meant, "start": start, "end": end})).collect();
                heard.push(json!({"id": probe["id"], "text": "ನಮ್ಮ ಹಳ್ಳಿ ದೂರ", "words": words}));
                continue;
            };
            let to = probe["span"][1].as_f64().unwrap();
            let said: Vec<&str> = LINE.iter().filter(|(_, _, a, b)| from < (a + b) / 2.0 && (a + b) / 2.0 < to).map(|w| w.1).collect();
            heard.push(if lost && said.contains(&"ಹಲ್ಲಿ") {
                json!({"id": probe["id"], "text": "", "words": [], "failed": true})
            } else {
                json!({"id": probe["id"], "text": said.join(" "), "words": []})
            });
        }
        assert!(heard.len() < 20, "the ear does not stop asking");
    }
}

#[test]
fn a_whole_check_runs_on_json_alone() {
    let plan = ear_wasm::plan("ನಮ್ಮ ಹಳ್ಳಿ ದೂರ", "kn-IN").unwrap();
    let first = value(ear_wasm::next(&plan, "[]"));
    assert_eq!(first, json!([{"id": 0, "span": null, "mode": "transcribe", "keyterms": [], "times": true}]));
    let report = check(&plan, false);
    let verdicts: Vec<&str> = report["words"].as_array().unwrap().iter().map(|w| w["verdict"].as_str().unwrap()).collect();
    assert_eq!(verdicts, ["ok", "slip", "ok"]);
    assert_eq!(report["words"][1]["slip"]["kind"], "retroflex");
    // When its listens fail, nobody knows: the word is in doubt, and the marks say so.
    let report = check(&plan, true);
    assert_eq!(report["words"][1]["verdict"], "unsure");
    assert_eq!((&report["score"], &report["reading"]["in_doubt"], &report["reading"]["correct"]), (&json!(100), &json!([1]), &json!(3)));
}

#[test]
fn a_bad_call_says_what_is_wrong() {
    assert!(ear_wasm::plan("hallo", "de-DE").unwrap_err().contains("de-DE"));
    assert!(ear_wasm::next("{}", "[]").unwrap_err().starts_with("plan: "));
    let plan = ear_wasm::plan("ದೂರ", "kn-IN").unwrap();
    assert!(ear_wasm::report(&plan, "nothing").unwrap_err().starts_with("heard: "));
}
