//! What the ear of free speech needs to know about a clip, for lab/bench/free.py. One question in each line of the input, as JSON.
//!
//! `{"lang", "whole"}` gives the words that would be heard again, with their places. `{"lang", "meant", "text"}` tells what one
//! listen wrote for a word: `right`, `near` (a known near word) or `other`. `pair` is for a planted slip that is not in our lists: its
//! two words are taken as if they were there.

use engine::Library;
use serde_json::{json, Value};
use std::io::BufRead;
use strict_ear::{compare, hear_word, known, next_careful, plan, report, Lang, ProbeResult};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let library = Library::built_in();
    for line in std::io::stdin().lock().lines() {
        let ask: Value = serde_json::from_str(&line?)?;
        let lang: Lang = serde_json::from_value(ask["lang"].clone())?;
        let pair: Vec<String> = ask["pair"].as_array().into_iter().flatten().filter_map(|w| Some(w.as_str()?.to_string())).collect();
        let known = |word: &str| -> Vec<String> {
            let other = pair.iter().filter(|_| pair.iter().any(|p| p == word)).filter(|p| *p != word).cloned();
            known(word, lang).into_iter().map(String::from).chain(other).collect()
        };
        if let Some(meant) = ask["meant"].as_str() {
            let heard = hear_word(meant, ask["text"].as_str().unwrap_or(""), lang);
            let near = heard.as_ref().filter(|h| !h.with.same()).and_then(|h| known(meant).into_iter().find(|n| compare(n, &h.text, lang).same()));
            let what = match &heard {
                Some(h) if h.with.same() => "right",
                _ if near.is_some() => "near",
                _ => "other",
            };
            println!("{}", json!({"what": what, "near": near, "text": heard.map(|h| h.text)}));
            continue;
        }
        let mut whole: ProbeResult = serde_json::from_value(ask["whole"].clone())?;
        let scene = library.scenes.iter().find(|s| s.lang == lang).ok_or("no scene")?;
        whole.text = library.with_calls(lang, &whole.text);
        whole.words.iter_mut().for_each(|w| w.text = library.with_calls(lang, &w.text));
        let (line, mut words) = library.guess(scene, &whole.text);
        let plan = plan(&line, lang);
        if !pair.is_empty() {
            words = plan.words.iter().position(|w| pair.contains(&w.meant)).into_iter().collect();
        }
        let places = report(&plan, std::slice::from_ref(&whole)).words;
        let probes = next_careful(&plan, std::slice::from_ref(&whole));
        let alone = |i: &usize| {
            let w = &places[*i];
            probes.iter().any(|p| (p.id as usize - 1) % 100 == *i && (p.id > 100 || p.span.is_some_and(|(a, b)| b - a < w.end - w.start + 0.15)))
        };
        let words: Vec<Value> = words.iter().filter(|i| !pair.is_empty() || alone(i)).map(|i| {
            let at = |i: usize| places.get(i).filter(|w| w.end > w.start).map(|w| (w.start, w.end));
            json!({"i": i, "meant": places[*i].meant, "near": known(&places[*i].meant), "at": at(*i), "before": i.checked_sub(1).and_then(at), "after": at(i + 1)})
        }).collect();
        println!("{}", json!({"line": line, "words": words}));
    }
    Ok(())
}
