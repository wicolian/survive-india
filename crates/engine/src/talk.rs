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
/// The answer to a real sentence is one breath: the player listens to it with no time to think.
const IN_REPLY: std::ops::RangeInclusive<usize> = 1..=12;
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

/// One line without the marks that the model puts around it: "\"Cooking?\"", ": Cooking?".
pub fn tidy(text: &str) -> String {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    text.trim_matches(['"', '“', '”', ' ']).trim_start_matches([':', ';', ',', '.', ' ']).to_string()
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
    check_each(&answers, lang, library)?;
    once(answers.iter().chain(&plan.lines).chain([&plan.opening]))?;
    if answers.iter().zip(&plan.lines).any(|(answer, line)| parrots(answer, line)) {
        return Err(Unfit::Copied);
    }
    Ok(answers)
}

/// May each of these be spoken by the person?
pub fn check_each(answers: &[String], lang: Lang, library: &Library) -> Result<(), Unfit> {
    answers.iter().try_for_each(|answer| spoken(answer, lang, TO_HEAR, LONGEST_TO_HEAR, library))
}

/// What is wrong with the three things to say, still in English, in words for the model that wrote them. `person` hears them.
/// On the last try, still reject a reversed size change or a line addressed to the wrong person.
pub fn fault_of(says: [&str; LINES], person: &str, last: bool) -> Option<String> {
    let lines = says.map(words);
    // Even the last try must not turn a complaint into a request for more of the same problem.
    for (problem, worse, need) in [
        (["small", "tight"], ["smaller", "tighter"], "larger"),
        (["big", "large"], ["bigger", "larger"], "smaller"),
    ] {
        for (i, line) in lines.iter().enumerate() {
            let wrong_size = |next: &[String]| {
                next.iter().any(|w| worse.contains(&w.as_str()))
                    || next.windows(2).any(|w| problem.contains(&w[0].as_str()) && matches!(w[1].as_str(), "size" | "one"))
            };
            if line.windows(2).any(|w| w[0] == "too" && problem.contains(&w[1].as_str())) && lines[i + 1..].iter().any(|next| wrong_size(next)) {
                return Some(format!("After \"{}\" ask for a {need} size", says[i]));
            }
        }
    }
    let person = words(person);
    let past = (0..LINES).find(|i| about_the_listener(&lines[*i], &person) || nobody_yet(&lines[..=*i]) || !last && (passes_it_on(&lines[*i]) || nobody_like_that(&lines[..=*i])));
    let thanks = lines.iter().any(|l| l.iter().any(|w| w.starts_with("thank")));
    match past {
        Some(i) => Some(format!(
            "\"{}\" is not said to the {who}. The {who} stands in front of the newcomer, hears everything and is \"you\". Say there what \
             the {who} can do, or ask if it is all right", says[i], who = person.join(" "),
        )),
        None if last => None,
        None => {
            let empty = lines.iter().position(|l| only_announces(l)).map(|i| format!("\"{}\" says nothing yet: say the thing itself there", says[i]));
            let twice = [(0, 1), (0, 2), (1, 2)].into_iter().find(|(a, b)| says_the_same(&lines[*a], &lines[*b]));
            let twice = || twice.map(|(a, b)| format!("\"{}\" and \"{}\" say the same thing: say something new in one of them", says[a], says[b]));
            let priced: Vec<_> = (0..LINES).filter(|i| asks_the_price(&lines[*i])).collect();
            let price = || (priced.len() > 1).then(|| format!(
                "\"{}\" and \"{}\" both ask for the price: ask for it once, and let the other one be the purchase, for example \"One ticket, please\"",
                says[priced[0]], says[priced[1]],
            ));
            let asks = || (thanks && says[2].ends_with('?')).then(|| "after thanks there is nothing to ask: end with the thanks".to_string());
            empty.or_else(twice).or_else(price).or_else(asks)
        }
    }
}

const RELAY: [&str; 4] = ["tell", "inform", "notify", "let"];

