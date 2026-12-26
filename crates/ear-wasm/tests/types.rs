//! Keeps the TypeScript types of `packages/strict-ear` equal to `crates/ear/src/api.rs`.
//!
//! This test writes one full sample of each type, as TypeScript that uses the hand-written types. The file is in git.
//! - A new or renamed field in api.rs: this file does not compile, or the samples differ from the file in git.
//! - A changed field in types.ts: `npm test` in packages/strict-ear does not type-check the samples.
//!
//! After a change of api.rs: `UPDATE_SAMPLES=1 cargo test -p ear-wasm`, then fix types.ts until `npm test` passes.

use serde::Serialize;
use strict_ear::*;

const FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../packages/strict-ear/test/api-samples.ts");

/// Every variant once. The `match` stops compiling when a variant is added, so the list cannot go stale.
macro_rules! all {
    ($of:ident: $($v:ident),+) => {{
        let _ = |x: $of| match x { $($of::$v => ()),+ };
        [$($of::$v),+]
    }};
}

fn names<T: Serialize>(all: &[T]) -> String {
    let keys: Vec<String> = all.iter().map(|v| format!("{}: true", serde_json::to_string(v).unwrap())).collect();
    format!("{{ {} }}", keys.join(", "))
}

fn samples() -> String {
    let langs = all!(Lang: Kn, Hi, Ta, Te, Ml, Mr, Bn, Gu, Pa, Od, En, Ne, Kok, Mai, Doi, Brx, Sa, As, Sd, Sat, Mni, Ur, Ks);
    let modes = all!(Mode: Transcribe, Verbatim, Translit, Codemix);
    let kinds = all!(SlipKind: Retroflex, Length, Double, Aspiration, Voicing, Vowel, Nasal, Sibilant, Other);
    let verdicts = all!(Verdict: Ok, Slip, Unsure, Missing);
    let proofs = all!(Proof: Alone, Together);

    // No `..` here: a new field must stop this file from compiling.
    let rival = Rival { text: "ಹಲ್ಲಿ".into(), kind: SlipKind::Retroflex, at: vec![1] };
    let plan = Plan { lang: Lang::Kn, meant: "ಹಳ್ಳಿ".into(), words: vec![PlanWord { meant: "ಹಳ್ಳಿ".into(), rivals: vec![rival] }] };
    let whole = Probe { id: 0, span: None, mode: Mode::Transcribe, keyterms: vec![], times: true };
    let cut = Probe { id: 1, span: Some((0.5, 1.25)), mode: Mode::Verbatim, keyterms: vec!["ಹಳ್ಳಿ".into()], times: false };
    let heard = ProbeResult { id: 0, text: "ಹಳ್ಳಿ".into(), words: vec![HeardWord { text: "ಹಳ್ಳಿ".into(), start: 0.5, end: 1.25 }] };
    let word = |slip: Option<Slip>, proof: Option<Proof>| WordReport {
        meant: "ಹಳ್ಳಿ".into(),
        heard: "ಹಲ್ಲಿ".into(),
        verdict: Verdict::Slip,
        start: 0.5,
        end: 1.25,
        slip,
        proof,
        aksharas: vec![AksharaReport { text: "ಹ".into(), ok: true, start: 0.5, end: 0.75 }],
    };
    let slip = Slip { kind: SlipKind::Retroflex, at: vec![1], rival: true };
    let added = vec![AddedWord { text: "ಮತ್ತೆ".into(), at: 1, start: 1.25, end: 1.5 }];
    let reading = Reading { correct: 1, in_doubt: vec![1], skipped: vec![2], changed: vec![0], added, seconds: 1.0, correct_per_minute: 60 };
    let report = Report { lang: Lang::Kn, meant: "ಹಳ್ಳಿ".into(), heard: "ಹಳ್ಳಿ".into(), score: 50, words: vec![word(Some(slip), Some(Proof::Alone)), word(None, None)], reading, measured: false };

    let listen = Listen { words: vec![0], from: 0.5, to: 1.25, mode: Mode::Verbatim, text: "ಹಲ್ಲಿ".into(), roman: "halli".into(), wrote: vec![Some("ಹಲ್ಲಿ".into()), None], failed: true };

    let json = |v: serde_json::Value| serde_json::to_string_pretty(&v).unwrap();
    [
        "// Written by crates/ear-wasm/tests/types.rs from the Rust types. Do not edit.".to_string(),
        "import type { Lang, Listen, Mode, Plan, Probe, ProbeResult, Proof, Report, SlipKind, Verdict } from \"../src/types.js\";".into(),
        "\n/** Every field must be here: an optional field in types.ts that Rust does not send is a fault too. */".into(),
        "type Full<T> = T extends readonly (infer U)[] ? (number extends T[\"length\"] ? Full<U>[] : T) : T extends object ? { [K in keyof T]-?: Full<T[K]> } : T;\n".into(),
        format!("export const langs: Record<Lang, true> = {};", names(&langs)),
        format!("export const modes: Record<Mode, true> = {};", names(&modes)),
        format!("export const kinds: Record<SlipKind, true> = {};", names(&kinds)),
        format!("export const verdicts: Record<Verdict, true> = {};", names(&verdicts)),
        format!("export const proofs: Record<Proof, true> = {};", names(&proofs)),
        format!("export const plan: Full<Plan> = {};", json(serde_json::to_value(&plan).unwrap())),
        format!("export const probes: Full<Probe>[] = {};", json(serde_json::to_value([&whole, &cut]).unwrap())),
        format!("export const heard: Full<ProbeResult> = {};", json(serde_json::to_value(&heard).unwrap())),
        format!("export const listen: Full<Listen> = {};", json(serde_json::to_value(&listen).unwrap())),
        format!("export const report: Full<Report> = {};\n", json(serde_json::to_value(&report).unwrap())),
    ]
    .join("\n")
}

#[test]
fn the_typescript_samples_are_the_rust_types_of_today() {
    let now = samples();
    if std::env::var_os("UPDATE_SAMPLES").is_some() {
        std::fs::write(FILE, &now).unwrap();
    }
    let file = std::fs::read_to_string(FILE).unwrap_or_default();
    assert!(file == now, "api.rs changed. Run: UPDATE_SAMPLES=1 cargo test -p ear-wasm, then fix packages/strict-ear/src/types.ts");
}
