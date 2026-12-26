//! "Practise your own talk": the player's own wish becomes a short talk with one person.
//!
//! The model only writes words. This file decides if those words may be used ([`check_plan`], [`check_answers`]), who speaks
//! next, what a slip does, and when the talk is over ([`Talk`]).

use crate::voice::{echoes, in_script};
use crate::{one_form, right_in_the_line, Library};
use serde::{Deserialize, Serialize};
use strict_ear::{Lang, Proof, Report, Verdict, WordReport};

/// The player says exactly this many lines.
pub const LINES: usize = 3;
/// Words in a line to say. One word is no line, and a long one cannot be said at the first try.
const TO_SAY: std::ops::RangeInclusive<usize> = 2..=8;
const LONGEST_TO_SAY: usize = 80;
/// The person speaks in short lines too: each letter costs money, and the player has to follow.
const TO_HEAR: std::ops::RangeInclusive<usize> = 1..=14;
const LONGEST_TO_HEAR: usize = 110;
const LONGEST_ROLE: usize = 40;
const LONGEST_GOAL: usize = 110;
const LONGEST_MEANING: usize = 200;

/// What the model planned, before any check.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Draft {
    /// Who the person is, and what the talk must reach: both in the player's language.
    pub role: String,
    pub goal: String,
    pub opening: String,
    pub lines: Vec<String>,
}

/// Why words of the model were refused.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Unfit {
    /// Not three lines, or not one answer for each of them.
    Count,
    Length,
    /// Letters of another language.
    Script,
    /// Digits. The voice reads them in its own way, and the ear cannot check them.
    Number,
    Marks,
    Insult,
    /// One line stands there twice, or the person says the player's own line.
    Copied,
}

fn tidy(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ").trim_matches(['"', '“', '”', ' ']).to_string()
}

fn words(text: &str) -> Vec<String> {
    one_form(text).split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || c == '।').filter(|w| !w.is_empty()).map(str::to_lowercase).collect()
}

fn same(a: &str, b: &str) -> bool {
    words(a) == words(b) || echoes(a, b) || echoes(b, a)
}

fn plain(text: &str, longest: usize) -> Result<(), Unfit> {
    match text.chars().count() {
        n if n < 2 || n > longest => Err(Unfit::Length),
        // No markup, no links, no second line.
        _ if text.chars().any(|c| "{}[]()<>*_#`/\\@|=\"\n\r".contains(c)) => Err(Unfit::Marks),
        _ => Ok(()),
    }
}

/// A line that is spoken in the language of the street.
fn spoken(text: &str, lang: Lang, count: std::ops::RangeInclusive<usize>, longest: usize, library: &Library) -> Result<(), Unfit> {
    plain(text, longest)?;
    match () {
        _ if !count.contains(&words(text).len()) => Err(Unfit::Length),
        _ if text.chars().any(char::is_numeric) => Err(Unfit::Number),
        _ if !in_script(text, lang) => Err(Unfit::Script),
        _ if library.insults(text, lang) => Err(Unfit::Insult),
        _ => Ok(()),
    }
}

/// Words for the eyes of the player, in the player's language.
pub fn check_shown(text: &str, ui: Lang, longest: usize, library: &Library) -> Result<(), Unfit> {
    plain(text, longest)?;
    match () {
        _ if !in_script(text, ui) => Err(Unfit::Script),
        _ if library.insults(text, ui) => Err(Unfit::Insult),
        _ => Ok(()),
    }
}

/// The meaning of a spoken line. A name can keep its own letters, so the script is free here.
pub fn check_meaning(text: &str, ui: Lang, library: &Library) -> Result<(), Unfit> {
    plain(text, LONGEST_MEANING)?;
    if library.insults(text, ui) { Err(Unfit::Insult) } else { Ok(()) }
}

