//! How well does Document AI read the street? Counts the words of the kept readings against the truth. Costs nothing.
//!
//! `cargo run -p reach --example accuracy`

use serde::Deserialize;
use std::collections::BTreeMap;
use strict_ear::{compare, Lang};

#[derive(Deserialize)]
struct Photo {
    truth: Vec<String>,
    readings: Vec<Vec<(String, f64)>>,
}

/// Indian words and numbers of a line, apart.
fn split(line: &str) -> (Vec<&str>, Vec<&str>) {
    let parts = line.split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || "।॥←".contains(c)).filter(|w| !w.is_empty());
    let (numbers, words): (Vec<&str>, Vec<&str>) = parts.partition(|w| w.chars().all(|c| c.is_ascii_digit()));
    (words.into_iter().filter(|w| w.chars().any(|c| ('\u{900}'..'\u{D80}').contains(&c))).collect(), numbers)
}

/// How many of `truth` are in `read`. Each word counts once.
fn found(truth: &[&str], read: &[&str], same: impl Fn(&str, &str) -> bool) -> usize {
    let mut left = read.to_vec();
    truth.iter().filter(|t| left.iter().position(|r| same(t, r)).map(|i| left.remove(i)).is_some()).count()
}

fn main() {
    let photos: BTreeMap<String, Photo> = serde_json::from_str(include_str!("../fixtures/readings.json")).unwrap();
    println!("| Photo | Words | Right, each of 3 readings | Same sound | Numbers right |\n|---|---|---|---|---|");
    let (mut all, mut total) = ([0; 3], 0);
    let (mut sure, mut unsure) = ([0; 2], [0; 2]);
    for (name, photo) in &photos {
        let lang = lang_of(name);
        let truth: Vec<_> = photo.truth.iter().map(|l| split(l)).collect();
        let words: Vec<&str> = truth.iter().flat_map(|t| t.0.clone()).collect();
        let numbers: Vec<&str> = truth.iter().flat_map(|t| t.1.clone()).collect();
        let (mut right, mut sound, mut money) = (vec![], vec![], vec![]);
        for (n, reading) in photo.readings.iter().enumerate() {
            let read: Vec<_> = reading.iter().map(|(l, _)| split(l)).collect();
            let seen: Vec<&str> = read.iter().flat_map(|t| t.0.clone()).collect();
            let digits: Vec<&str> = read.iter().flat_map(|t| t.1.clone()).collect();
            let hits = found(&words, &seen, |a, b| a == b);
            all[n] += hits;
            right.push(hits.to_string());
            sound.push(found(&words, &seen, |a, b| a == b || compare(a, b, lang).same()).to_string());
            money.push(found(&numbers, &digits, |a, b| a == b).to_string());
            for ((read, _), (_, confidence)) in read.iter().zip(reading) {
                let group = if *confidence >= 0.9 { &mut sure } else { &mut unsure };
                group[0] += found(read, &words, |a, b| a == b);
                group[1] += read.len();
            }
        }
        total += words.len();
        println!("| {name} | {} | {} | {} | {} of {} |", words.len(), right.join(", "), sound.join(", "), money.join(", "), numbers.len());
    }
    let share = |n: usize, of: usize| format!("{n} of {of} ({:.0}%)", 100.0 * n as f64 / of as f64);
    println!("\nAll photos: {}, {}, {}", share(all[0], total), share(all[1], total), share(all[2], total));
    println!("Words in lines that Document AI is sure of: {} right", share(sure[0], sure[1]));
    println!("Words in the other lines: {} right", share(unsure[0], unsure[1]));

    // The first look, by the same truth. What it shows and what is not on the sign counts against it.
    let looks: BTreeMap<String, Vec<Vec<(String, String)>>> = serde_json::from_str(include_str!("../fixtures/glances.json")).unwrap();
    println!("\n| First look | Words | Right, each of 3 | Shown, each of 3 |\n|---|---|---|---|");
    let (mut hits, mut shown) = (0, 0);
    for (name, readings) in &looks {
        let truth = &photos[name].truth;
        let words: Vec<&str> = truth.iter().flat_map(|l| split(l).0).collect();
        let (mut right, mut all) = (vec![], vec![]);
        for blocks in readings {
            let blocks: Vec<(&str, &str)> = blocks.iter().map(|(tag, text)| (tag.as_str(), text.as_str())).collect();
            let lines = reach::written(&blocks, lang_of(name));
            let read: Vec<&str> = lines.iter().flat_map(|l| split(l).0).collect();
            let n = found(&words, &read, |a, b| a == b);
            (hits, shown) = (hits + n, shown + read.len());
            right.push(n.to_string());
            all.push(read.len().to_string());
        }
        println!("| {name} | {} | {} | {} |", words.len(), right.join(", "), all.join(", "));
    }
    println!("\nWords of the first look that are on the sign: {}", share(hits, shown));
}

fn lang_of(name: &str) -> Lang {
    match &name[name.len() - 2..] {
        "kn" => Lang::Kn,
        "ta" => Lang::Ta,
        _ => Lang::Hi,
    }
}
