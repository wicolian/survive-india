//! All content, read once.

use crate::{heard, pick, tone::Word, HeardLanguage, Manners, Numbers, Scene, Words, EN};
use serde::Deserialize;
use std::collections::{BTreeMap, HashMap};
use strict_ear::{Lang, SlipKind};

mod files {
    include!(concat!(env!("OUT_DIR"), "/content.rs"));
}

/// `content/tips/<ui>.json`
#[derive(Clone, Debug, Deserialize)]
pub struct Tips {
    pub ui: String,
    pub tips: BTreeMap<SlipName, String>,
    /// For the language of the street: a letter, and how to make its sound.
    #[serde(default)]
    pub letters: HashMap<Lang, BTreeMap<String, String>>,
    pub errors: BTreeMap<String, String>,
}

type SlipName = String;

#[derive(Clone, Debug, Deserialize)]
struct PairFile {
    lang: Lang,
    pairs: Vec<Pair>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pair {
    a: String,
    b: String,
    a_meaning: String,
    b_meaning: String,
}

/// A line of `content/again/<lang>.json`.
#[derive(Clone, Debug)]
pub struct Again {
    pub text: String,
    pub meaning: Words,
}

/// The error names of the HTTP contract.
pub const ERRORS: [&str; 6] = ["busy", "budget", "audio", "input", "gone", "server"];

const KINDS: [SlipKind; 9] = [
    SlipKind::Retroflex, SlipKind::Length, SlipKind::Double, SlipKind::Aspiration, SlipKind::Voicing, SlipKind::Vowel,
    SlipKind::Nasal, SlipKind::Sibilant, SlipKind::Other,
];

/// The name of a slip kind in files and in the contract.
pub fn slip_name(kind: SlipKind) -> &'static str {
    match kind {
        SlipKind::Retroflex => "retroflex",
        SlipKind::Length => "length",
        SlipKind::Double => "double",
        SlipKind::Aspiration => "aspiration",
        SlipKind::Voicing => "voicing",
        SlipKind::Vowel => "vowel",
        SlipKind::Nasal => "nasal",
        SlipKind::Sibilant => "sibilant",
        SlipKind::Other => "other",
    }
}

#[derive(Default)]
pub struct Library {
    pub scenes: Vec<Scene>,
    pub numbers: HashMap<Lang, Numbers>,
    /// The words of respect, and of no respect.
    pub manners: HashMap<Lang, Manners>,
    /// `content/stories/strong.json`: strong swear words, for the lessons only. The ride never asks for them.
    pub(crate) strong: HashMap<Lang, Vec<String>>,
    /// `content/tone/meanings.json`: the English meaning of a word of respect, and the same in the player's languages.
    word_meanings: HashMap<String, Words>,
    /// `state` of each language in lab/human/languages.json. `None` without the file.
    proven: Option<HashMap<Lang, bool>>,
    /// `content/again`: a sentence that is not in the ride, for a word that can slip there.
    again: HashMap<(Lang, String), Vec<Again>>,
    /// The languages that Sarvam hears and does not speak, by name.
    pub heard: Vec<HeardLanguage>,
    tips: HashMap<String, Tips>,
    /// English meanings of the words that the content worker listed.
    meanings: HashMap<(Lang, String), String>,
    /// The two words of each pair of `content/pairs`.
    pairs: Vec<(Lang, String, String)>,
    /// Files that were left out, and why.
    pub problems: Vec<String>,
}

impl Library {
    /// The content of this repo. A bad file is left out and named in `problems`: one bad scene must not stop the street.
    pub fn built_in() -> Library {
        Library::read(files::SCENES, files::NUMBERS, files::TIPS, files::PAIRS).with_manners(files::TONE).with_proof(files::PROOF).with_heard(files::GENTLE, files::REPORT).with_again(files::AGAIN).with_strong(files::STORIES)
    }