/// May this plan become a talk? Gives it back with clean spaces.
pub fn check_plan(draft: Draft, lang: Lang, ui: Lang, library: &Library) -> Result<Draft, Unfit> {
    let plan = Draft { role: tidy(&draft.role), goal: tidy(&draft.goal), opening: tidy(&draft.opening), lines: draft.lines.iter().map(|l| tidy(l)).collect() };
    if plan.lines.len() != LINES {
        return Err(Unfit::Count);
    }
    check_shown(&plan.role, ui, LONGEST_ROLE, library)?;
    check_shown(&plan.goal, ui, LONGEST_GOAL, library)?;
    check_lines(&plan.opening, &plan.lines, lang, library).map_err(|(why, _)| why)?;
    Ok(plan)
}

/// The first line of the person and the lines to say. A refusal names the line, so that it can be written again.
pub fn check_lines(opening: &str, lines: &[String], lang: Lang, library: &Library) -> Result<(), (Unfit, String)> {
    spoken(opening, lang, TO_HEAR, LONGEST_TO_HEAR, library).map_err(|why| (why, opening.to_string()))?;
    for line in lines {
        spoken(line, lang, TO_SAY, LONGEST_TO_SAY, library).map_err(|why| (why, line.clone()))?;
    }
    let opening = opening.to_string();
    once(lines.iter().chain([&opening])).map_err(|why| (why, opening.clone()))
}

/// The person's answer after each line of a good plan.
pub fn check_answers(answers: &[String], plan: &Draft, lang: Lang, library: &Library) -> Result<Vec<String>, Unfit> {
    let answers: Vec<String> = answers.iter().map(|a| tidy(a)).collect();
    if answers.len() != LINES {
        return Err(Unfit::Count);
    }
    for answer in &answers {
        spoken(answer, lang, TO_HEAR, LONGEST_TO_HEAR, library)?;
    }
    once(answers.iter().chain(&plan.lines).chain([&plan.opening]))?;
    Ok(answers)
}

/// What the person says to a wrong word: a line with that word in it, and never the player's own line.
pub fn check_funny(text: &str, heard: &str, line: &str, lang: Lang, library: &Library) -> Result<String, Unfit> {
    let text = tidy(text);
    spoken(&text, lang, TO_HEAR, LONGEST_TO_HEAR, library)?;
    // People put an ending on the word, so the start of it is enough.
    let stem: String = one_form(heard).chars().take(heard.chars().count().saturating_sub(1).max(2)).collect();
    match () {
        _ if !one_form(&text).contains(&stem) => Err(Unfit::Copied),
        _ if echoes(&text, line) => Err(Unfit::Copied),
        _ => Ok(text),
    }
}

fn once<'a>(lines: impl Iterator<Item = &'a String>) -> Result<(), Unfit> {
    let all: Vec<&String> = lines.collect();
    let twice = (0..all.len()).any(|i| all[..i].iter().any(|other| same(all[i], other)));
    if twice { Err(Unfit::Copied) } else { Ok(()) }
}

/// How often the player is asked for one word in a gentle language in a whole talk. The same as in a ride.
const QUESTIONS: u8 = 2;
/// Tries to repair one word. Then the talk goes on, and the word is on the card.
const REPAIRS: u8 = 2;

/// Why the talk waits for one word.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    /// Only the word cut out alone sounded different. Nobody is blamed: this try decides.
    Doubt,
    /// The person did hear another word.
    Repair,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Waiting {
    pub word: String,
    pub why: Why,
    tries: u8,
}

/// A word for the card at the end.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Watch {
    pub word: String,
    pub heard: String,
    /// The player said it right in the end.
    pub fixed: bool,
}

/// Where the talk is. It goes to the phone and back under a seal.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Talk {
    /// The line to say now, from 0. [`LINES`]: the talk is over.
    pub at: usize,
    pub waiting: Option<Waiting>,
    pub watch: Vec<Watch>,
    questions: u8,
}

