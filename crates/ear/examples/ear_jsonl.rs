//! The crate as a pipe, for the lab: one JSON request on each line of standard
//! input, one JSON answer on each line of standard output.
//!
//! `{"op":"plan","meant":"...","lang":"kn-IN"}`, and the same way `next`,
//! `report` (with `plan` and `heard`), `compare` (with `heard`), `rivals`,
//! `roman`, `aksharas` and `rupees`.

use serde_json::{json, Value};
use std::io::{BufRead, Write};
use strict_ear::*;

fn answer(line: &str) -> Result<Value, Box<dyn std::error::Error>> {
    let v: Value = serde_json::from_str(line)?;
    let text = |k: &str| v[k].as_str().unwrap_or("").to_string();
    let lang = || serde_json::from_value::<Lang>(v["lang"].clone());
    let plan_of = || serde_json::from_value::<Plan>(v["plan"].clone());
    let heard = || serde_json::from_value::<Vec<ProbeResult>>(v["heard"].clone());
    Ok(match v["op"].as_str().unwrap_or("") {
        "plan" => json!(plan(&text("meant"), lang()?)),
        "next" => json!(next(&plan_of()?, &heard()?)),
        "report" => json!(report(&plan_of()?, &heard()?)),
        "compare" => {
            let c = compare(&text("meant"), &text("heard"), lang()?);
            json!({ "same": c.same(), "near": c.near(), "distance": c.distance, "cost": c.cost, "differences": c.differences })
        }
        "rivals" => json!(rivals(&text("meant"), lang()?)),
        "roman" => json!(roman(&text("meant"), lang()?)),
        "aksharas" => json!(aksharas(&text("meant"), lang()?)),
        op => return Err(format!("no such op: {op}").into()),
    })
}

fn main() {
    let mut out = std::io::stdout().lock();
    for line in std::io::stdin().lock().lines().map_while(Result::ok) {
        let v = answer(&line).unwrap_or_else(|e| json!({ "error": e.to_string() }));
        if writeln!(out, "{v}").and_then(|_| out.flush()).is_err() {
            return;
        }
    }
}