    /// `content/again`. The word must be in its sentence, and the sentence must not be a line of a ride. Else it is left out,
    /// and the app does not make the offer for that word. `content/validate.mjs` holds the finer rules.
    pub fn with_again(mut self, files: Files) -> Library {
        #[derive(Deserialize)]
        struct Meanings {
            texts: HashMap<String, Words>,
        }
        #[derive(Deserialize)]
        struct File {
            lang: Lang,
            lines: Vec<Row>,
        }
        #[derive(Deserialize)]
        struct Row {
            word: String,
            text: String,
            en: String,
        }
        let (meanings, lists): (Vec<_>, Vec<_>) = files.iter().copied().partition(|(name, _)| *name == "meanings");
        let mut texts: HashMap<String, Words> = HashMap::new();
        for (_, m) in parse::<Meanings>("again", &meanings, &mut self.problems) {
            texts.extend(m.texts);
        }
        for (name, f) in parse::<File>("again", &lists, &mut self.problems) {
            for Row { word, text, en } in f.lines {
                let met = self.scenes.iter().filter(|s| s.lang == f.lang).any(|s| {
                    s.hints.iter().any(|h| h.text == text) || s.lines.values().flatten().any(|l| l.text == text)
                });
                if met || !strict_ear::plan(&text, f.lang).words.iter().any(|w| w.meant == word) {
                    self.problems.push(format!("again/{name}: {word}: not a new sentence with this word"));
                    continue;
                }
                let mut meaning = texts.get(&en).cloned().unwrap_or_default();
                meaning.insert(EN.into(), en);
                self.again.entry((f.lang, word)).or_default().push(Again { text, meaning });
            }
        }
        self
    }

    /// A sentence that was not in the ride, with this word in it.
    pub fn again(&self, lang: Lang, word: &str) -> Option<&Again> {
        self.again.get(&(lang, word.to_string()))?.first()
    }

    /// Reserve the first line for the ride. Alternate the other two on each opening,
    /// even when the player left without speaking or the ear could not tell.
    pub fn practice(&self, lang: Lang, word: &str, opened: usize) -> Option<&Again> {
        let lines = self.again.get(&(lang, word.to_string()))?.get(1..)?;
        if lines.is_empty() { return None; }
        lines.get(opened.checked_sub(1)? % lines.len())
    }

    /// The meaning of a word that was heard in the place of another one, when our scenes know the two and both carry the same
    /// ending here: "maneya" and "maNeya" are "mane" and "maNe" with "ya", of the house and of the stool.
    pub fn heard_with_an_ending(&self, lang: Lang, meant: &str, heard: &str) -> Option<&Words> {
        let traps = self.scenes.iter().filter(|s| s.lang == lang).flat_map(|s| &s.traps);
        traps.filter(|t| meant.strip_prefix(t.meant.as_str()).is_some_and(|end| heard.strip_prefix(t.heard.as_str()) == Some(end))).map(|t| &t.meaning).next()
    }

    /// `content/stories/strong.json`. Each language has its own words and the ones of every street.
    pub fn with_strong(mut self, files: Files) -> Library {
        #[derive(Deserialize)]
        struct Strong {
            every: Vec<String>,
            words: HashMap<Lang, Vec<String>>,
        }
        for (name, s) in parse::<Strong>("stories", files, &mut self.problems) {
            for (lang, own) in s.words {
                // A price that is heard a little wrong must never start a fight.
                let price = |w: &String| self.numbers.get(&lang).is_some_and(|n| n.near(w)) || w.starts_with(crate::voice::rupees(lang));
                let (bad, good): (Vec<_>, Vec<_>) = own.into_iter().chain(s.every.clone()).partition(price);
                self.problems.extend(bad.iter().map(|w| format!("stories/{name}: a word of {lang:?} is too close to a price ({} letters)", w.chars().count())));
                self.strong.insert(lang, good);
            }
        }
        self
    }

    /// `content/tone`. A language without a good file has no list: then only the model labels the tone.
    pub fn with_manners(mut self, files: Files) -> Library {
        #[derive(Deserialize)]
        struct Meanings {
            texts: HashMap<String, Words>,
        }
        let (meanings, lists): (Vec<_>, Vec<_>) = files.iter().copied().partition(|(name, _)| *name == "meanings");
        for (_, m) in parse::<Meanings>("tone", &meanings, &mut self.problems) {
            self.word_meanings.extend(m.texts);
        }
        for (name, m) in parse::<Manners>("tone", &lists, &mut self.problems) {
            let hints = self.scenes.iter().filter(|s| s.lang == m.lang).flat_map(|s| &s.hints);
            let bad = m.problems(&hints.flat_map(|h| [Some(&h.text), h.mixed.as_ref()]).flatten().map(String::as_str).collect::<Vec<_>>());
            if bad.is_empty() {
                self.manners.insert(m.lang, m);
            }
            self.problems.extend(bad.iter().map(|b| format!("tone/{name}: {b}")));
        }
        self
    }

