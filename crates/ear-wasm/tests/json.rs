//! What JavaScript sees: JSON text in, JSON text out, and a clear error in place of a panic.

use serde_json::{json, Value};

fn value(text: Result<String, String>) -> Value {
    serde_json::from_str(&text.unwrap()).unwrap()
}

#[test]
fn a_whole_check_runs_on_json_alone() {
    let plan = ear_wasm::plan("ನಮ್ಮ ಹಳ್ಳಿ ದೂರ", "kn-IN").unwrap();
    let first = value(ear_wasm::next(&plan, "[]"));
    assert_eq!(first, json!([{"id": 0, "span": null, "mode": "transcribe", "keyterms": [], "times": true}]));
    // The whole line hides the slip. The word on its own shows it.
    let mut heard = vec![json!({"id": 0, "text": "ನಮ್ಮ ಹಳ್ಳಿ ದೂರ", "words": [
        {"text": "ನಮ್ಮ", "start": 0.0, "end": 0.4}, {"text": "ಹಳ್ಳಿ", "start": 0.5, "end": 0.9}, {"text": "ದೂರ", "start": 1.0, "end": 1.4}]})];
    let second = value(ear_wasm::next(&plan, &json!(heard).to_string()));
    for (probe, text) in second.as_array().unwrap().iter().zip(["ನಮ್ಮ", "ಹಲ್ಲಿ", "ದೂರ"]) {
        heard.push(json!({"id": probe["id"], "text": text, "words": []}));
    }
    let mut lost = heard.clone();
    let heard = json!(heard).to_string();
    assert_eq!(value(ear_wasm::next(&plan, &heard)), json!([]));
    let report = value(ear_wasm::report(&plan, &heard));
    let verdicts: Vec<&str> = report["words"].as_array().unwrap().iter().map(|w| w["verdict"].as_str().unwrap()).collect();
    assert_eq!(verdicts, ["ok", "slip", "ok"]);
    assert_eq!(report["words"][1]["slip"]["kind"], "retroflex");
    // When that listen fails, nobody knows: the word is in doubt, and the marks say so.
    lost[2]["text"] = json!("");
    lost[2]["failed"] = json!(true);
    let report = value(ear_wasm::report(&plan, &json!(lost).to_string()));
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