/// "Please inform my boss" is no line to say to the boss.
fn about_the_listener(line: &[String], person: &[String]) -> bool {
    let Some(job) = person.last() else { return false };
    (0..line.len().saturating_sub(1)).any(|i| {
        let named = ["the", "my", "our"].contains(&line[i].as_str());
        // "You are my friend" is said to the friend.
        let as_you = i > 0 && ["are", "as", "be"].contains(&line[i - 1].as_str());
        // For the clerk of a school, "tell the school" is a message to the clerk. "I want no insurance" is fine for an insurance agent.
        let sent = i > 0 && RELAY.contains(&line[i - 1].as_str());
        named && !as_you && (line[i + 1] == *job || line[i + 1..].starts_with(person) || sent && person.contains(&line[i + 1]))
    })
}

/// "His dog barks", or "Thank you for waiting" and then "He waited": nobody was named yet, so "he" can only be who hears it.
fn nobody_yet(lines: &[Vec<String>]) -> bool {
    let Some((line, before)) = lines.split_last() else { return false };
    let he = line.first().is_some_and(|w| ["he", "she", "his", "her", "they", "their"].contains(&w.as_str()));
    he && !before.iter().flatten().any(|w| ["my", "our", "a", "an", "the"].contains(&w.as_str()))
}

/// "I will not lend my scooter" and then "She wants to borrow it", or "My wife is at home" and then "He can come now": no line named a
/// man or a woman who fits. There are more words for people than these, so this alone is no proof either.
fn nobody_like_that(lines: &[Vec<String>]) -> bool {
    const HE: [&str; 9] = ["son", "father", "brother", "husband", "uncle", "grandfather", "man", "boy", "dad"];
    const SHE: [&str; 9] = ["daughter", "mother", "sister", "wife", "aunt", "grandmother", "woman", "girl", "mom"];
    const BOTH: [&str; 11] = ["cousin", "friend", "child", "baby", "guest", "colleague", "neighbour", "roommate", "doctor", "driver", "kid"];
    let Some((line, before)) = lines.split_last() else { return false };
    let fit = match line.first().map(String::as_str) {
        Some("he" | "his") => HE,
        Some("she" | "her") => SHE,
        _ => return false,
    };
    !before.iter().flatten().any(|w| fit.contains(&w.as_str()) || BOTH.contains(&w.as_str()))
}

/// "Please tell him to stop", "please inform the residents". Sometimes that is the wish ("ask the teacher to tell my son..."), so this
/// alone is a reason to ask again and no proof.
fn passes_it_on(line: &[String]) -> bool {
    let asks = line.iter().any(|w| w == "please") || matches!(line.first().map(String::as_str), Some("can" | "could" | "will" | "would"));
    asks && line.windows(2).enumerate().any(|(i, two)| {
        let rest = &line[i + 2..];
        match (two[0].as_str(), two[1].as_str()) {
            ("pass", "this" | "it") => rest.first().is_some_and(|w| w == "on"),
            ("tell" | "inform" | "notify" | "ask" | "remind", "him" | "her" | "them") => true,
            ("tell" | "inform" | "notify", "me" | "us") => false,
            ("tell" | "inform" | "notify", _) => !rest.iter().any(|w| w == "to"),
            ("let", who) => !["me", "us"].contains(&who) && rest.iter().any(|w| w == "know"),
            _ => false,
        }
    })
}

/// "I must ask you something" is a line about the talk, and one of three is lost.
fn only_announces(line: &[String]) -> bool {
    line.iter().any(|w| ["ask", "tell", "say", "discuss", "talk"].contains(&w.as_str())) && line.last().is_some_and(|w| w == "something")
}

/// "How much is it?", "What is the fare?", "Can you tell me the price?", "I need to know the rent".
fn asks_the_price(line: &[String]) -> bool {
    let has = |any: &[&str]| line.iter().any(|w| any.contains(&w.as_str()));
    line.windows(2).any(|two| two[0] == "how" && two[1] == "much")
        || has(&["price", "cost", "fare", "rate", "rent"]) && (line.first().is_some_and(|w| w == "what") || has(&["tell", "know"]))
}