    pub fn read(scenes: Files, numbers: Files, tips: Files, pairs: Files) -> Library {
        let mut lib = Library::default();
        for n in parse::<Numbers>("numbers", numbers, &mut lib.problems) {
            lib.numbers.insert(n.1.lang, n.1);
        }
        for (name, t) in parse::<Tips>("tips", tips, &mut lib.problems) {
            let missing = KINDS.iter().map(|k| slip_name(*k)).filter(|k| !t.tips.contains_key(*k));
            let missing: Vec<&str> = missing.chain(ERRORS.into_iter().filter(|e| !t.errors.contains_key(*e))).collect();
            if !missing.is_empty() {
                lib.problems.push(format!("tips/{name}: missing {}", missing.join(", ")));
            }
            lib.tips.insert(t.ui.clone(), t);
        }
        for (_, f) in parse::<PairFile>("pairs", pairs, &mut lib.problems) {
            for p in f.pairs {
                lib.pairs.push((f.lang, p.a.clone(), p.b.clone()));
                lib.meanings.insert((f.lang, p.a), p.a_meaning);
                lib.meanings.insert((f.lang, p.b), p.b_meaning);
            }
        }
        for (name, s) in parse::<Scene>("scenes", scenes, &mut lib.problems) {
            let Some(numbers) = lib.numbers.get(&s.lang) else {
                lib.problems.push(format!("scenes/{name}: no numbers file for its language"));
                continue;
            };
            let mut bad = s.problems(numbers);
            if s.id != name {
                bad.push("id: must be the name of the file".into());
            }
            if bad.is_empty() {
                lib.scenes.push(s);
            } else {
                lib.problems.extend(bad.iter().map(|b| format!("scenes/{name}: {b}")));
            }
        }
        lib
    }

    /// Does a line of the character hold an insult, or a "you" without respect? Every language has its list, and English
    /// has a short one here, because the meanings are in English.
    pub fn insults(&self, text: &str, lang: Lang) -> bool {
        const EN_WORDS: [&str; 14] = [
            "idiot", "idiots", "stupid", "fool", "fools", "moron", "dumb", "shut up", "damn", "bloody", "useless", "rascal", "donkey", "loafer",
        ];
        (lang == Lang::En && EN_WORDS.iter().any(|w| Manners::says(text, w)))
            || self.manners.get(&lang).and_then(|m| m.find_rude(text)).is_some()
    }

    /// `lab/human/languages.json`, which the tests with real people write.
    pub fn with_proof(mut self, file: Option<&str>) -> Library {
        #[derive(Deserialize)]
        struct Proof {
            languages: HashMap<Lang, Entry>,
        }
        #[derive(Deserialize)]
        struct Entry {
            state: String,
        }
        match file.map(serde_json::from_str::<Proof>) {
            Some(Ok(p)) => self.proven = Some(p.languages.into_iter().map(|(lang, e)| (lang, e.state == "strict")).collect()),
            Some(Err(e)) => self.problems.push(format!("languages.json: {e}")),
            None => {}
        }
        self
    }

    /// `content/gentle` and lab/languages/report.json. A language without a number stays out: nobody may see an answer of the
    /// ear without how good the ear is there.
    pub fn with_heard(mut self, files: Files, report: Option<&str>) -> Library {
        let sets = heard::sets(report.unwrap_or("{}")).unwrap_or_else(|e| {
            self.problems.push(format!("languages/report.json: {e}"));
            vec![]
        });
        for (name, mut l) in parse::<HeardLanguage>("gentle", files, &mut self.problems) {
            l.measured = heard::measured(&sets, &l.lang);
            match l.measured.is_empty() {
                true => self.problems.push(format!("gentle/{name}: nobody measured it")),
                false => self.heard.push(l),
            }
        }
        self.heard.sort_by(|a, b| a.name.cmp(&b.name));
        self
    }