/// What happens after the player spoke.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Step {
    /// Most of the line was not there. The same line once more.
    Again,
    /// Say this one word once more.
    Ask,
    /// The person understood another word, and acts on it. The player repairs the word.
    Wrong { heard: String },
    /// The repair did not work yet: once more.
    Repeat,
    /// The person answers the line with this number. See [`Talk::over`].
    Goes(usize),
}

/// A slip that counts. One that only the word cut out alone has is a question.
fn proven(w: &WordReport) -> bool {
    w.verdict == Verdict::Slip && w.proof != Some(Proof::Alone)
}

impl Talk {
    pub fn over(&self) -> bool {
        self.at >= LINES
    }

    fn goes(&mut self) -> Step {
        self.waiting = None;
        self.at += 1;
        Step::Goes(self.at - 1)
    }

    fn note(&mut self, w: &WordReport) {
        if !self.watch.iter().any(|x| x.word == w.meant) {
            self.watch.push(Watch { word: w.meant.clone(), heard: w.heard.clone(), fixed: false });
        }
    }

    fn wait(&mut self, w: &WordReport, why: Why) {
        self.waiting = Some(Waiting { word: w.meant.clone(), why, tries: 0 });
    }

    /// The player said the line. `changed` tells if what was heard is a real word with another meaning. In a gentle language
    /// `report` went through [`crate::gentle`], so there no slip is proven yet.
    pub fn said(&mut self, report: &Report, gentle: bool, changed: impl Fn(&WordReport) -> bool) -> Step {
        let there = report.words.iter().filter(|w| matches!(w.verdict, Verdict::Ok | Verdict::Slip | Verdict::Unsure)).count();
        // The same share as in the ride: with less, it was another sentence, and no test of these sounds.
        if (there as f32) < report.words.len() as f32 * 0.34 {
            return Step::Again;
        }
        report.words.iter().filter(|w| proven(w)).for_each(|w| self.note(w));
        if let Some(w) = report.words.iter().find(|w| proven(w) && changed(w)) {
            self.wait(w, Why::Repair);
            return Step::Wrong { heard: w.heard.clone() };
        }
        // One thing at a time: never a question next to a slip that counts.
        if !report.words.iter().any(proven) && (!gentle || self.questions < QUESTIONS) {
            let asks = |w: &&WordReport| w.verdict == Verdict::Slip && (!gentle || changed(w) || !right_in_the_line(report, w));
            if let Some(w) = report.words.iter().find(asks) {
                self.questions += 1;
                self.wait(w, Why::Doubt);
                return Step::Ask;
            }
        }
        self.goes()
    }

    /// The player said the word that the talk waits for. `None`: it waits for no word. A word that nobody can tell is never
    /// blamed, and the talk goes on.
    pub fn repeated(&mut self, report: &Report, changed: impl Fn(&WordReport) -> bool) -> Option<Step> {
        let Waiting { word, why, tries } = self.waiting.clone()?;
        let slip = report.words.iter().find(|w| proven(w)).filter(|_| report.words.len() == 1);
        let right = !report.words.is_empty() && report.words.iter().all(|w| w.verdict == Verdict::Ok);
        Some(match (why, slip) {
            (Why::Doubt, Some(w)) => {
                self.note(w);
                if changed(w) {
                    self.wait(w, Why::Repair);
                    Step::Wrong { heard: w.heard.clone() }
                } else {
                    self.goes()
                }
            }
            (Why::Repair, Some(_)) if tries + 1 < REPAIRS => {
                self.waiting = Some(Waiting { word, why, tries: tries + 1 });
                Step::Repeat
            }
            _ => {
                if right {
                    self.watch.iter_mut().filter(|w| w.word == word).for_each(|w| w.fixed = true);
                }
                self.goes()
            }
        })
    }

    /// The player does not want to say it now. `None`: the talk is over.
    pub fn carry_on(&mut self) -> Option<Step> {
        (!self.over()).then(|| self.goes())
    }
}