/// "You can come now", "Please come now". Two words that carry the meaning are the least that can say a thing twice.
fn says_the_same(a: &[String], b: &[String]) -> bool {
    const SMALL: [&str; 46] = [
        "i", "me", "my", "we", "us", "our", "you", "your", "he", "she", "it", "him", "her", "his", "they", "them", "this", "that", "a", "an", "the", "is", "am", "are",
        "was", "be", "do", "does", "did", "not", "no", "can", "could", "will", "would", "please", "to", "for", "of", "in", "on", "at", "with", "and", "have", "has",
    ];
    let carry = |l: &[String]| l.iter().filter(|w| !SMALL.contains(&w.as_str())).cloned().collect::<Vec<_>>();
    let (a, b) = (carry(a), carry(b));
    let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    let both = short.iter().filter(|w| long.contains(w)).count();
    both >= 2 && both * 3 >= short.len() * 2
}

/// "Your" and "with you" in the polite and the close form, as the words start. A space ends a word. "You" alone is not here: a
/// request can name it.
fn yours(lang: Lang) -> &'static [&'static str] {
    match lang {
        Lang::Kn => &["ನಿಮ್ಮ", "ನಿಮಗ", "ನಿನ್ನ", "ನಿನಗ"],
        Lang::Hi => &["आपक", "आपस", "तुम्ह"],
        Lang::Ta => &["உங்க", "உன்"],
        Lang::Te => &["మీ ", "మీకు", "మీతో", "నీ ", "నీకు", "నీతో"],
        Lang::Mr => &["तुमच", "तुम्हाल"],
        Lang::Bn => &["আপনার", "আপনাক", "তোমার", "তোমাক"],
        Lang::Ml => &["നിങ്ങളുട", "നിങ്ങൾക്ക", "നിങ്ങളോട", "നിന്റെ"],
        Lang::Gu => &["તમાર", "તમને"],
        Lang::Pa => &["ਤੁਹਾ"],
        Lang::Od => &["ଆପଣଙ୍କ", "ତୁମ"],
        _ => &[],
    }
}

/// "Can he stay with me?" came back as "can he stay with you?". `plain` is the line in English.
pub fn swaps_the_sides(plain: &str, line: &str, lang: Lang) -> bool {
    let (plain, line) = (words(plain), words(line));
    let has = |terms: &[&str]| plain.iter().any(|w| terms.contains(&w.as_str()));
    // "You helped my daughter" allows "you", but it still needs "my" if the other choice is "your".
    let possessives: &[&str] = match lang {
        Lang::Kn => &["ನನ್ನ", "ನಮ್ಮ"],
        Lang::Hi => &["मेरा", "मेरी", "मेरे", "हमारा", "हमारी", "हमारे"],
        Lang::Ta => &["என்", "எனது", "எங்க", "எங்கள்"],
        Lang::Te => &["నా", "మా", "మన"],
        Lang::Mr => &["माझा", "माझी", "माझे", "माझ्या", "आमचा", "आमची", "आमचे"],
        Lang::Bn => &["আমার", "আমাদের"],
        Lang::Ml => &["എന്റെ", "ഞങ്ങളുടെ", "നമ്മുടെ"],
        Lang::Gu => &["મારો", "મારી", "મારું", "મારા", "અમારા", "અમારી"],
        Lang::Pa => &["ਮੇਰਾ", "ਮੇਰੀ", "ਮੇਰੇ", "ਸਾਡਾ", "ਸਾਡੀ", "ਸਾਡੇ"],
        Lang::Od => &["ମୋ", "ମୋର", "ଆମ", "ଆମର"],
        _ => &[],
    };
    let lost_mine = has(&["my", "our"]) && !line.iter().any(|w| possessives.contains(&w.as_str()));
    !has(&["your", "yours"]) && (lost_mine || !has(&["you", "please"]))
        && line.iter().any(|w| yours(lang).iter().any(|y| format!("{w} ").starts_with(y)))
}