    /// May a slip count at the first hearing? Only where real people proved that the ear blames few right words. A language
    /// that nobody measured is never strict. Without the file it is Kannada, which passed the test of 25 Dec 2026.
    pub fn strict(&self, lang: Lang) -> bool {
        self.proven.as_ref().map_or(lang == Lang::Kn, |p| p.get(&lang).copied().unwrap_or(false))
    }

    pub fn scene(&self, id: &str) -> Option<&Scene> {
        self.scenes.iter().find(|s| s.id == id)
    }

    /// The scene with this name in the city ("auto" or "bengaluru-auto"), or its first one.
    pub fn in_city(&self, city: &str, scene: Option<&str>) -> Option<&Scene> {
        let mut here = self.scenes.iter().filter(|s| s.city == city);
        match scene {
            Some(name) => here.find(|s| s.id == name || s.id.strip_prefix(city).and_then(|r| r.strip_prefix('-')) == Some(name)),
            None => here.next(),
        }
    }

    pub fn numbers(&self, lang: Lang) -> Option<&Numbers> {
        self.numbers.get(&lang)
    }

    /// What a word of respect means, in the player's language when we have it, else in English.
    pub fn word_meaning<'a>(&'a self, word: &'a Word, ui: &str) -> &'a str {
        let own = self.word_meanings.get(&word.en).and_then(|w| w.get(ui));
        own.filter(|m| !m.trim().is_empty()).map_or(&word.en, |m| m)
    }

    /// The line that the player meant, guessed from what plain speech-to-text wrote in free speech, and which of its words have a
    /// near word that we know: the traps of the scene and `content/pairs`. When the transcript holds the odd word of a trap
    /// ("our lizard is far"), the word of the trap was meant ("our village"). Those words come first, then the other words of a
    /// trap: these the street can show. A word that calls the driver is never one of them. The list is empty for most lines, and then there is nothing to listen to again.
    pub fn guess(&self, scene: &Scene, transcript: &str) -> (String, Vec<usize>) {
        let mut line: Vec<String> = strict_ear::plan(transcript, scene.lang).words.into_iter().map(|w| w.meant).collect();
        let mut near: Vec<(u8, usize)> = vec![];
        for (i, word) in line.iter_mut().enumerate() {
            if self.calls(scene.lang, word).is_some() {
                continue;
            }
            let odd = scene.traps.iter().find(|t| t.heard == *word);
            if let Some(t) = odd {
                near.push((0, i));
                word.clone_from(&t.meant);
            } else if scene.traps.iter().any(|t| t.meant == *word) {
                near.push((1, i));
            } else if self.meaning(scene.lang, word).is_some() {
                near.push((2, i));
            }
        }
        near.sort();
        // A word that is there twice is one question.
        let mut words: Vec<usize> = vec![];
        for (_, i) in near {
            if !words.iter().any(|k| line[*k] == line[i]) {
                words.push(i);
            }
        }
        (line.join(" "), words)
    }

    /// The word that calls the driver ("brother"), when this is one or a near word of one ("rice"). People put it in every line and
    /// say it fast, so in free speech it is what was meant.
    pub fn calls(&self, lang: Lang, word: &str) -> Option<&str> {
        let kind = |w: &str| self.manners.get(&lang)?.polite.iter().map(|p| p.native.as_str()).find(|p| *p == w);
        kind(word).or_else(|| {
            self.pairs.iter().filter(|(l, ..)| *l == lang).find_map(|(_, a, b)| if a == word { kind(b) } else if b == word { kind(a) } else { None })
        })
    }

    /// Free speech with "brother" where speech-to-text wrote a near word of it.
    pub fn with_calls(&self, lang: Lang, text: &str) -> String {
        let word = |t: &str| {
            let bare = t.trim_matches(|c: char| c.is_ascii_punctuation() || c == '।');
            self.calls(lang, bare).map_or_else(|| t.to_string(), |c| t.replacen(bare, c, 1))
        };
        text.split_whitespace().map(word).collect::<Vec<_>>().join(" ")
    }

    /// The English meaning of a listed near word.
    pub fn meaning(&self, lang: Lang, word: &str) -> Option<&str> {
        self.meanings.get(&(lang, word.to_string())).map(String::as_str)
    }

    /// A trap word's meaning in the player's language, from any scene.
    pub fn trap_meaning(&self, lang: Lang, word: &str, ui: &str) -> Option<&str> {
        let traps = self.scenes.iter().filter(|s| s.lang == lang).flat_map(|s| &s.traps);
        let words: Option<&Words> = traps.into_iter().find(|t| t.heard == word).map(|t| &t.meaning);
        words.filter(|w| w.contains_key(ui) || ui == EN).map(|w| pick(w, ui))
    }

    /// How to fix the sound, in the player's language when we have it.
    pub fn tip(&self, kind: SlipKind, ui: &str, word_in_roman: &str) -> String {
        let name = slip_name(kind);
        let own = [ui, EN].iter().find_map(|l| self.tips.get(*l)?.tips.get(name));
        own.map_or(english_tip(kind), String::as_str).replace("{word}", word_in_roman)
    }

    /// How to make the one letter that got lost: it is in the syllable that was meant, and nowhere in the word that was
    /// heard. Only in the player's own language, so that two languages never mix on one screen.
    pub fn letter_tip(&self, lang: Lang, ui: &str, syllable: &str, heard: &str) -> Option<&str> {
        let letters = self.tips.get(ui)?.letters.get(&lang)?;
        letters.iter().find(|(l, _)| syllable.contains(l.as_str()) && !heard.contains(l.as_str())).map(|(_, tip)| tip.as_str())
    }

    pub fn error(&self, name: &str, ui: &str) -> String {
        let own = [ui, EN].iter().find_map(|l| self.tips.get(*l)?.errors.get(name));
        own.map_or(english_error(name), String::as_str).to_string()
    }
}

pub type Files<'a> = &'a [(&'a str, &'a str)];

fn parse<T: for<'a> Deserialize<'a>>(kind: &str, files: Files, problems: &mut Vec<String>) -> Vec<(String, T)> {
    let mut good = Vec::new();
    for (name, text) in files {
        match serde_json::from_str(text) {
            Ok(v) => good.push((name.to_string(), v)),
            Err(e) => problems.push(format!("{kind}/{name}: {e}")),
        }
    }
    good
}

fn english_tip(kind: SlipKind) -> &'static str {
    match kind {
        SlipKind::Retroflex => "Curl the tip of your tongue back and touch the roof of your mouth.",
        SlipKind::Length => "Hold the long vowel for two beats, and keep the short one quick.",
        SlipKind::Double => "Stop for a moment on the double sound before you let it go.",
        SlipKind::Aspiration => "Push out a puff of air with the sound.",
        SlipKind::Voicing => "Feel your throat: it hums for g, d and b, and it is still for k, t and p.",
        SlipKind::Vowel => "Listen to the vowel again and copy the shape of the mouth.",
        SlipKind::Nasal => "Let the sound go through your nose.",
        SlipKind::Sibilant => "Move your tongue back a little for sh, and forward for s.",
        SlipKind::Other => "Listen once more, then say {word} slowly.",
    }
}

fn english_error(name: &str) -> &'static str {
    match name {
        "busy" => "The street is crowded. Try again in a moment.",
        "budget" => "The street is closed for today. Come back tomorrow.",
        "audio" => "We could not hear you. Hold the button, speak, then let go.",
        "input" => "Something was missing in that request. Try again.",
        "gone" => "This ride is over. Start a new one.",
        "photo" => "One photo at a time. Give us a few seconds, then show the next one.",
        "words" => "We found no words in this street's script. Try another sign.",
        "unclear" => "This sign is hard for us to read. Try a closer photo.",
        "sarvam_key" => "Sarvam does not know this key. Check it, or use the key of this site.",
        "sarvam_wallet" => "The Sarvam wallet of this key is empty. Fill it, or use the key of this site.",
        _ => "Something broke on our side. Try again.",
    }
}