/// "I", "my" and "me". Whoever gives a sentence back turns them round, so they say nothing about it.
fn mine(lang: Lang) -> &'static [&'static str] {
    match lang {
        Lang::Kn => &["ನಾನು", "ನನ್ನ", "ನನಗೆ", "ನಮ್ಮ", "ನಮಗೆ"],
        Lang::Hi => &["मैं", "मेरा", "मेरी", "मेरे", "मुझे", "हम", "हमारा", "हमारी", "हमारे", "हमें"],
        Lang::Ta => &["நான்", "என்", "எனக்கு", "எங்க", "எங்களுக்கு", "நாங்க"],
        Lang::Te => &["నేను", "నా", "నాకు", "మా", "మాకు"],
        Lang::Mr => &["मी", "माझा", "माझी", "माझे", "मला", "आम्ही", "आम्हाला"],
        Lang::Bn => &["আমি", "আমার", "আমাকে", "আমাদের"],
        Lang::Ml => &["ഞാൻ", "എന്റെ", "എനിക്ക്", "ഞങ്ങളുടെ"],
        Lang::Gu => &["હું", "મારો", "મારી", "મારું", "મને", "અમારા"],
        Lang::Pa => &["ਮੈਂ", "ਮੇਰਾ", "ਮੇਰੀ", "ਮੇਰੇ", "ਮੈਨੂੰ"],
        Lang::Od => &["ମୁଁ", "ମୋର", "ମୋତେ", "ଆମର"],
        _ => &[],
    }
}

/// Is most of what the player said in this answer, with something around it? "I see that you will be late tomorrow". A question asks
/// for more, so it does not count.
fn gives_back(answer: &str, said: &str, lang: Lang) -> bool {
    let told: String = answer.split_inclusive(['?', '!', '.', '।']).filter(|part| !part.ends_with('?')).collect();
    let (told, mut said) = (words(&told), words(said));
    said.retain(|w| !mine(lang).contains(&w.as_str()));
    let taken = said.iter().filter(|s| told.iter().any(|t| alike(t, s))).count();
    taken >= 2 && taken * 3 >= said.len() * 2
}

/// The person's answer to what the player really said. `before`: all that the person said so far.
pub fn check_reply(text: &str, said: &str, before: &[&str], plan: &Draft, lang: Lang, library: &Library) -> Result<String, Unfit> {
    let text = tidy(text);
    spoken(&text, lang, IN_REPLY, LONGEST_TO_HEAR, library)?;
    let known = plan.lines.iter().map(String::as_str).chain([said]).chain(before.iter().copied());
    match () {
        _ if known.into_iter().any(|other| same(&text, other)) => Err(Unfit::Copied),
        _ if parrots(&text, said) || before.iter().any(|b| parrots(&text, b) || gives_back(&text, b, lang)) => Err(Unfit::Copied),
        // A line that the player said before, or that they say next.
        _ if plan.lines.iter().any(|line| parrots(&text, line)) => Err(Unfit::Copied),
        // "Please give me leave tomorrow", "Yes, I give you leave tomorrow": a yes to the last line takes its words.
        _ if !plan.lines.last().is_some_and(|wish| same(wish, said)) && gives_back(&text, said, lang) => Err(Unfit::Copied),
        _ => Ok(text),
    }
}

/// Is a sentence of this answer mostly what the player said, as a statement or as a question? "Water is leaking? Since when?" is
/// how a parrot talks. To take up one word ("Tomorrow? The plumber comes at ten") is how people talk.
pub fn parrots(answer: &str, said: &str) -> bool {
    let said = words(said);
    let most = |part: &str| {
        let part = words(part);
        let taken = part.iter().filter(|a| said.iter().any(|s| alike(a, s))).count();
        taken >= 2 && taken * 5 >= part.len() * 3
    };
    most(answer) || answer.split(['?', '!', '.', '।']).any(most)
}

/// Another ending is the same word: "leaking" and "leaking?" differ at the end in most languages of the street.
fn alike(a: &str, b: &str) -> bool {
    let start = a.chars().zip(b.chars()).take_while(|(x, y)| x == y).count();
    a == b || start >= 3 && start * 3 >= a.chars().count().max(b.chars().count()) * 2
}

/// The words of a slip are this near or nearer. Two words of everyday speech that have nothing to do with each other are 0.4 or more
/// apart, short ones less: "my" and "of the house" are 0.29 in Kannada. So one near word alone says nothing.
const TRIED: f64 = 0.35;

/// Did the player try to say this line? `said` is what the first listen wrote. When less than half of the line is in it, or when most
/// of it is other words, it is a sentence of their own. Then no sound of it says anything about the line, and nobody is told that a
/// word was wrong.
pub fn tried(line: &str, said: &str, lang: Lang) -> bool {
    let (line, said) = (words(line), words(said));
    // A bad try at a word is still a try, so this is a little wider than a slip. Each word that was said counts for one word.
    let mut pairs: Vec<(f64, usize, usize)> = vec![];
    for (i, word) in line.iter().enumerate() {
        pairs.extend(said.iter().enumerate().map(|(j, s)| (strict_ear::compare(word, s, lang).distance.into(), i, j)).filter(|p| p.0 <= TRIED));
    }
    pairs.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut mine, mut theirs) = (vec![], vec![]);
    for (_, i, j) in pairs {
        if !mine.contains(&i) && !theirs.contains(&j) {
            mine.push(i);
            theirs.push(j);
        }
    }
    let there = mine.len();
    there > 0 && there * 2 >= line.len() && said.len() - there <= there
}

/// Asked to say one word again, did they say something new? A sentence with no word that is near the asked one is not a try at it.
pub fn something_else(word: &str, said: &str, lang: Lang) -> bool {
    let said = words(said);
    said.len() > 1 && said.iter().all(|s| f64::from(strict_ear::compare(word, s, lang).distance) > TRIED)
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
    /// The lines that the player said. A line that they skipped is not one of them.
    #[serde(default)]
    said: [bool; LINES],
    /// Other things that the person answered since the last line.
    #[serde(default)]
    asides: u8,
}

/// So often in a row the person answers something else than the line. Then the line is asked for.
const ASIDES: u8 = 2;

/// What happens after the player spoke.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Step {
    /// Most of the line was not there. The same line once more.
    Again,
    /// It was another sentence, and it fits this talk. The person answers it, and the same line comes next.
    Aside,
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

    /// The lines that were not said, from 0.
    pub fn missed(&self) -> Vec<usize> {
        (0..LINES).filter(|i| !self.said[*i]).collect()
    }

    /// The talk came to its end and a line was skipped: the first one of them is the line to say now.
    pub fn back(&mut self) {
        if self.over() {
            self.at = self.missed().first().copied().unwrap_or(LINES);
        }
    }

    fn goes(&mut self, said: bool) -> Step {
        let done = self.at;
        self.waiting = None;
        self.asides = 0;
        self.said[done] |= said;
        self.at = (done + 1..LINES).find(|i| !self.said[*i]).unwrap_or(LINES);
        Step::Goes(done)
    }

    /// After [`Step::Again`]: the player said something else. `fits` is what the model says about it, and it only counts a few
    /// times in a row, so the talk cannot stay at one line for ever.
    pub fn other(&mut self, fits: bool) -> Step {
        if !fits || self.asides >= ASIDES {
            return Step::Again;
        }
        self.asides += 1;
        Step::Aside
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
        self.goes(true)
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
                    self.goes(true)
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
                self.goes(true)
            }
        })
    }

    /// The player does not want to say it now. `None`: the talk is over. A line that was said, with one word in doubt, was said.
    /// A line that the person understood in another way was not.
    pub fn carry_on(&mut self) -> Option<Step> {
        let said = self.waiting.as_ref().is_some_and(|w| w.why == Why::Doubt);
        (!self.over()).then(|| self.goes(said))
    }
}
