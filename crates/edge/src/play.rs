//! The game API without the web server: what happens for a start, a turn, a drill and a voice copy.

use crate::contract::*;
use crate::desk::{code, spoken_as, Desk, Ear, Feel, Label, Past, Worded};
use crate::sound::{Feeling, Signer, Sound};
use engine::{from_hint, pick, spoken_words, understand, Asked, Day, Fixed, Game, LessonTone, Library, Manners, Moment, Mood, Move, Hint, Said, Says, Scene, Stage, Tone, Tongue, Turn, Word, OFFER, PRICE};
use futures_util::future::{join, join_all, select, Either, FutureExt};
use sarvam::wav::Wav;
use sarvam::{CopyVoice, Cost, Limit, Product, Transport};
use serde::{Deserialize, Serialize};
use std::cell::{Cell, RefCell};
use std::pin::pin;
use strict_ear::{english_number_word, roman_as_people_write as roman, Lang, Report, Verdict};

/// A session ends 15 minutes after it starts.
pub const LIFE_MS: u64 = 15 * 60 * 1000;
/// The meanings of this many slips are looked up for one line.
const MEANINGS: usize = 2;
/// A bid with more words than this is a long line. The price counts as one of them.
const LONG_BID: usize = 5;
/// Under this score of a hundred the player did not try the line of the lesson. A learner's real sorry, badly said, had 50.
const NO_TRY: u8 = 40;
/// So many lines of a first ride are read as they stand, before one has a gap.
const READ_FIRST: u32 = 2;
/// So many lines of a first ride have a gap at most.
const GAPS: usize = 2;

/// One line the player was offered.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Offered {
    pub id: String,
    pub text: String,
    pub meaning: String,
    pub offer: Option<u32>,
    /// A word of an earlier ride, or of this first one, that comes back in this line, as it stands in `text`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recall: Option<String>,
}

/// All that is kept of a play. No sound and no transcript.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Session {
    pub id: String,
    pub ui: String,
    pub started_ms: u64,
    pub game: Game,
    /// Only known words of this scene. They affect the order of hints, never the bargain.
    #[serde(default)]
    pub practice: Vec<String>,
    pub npc: Offered,
    pub say: Vec<Offered>,
    /// The words of the last line that the player read, or the words of our own lists in what they said. A drill or a voice copy must be about one of them.
    #[serde(default)]
    pub words: Vec<String>,
    /// While a word is asked for once more: our own line that the player read. It is not what they said, and it is empty when
    /// they said something of their own.
    #[serde(default)]
    pub held: String,
    /// What the end card teaches about respect. Only words of our own lists, never the player's line.
    #[serde(default)]
    pub manners: Vec<Lesson>,
    /// What the character said, with `{price}` in the place of each number, so that he says nothing twice. Never the player's words.
    #[serde(default)]
    pub said: Vec<String>,
    /// Only in a first ride: what can come back in it.
    #[serde(default)]
    pub memory: Memory,
}

/// The words of our own lines that the player said in a first ride. One of them comes back later in the ride with a gap in its
/// place: see [`Street::from_memory`].
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Memory {
    /// Words that slipped, or that the ear was not sure of.
    missed: Vec<String>,
    /// Words that were right.
    right: Vec<String>,
    /// Words that had their gap.
    asked: Vec<String>,
}

impl Memory {
    fn hear(&mut self, ear: &EarReport) {
        for w in ear.words.iter().filter(|w| w.verdict != Verdict::Missing) {
            let list = if w.verdict == Verdict::Ok && !w.disputed { &mut self.right } else { &mut self.missed };
            if !list.contains(&w.meant) {
                list.push(w.meant.clone());
            }
        }
    }
}

impl Session {
    fn past(&self, tongue: Tongue) -> Past<'_> {
        Past { tongue, said: &self.said }
    }
}

/// The ride that a line answers. The app sends a line at the first pause of the player, and takes it back when they go on: then the
/// whole line comes with the number of the turn that it answers, and the ride goes on from there. `before`: the ride as it was one
/// turn ago.
pub fn answers(now: Session, before: Option<Session>, at: Option<u32>) -> Session {
    match before.filter(|b| at.is_some_and(|at| at != now.game.turn && at == b.game.turn && b.id == now.id)) {
        Some(before) => before,
        None => now,
    }
}

/// A rude word of our list that the player said, and what to say in its place. The word is not there when only the model
/// called the line rude: we do not repeat a word that is not on our list.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Lesson {
    pub said: Option<Word>,
    pub say: Word,
}

/// How the player said it, with the word of our list that shows it.
#[derive(Clone, Debug, Default, PartialEq)]
struct Manner {
    tone: Tone,
    word: Option<Word>,
}

/// What a clip of the player gave.
struct Heard {
    transcript: String,
    said: Said,
    report: Option<Report>,
    /// The character's words, when they were found on the way. The inner `None`: the model was asked and gave nothing good.
    draft: Option<Option<Worded>>,
    manner: Manner,
    /// The player said the line that the app showed, and not something of their own.
    read: bool,
    tongue: Tongue,
}

/// The words that the character answers. Speech-to-text can join two words of a line into another sentence ("where is your
/// house" into "in your house"). When the ear heard each word of the line and nothing more, the player said the line.
fn answered<'a>(line: &'a str, report: &Report, transcript: &'a str) -> &'a str {
    let all = !report.words.is_empty() && report.reading.added.is_empty() && report.words.iter().all(|w| w.verdict == Verdict::Ok);
    if all { line } else { transcript }
}

/// All that the words of an answer depend on. When these are the same, words that were found early still fit.
type Key = (Move, Mood, Feel, Tone, u32, Option<Day>, Tongue);

fn key(turn: &Turn, game: &Game, tone: Tone, tongue: Tongue) -> Key {
    // He is puzzled about a word, and has a line for that, also when he answers the bid behind it.
    let mv = if turn.trap.is_some() { Move::Misheard } else { turn.mv };
    (mv, turn.mood, Feel::of(game.local), tone, game.asked, game.day, tongue)
}

/// The line that the player can say after a rude one.
const SORRY: &str = "sorry";
const TODAY: &str = "today";
const REPLAY: &str = "replay";

fn on_way(scene: &Scene, game: &Game, transcript: &str) -> bool {
    game.day.is_some_and(|day| day.home_request(scene.lang, transcript))
}

pub struct Street<'a, T> {
    pub desk: Desk<'a, T>,
    pub signer: &'a Signer,
}

impl<'a, T: Transport> Street<'a, T> {
    /// In a full minute a turn gets fewer listens than it needs: see [`Desk::with_room`].
    pub fn with_room(self, some: u32, needed: u32) -> Self {
        if some < needed { Street { desk: self.desk.with_room(some), ..self } } else { self }
    }

    /// Opens a scene. It costs nothing: the first line is a fixed one.
    pub fn start(&self, scene: &Scene, id: String, ui: &str, now_ms: u64) -> (Session, TurnOut) {
        self.start_again(scene, id, ui, now_ms, None, vec![])
    }

    pub fn start_again(&self, scene: &Scene, id: String, ui: &str, now_ms: u64, recent: Option<&[Day]>, words: Vec<String>) -> (Session, TurnOut) {
        let lang = code(scene.lang);
        let day = recent.and_then(|days| Day::choose(&id, days));
        let (game, turn) = Game::start_on(scene, day);
        let game = game.gently(!self.desk.library.strict(scene.lang));
        // The id is random, so it can pick the greeting.
        let salt = id.bytes().map(usize::from).sum();
        let npc = match day {
            None => self.fixed_line(scene, &turn, 0, ui, salt, Past::default()),
            Some(d) => Offered {
                id: format!("day-{}", d.name()), text: d.lines().opening[lang].clone(),
                meaning: pick(&d.lines().opening, ui).into(), offer: None, recall: None,
            },
        };
        let practice = if day.is_some() {
            self.desk.library.replay_words(scene, lang, words)
        } else { vec![] };
        let mut session = Session {
            id, ui: ui.into(), started_ms: now_ms, game, practice, npc, say: vec![], words: vec![], held: String::new(), manners: vec![], said: vec![], memory: Memory::default(),
        };
        self.remember(scene, &mut session, turn.price);
        session.say = self.offers(scene, &session);
        let out = self.out(scene, &session, &turn, None);
        (session, out)
    }

    fn scene(&self, session: &Session, now_ms: u64) -> Result<&'a Scene, Failure> {
        if session.game.over() || now_ms.saturating_sub(session.started_ms) > LIFE_MS {
            return Err(Fail::Gone.into());
        }
        self.desk.library.scene(&session.game.scene).ok_or(Fail::Gone.into())
    }

    pub async fn turn(&self, session: &mut Session, clip: &Wav, line: Option<&str>, now_ms: u64) -> Result<TurnOut, Failure> {
        self.turn_with(session, clip, line, now_ms, |_| ()).await
    }

    /// `voice` gets the link of the character's answer as soon as its words are known, so its sound can start before the
    /// rest of the turn is ready. It can come a second time, with another link, when the ear changes the answer.
    pub async fn turn_with(&self, session: &mut Session, clip: &Wav, line: Option<&str>, now_ms: u64, voice: impl Fn(&str)) -> Result<TurnOut, Failure> {
        let scene = self.scene(session, now_ms)?;
        let line = match line {
            Some(id) => Some(session.say.iter().find(|l| l.id == id).cloned().ok_or_else(|| Failure::with(Fail::Input, "no such line in this turn"))?),
            None => None,
        };
        session.game.by_heart(line.as_ref().and_then(|l| l.recall.clone()));
        let told = RefCell::new(String::new());
        let voice = |turn: &Turn, npc: &Offered| {
            let link = self.link(scene, npc, way(turn), false);
            if *told.borrow() != link {
                voice(&link);
                told.replace(link);
            }
        };
        let salt = session.game.turn as usize + 1 + session.id.len() + session.started_ms as usize % 7;
        let start = self.desk.now();
        let doubts = RefCell::new(vec![]);
        let ready = |turn: &Turn, words: Option<&Worded>, key: Key| voice(turn, &self.answer(scene, turn, words, key.4, &session.ui, salt, session.past(key.6)));
        let Heard { transcript, said, report, draft, manner, read, tongue } = match &line {
            Some(l) => self.read_line(scene, session, l, clip, &doubts, ready).await?,
            None => self.free_line(scene, session, clip, None, ready).await?,
        };
        let line = line.filter(|_| read);
        let gap = line.as_ref().and_then(|l| l.recall.clone());
        let ear_ms = self.desk.now().saturating_sub(start) as u32;

        let mut game = session.game.clone();
        let turn = game.step_in_tongue(scene, &said, report.as_ref(), manner.tone, on_way(scene, &game, &transcript), tongue);
        game.heard(&said, &transcript, scene.lang);
        if let Some(report) = &report {
            game.only_a_doubt(&doubts.borrow(), report);
        }
        // The character's words and the meanings of the slips do not need each other.
        let answer = async {
            let from = self.desk.now();
            let worded = match draft {
                Some(words) => words,
                None => {
                    let told = line.as_ref().zip(report.as_ref()).map_or(transcript.as_str(), |(l, r)| answered(&l.text, r, &transcript));
                    self.words(scene, session, key(&turn, &game, manner.tone, tongue), told).await
                }
            };
            self.desk.mark(if worded.is_some() { "words" } else { "fixed" }, from);
            let npc = self.answer(scene, &turn, worded.as_ref(), game.asked, &session.ui, salt, session.past(tongue));
            voice(&turn, &npc);
            npc
        };
        let (npc, ear) = join(answer, async {
            match &report {
                Some(r) => {
                    let from = self.desk.now();
                    let out = self.ear_out(r, &session.ui, ear_ms, Some(scene)).await;
                    self.desk.mark("meanings", from);
                    Some(out)
                }
                None => None,
            }
        })
        .await;
        let heard = (!manner.tone.hurts()).then(|| self.he_heard(scene, &turn, &game, line.as_ref(), &transcript, ear.as_ref(), tongue, &session.ui)).flatten();
        if let Some(report) = &report {
            session.practice.retain(|word| !report.words.iter().any(|w| &w.meant == word && w.verdict != Verdict::Missing));
        }
        if game.day.is_none() {
            session.memory.asked.extend(gap);
            if let Some(ear) = &ear {
                session.memory.hear(ear);
            }
        }
        session.game = game;
        session.npc = npc;
        self.remember(scene, session, turn.price);
        session.held = line.filter(|_| session.game.asking().is_some()).map(|l| l.text).unwrap_or_default();
        session.words = report.map(|r| r.words.into_iter().map(|w| w.meant).collect()).unwrap_or_default();
        if manner.tone.hurts() {
            self.teach(session, scene, manner.word);
        }
        session.say = self.offers(scene, session);
        Ok(TurnOut { tone: Some(manner.tone), heard, ..self.out(scene, session, &turn, ear) })
    }

    async fn words(&self, scene: &Scene, session: &Session, (mv, mood, feel, tone, asked, day, tongue): Key, transcript: &str) -> Option<Worded> {
        self.desk.word(scene, mv, mood, feel, tone, transcript, &session.ui, asked, day, session.past(tongue)).await
    }

    /// Keeps the line that the character says now. The same line with another number is the same line.
    fn remember(&self, scene: &Scene, session: &mut Session, price: Option<u32>) {
        // His answer to a line about something else has a price too, and the turn has none.
        let words = price.or(session.npc.offer).and_then(|p| self.desk.library.numbers(scene.lang)?.say(p));
        session.said.push(words.map_or(session.npc.text.clone(), |w| session.npc.text.replace(w, PRICE)));
    }

    /// The words that the character acted on: what speech-to-text wrote, with the word that the ear heard in its place. One
    /// other word at most: the one that puzzles him or that he asks about, else the first slip that counts. No insult is
    /// shown again.
    #[allow(clippy::too_many_arguments)]
    fn he_heard(&self, scene: &Scene, turn: &Turn, game: &Game, line: Option<&Offered>, transcript: &str, ear: Option<&EarReport>, tongue: Tongue, ui: &str) -> Option<HeardLine> {
        let transcript = transcript.trim();
        if !transcript.chars().any(char::is_alphanumeric) || self.desk.library.insults(transcript, scene.lang) {
            return None;
        }
        let slips = || ear.into_iter().flat_map(|e| &e.words).filter(|w| w.verdict == Verdict::Slip);
        let trap = turn.trap.map(|i| scene.traps[i].meant.as_str());
        let named = slips().find(|w| Some(w.meant.as_str()) == trap)
            .or_else(|| slips().find(|w| game.asking() == Some(&w.meant)))
            .or_else(|| slips().find(|w| w.proof != Some(strict_ear::Proof::Alone)));
        let bare = |t: &str| t.trim_matches(|c: char| c.is_ascii_punctuation() || c == '।').to_string();
        let text = match named {
            Some(w) => transcript.split_whitespace().map(|t| if bare(t) == w.meant { t.replace(&w.meant, &w.heard) } else { t.into() }).collect::<Vec<_>>().join(" "),
            None => transcript.into(),
        };
        let english = named.is_none() && tongue == Tongue::Other && self.desk.library.in_english(scene, transcript);
        // Saaras writes some English in its own letters. Then the line says it all.
        let as_it_is = (english && ui == engine::EN && !transcript.chars().any(|c| c.is_alphabetic() && !c.is_ascii())).then(|| transcript.to_string());
        // The meaning of our own line is true for these words only when each of them was there, and nothing more.
        let whole = named.is_none() && ear.is_some_and(|e| e.reading.added.is_empty() && e.words.iter().all(|w| matches!(w.verdict, Verdict::Ok | Verdict::Unsure) && !w.disputed));
        Some(HeardLine {
            roman: roman(&text, scene.lang),
            text,
            meaning: line.filter(|_| whole).map(|l| l.meaning.clone()).or(as_it_is),
            english,
            wrong: named.map(|w| HeardWrong {
                text: w.heard.clone(),
                roman: w.heard_roman.clone(),
                meaning: w.slip.as_ref().and_then(|s| s.heard_meaning.clone()),
            }),
        })
    }

    fn teach(&self, session: &mut Session, scene: &Scene, said: Option<Word>) {
        let Some(say) = self.desk.library.manners.get(&scene.lang).and_then(|m| m.better(said.as_ref())).cloned() else { return };
        let lesson = Lesson { said, say };
        if !session.manners.contains(&lesson) {
            session.manners.push(lesson);
        }
    }

    /// How the player spoke, in their OWN words. Our lists decide. The model may add a word that the lists do not hold, and
    /// only when that word is in the line. A rude word counts when a second listen writes it too.
    async fn manner(&self, scene: &Scene, clip: &Wav, own: &str, label: Option<&Label>) -> Manner {
        let manners = self.desk.library.manners.get(&scene.lang);
        let clear = manners.zip(self.desk.library.numbers(scene.lang)).map(|(m, n)| m.without_numbers(own, n));
        let own = clear.as_deref().unwrap_or(own);
        let list = manners.and_then(|m| m.find(own));
        let (tone, word, spoken) = match (list, label) {
            (Some(f), _) => (f.tone, Some(f.word.clone()), f.word.native.clone()),
            (None, Some(Label { tone, tone_word: Some(w), .. })) if *tone != Tone::Plain && Manners::says(own, w) => (*tone, None, w.clone()),
            _ => return Manner::default(),
        };
        if tone.hurts() {
            let from = self.desk.now();
            let sure = self.desk.also_hears(clip, scene.lang, &spoken).await;
            self.desk.mark("again", from);
            if !sure {
                return Manner::default();
            }
        }
        Manner { tone: tone.with_loudness(self.desk.loud()), word }
    }

    /// The player reads one of our lines: the ear listens closely while the line is understood, and while the character
    /// already looks for words. Those words hold when the ear changes nothing that they depend on. `ready` gets the turn as
    /// it looks at that moment, when its words are there before the ear is done.
    async fn read_line(
        &self, scene: &Scene, session: &Session, line: &Offered, clip: &Wav, doubts: &RefCell<Vec<String>>,
        ready: impl Fn(&Turn, Option<&Worded>, Key),
    ) -> Result<Heard, Failure> {
        let from = self.desk.now();
        let (plan, heard) = self.desk.first(clip, &line.text, scene.lang).await?;
        self.desk.mark("listen", from);
        let quick = self.desk.first_hearing(strict_ear::report(&plan, &heard));
        let transcript = quick.heard.clone();
        let there = quick.words.iter().filter(|w| matches!(w.verdict, Verdict::Ok | Verdict::Slip)).count();
        let clear = there as f32 / quick.words.len().max(1) as f32;
        // Their own words, and not our line: a "brother" that is in both does not make it ours. To listen closely for the words
        // of our line would find nothing.
        let mostly = there < quick.words.len() && quick.reading.added.len() > there && self.desk.library.strict(scene.lang);
        // An earlier line that they still had in mind is not this one either.
        let offered: Vec<&str> = scene.hints.iter().map(|h| h.text.as_str()).chain(session.say.iter().map(|l| l.text.as_str())).collect();
        let other = line.id != SORRY && strict_ear::other_line(&line.text, &transcript, &offered, scene.lang);
        if (clear < 0.34 || other || (mostly && line.id != SORRY)) && transcript.chars().any(char::is_alphanumeric) {
            let free = self.free_line(scene, session, clip, heard.first().cloned(), ready).await?;
            // Nobody understood it. Then it can be our line after all, said badly, and the ear shows which words were not there.
            if other || !matches!(free.said.act, engine::Act::Unclear) {
                return Ok(free);
            }
            let from = self.desk.now();
            let report = self.desk.first_hearing(self.desk.closer(clip, &plan, heard, Some(self.desk.talk_ms())).await);
            self.desk.mark("ear", from);
            return Ok(Heard { transcript, report: Some(report), draft: None, read: true, ..free });
        }
        let numbers = self.numbers(scene)?;
        let hint = scene.hints.iter().find(|h| h.id == line.id);
        let known = match hint {
            None if matches!(line.id.as_str(), TODAY | REPLAY) && clear >= 0.5 => Some(Said {
                act: engine::Act::Other, place: engine::Place::None, offer: None, doubt: false,
            }),
            Some(h) => from_hint(h, line.offer, clear, &transcript, scene, numbers),
            // Our "sorry" line is no hint of the scene.
            None => (line.id == SORRY && clear >= 0.5).then_some(Said { act: engine::Act::Other, place: engine::Place::None, offer: None, doubt: false }),
        };
        // They said something else than the line. Then the line is not a test of their sounds.
        let test = |said: &Said| clear >= 0.34 || matches!(said.act, engine::Act::Unclear);
        // The words of our line are ours. The words that the player puts between them are the player's.
        let own = |said: &Said| match test(said) && line.id != SORRY && line.id != TODAY {
            true => quick.reading.added.iter().map(|a| a.text.as_str()).collect::<Vec<_>>().join(" "),
            false => transcript.clone(),
        };
        let answer = |said: &Said, report: &Report, tone: Tone| {
            let mut game = session.game.clone();
            let turn = game.step_spoken(scene, said, test(said).then_some(report), tone, on_way(scene, &game, &transcript));
            (key(&turn, &game, tone, Tongue::Street), turn)
        };
        let done = |said, report, draft, manner| Heard { transcript: transcript.clone(), said, report, draft, manner, read: true, tongue: Tongue::Street };

        let closer = pin!(async {
            let from = self.desk.now();
            let mut report = self.desk.first_hearing(self.desk.closer(clip, &plan, heard, Some(self.desk.talk_ms())).await);
            // A listen that got lost can be the one that heard the word right.
            if !self.desk.library.strict(report.lang) && self.desk.lost() == 0 {
                doubts.replace(engine::ask_about_traps(&mut report, scene));
            }
            self.desk.mark("ear", from);
            report
        });
        let ahead = pin!(async {
            let (said, label) = match known {
                Some(said) => (said, None),
                None => self.understood(scene, &session.game, &transcript, numbers).await,
            };
            let manner = self.manner(scene, clip, &own(&said), label.as_ref()).await;
            (said, manner)
        });
        let ((said, manner), closer) = match select(ahead, closer).await {
            Either::Left((said, closer)) => (said, closer),
            Either::Right((report, ahead)) => {
                let (said, manner) = ahead.await;
                let report = test(&said).then_some(report);
                return Ok(done(said, report, None, manner));
            }
        };
        let (guess, turn) = answer(&said, &quick, manner.tone);
        let draft = pin!(self.words(scene, session, guess, answered(&line.text, &quick, &transcript)));
        let (report, draft) = match select(closer, draft).await {
            Either::Left((report, draft)) if answer(&said, &report, manner.tone).0 == guess => {
                let from = self.desk.now();
                let words = draft.await;
                self.desk.mark("draft", from);
                (report, Some(words))
            }
            Either::Left((report, _)) => (report, None),
            Either::Right((words, closer)) => {
                ready(&turn, words.as_ref(), guess);
                let report = closer.await;
                let holds = answer(&said, &report, manner.tone).0 == guess;
                (report, holds.then_some(words))
            }
        };
        let report = test(&said).then_some(report);
        Ok(done(said, report, draft, manner))
    }

    /// The player says something of their own. While the model reads it, the ear hears the words again that have a known near
    /// word, and the character already looks for an answer to what the words alone seem to say. `whole`: the clip was heard
    /// already. No word is counted against the player here: see [`Desk::near_words`].
    async fn free_line(
        &self, scene: &Scene, session: &Session, clip: &Wav, whole: Option<strict_ear::ProbeResult>,
        ready: impl Fn(&Turn, Option<&Worded>, Key),
    ) -> Result<Heard, Failure> {
        let mut whole = match whole {
            Some(w) => w,
            None => {
                let terms: Vec<String> = scene.keyterms.iter().chain(&scene.want.words).filter(|t| t.chars().count() <= 64).take(50).cloned().collect();
                let from = self.desk.now();
                let whole = self.desk.whole(clip, scene.lang, &terms).await?;
                self.desk.mark("listen", from);
                whole
            }
        };
        // "Rice" in place of "brother": from here on he is called brother, for the ear, for the model and on the screen.
        let called = |text: &str| self.desk.library.with_calls(scene.lang, text);
        whole.text = called(&whole.text);
        whole.words.iter_mut().for_each(|w| w.text = called(&w.text));
        let transcript = whole.text.clone();
        let numbers = self.numbers(scene)?;
        let tongue = self.desk.library.tongue(scene, &transcript);
        let step = |said: &Said, report: Option<&Report>, tone: Tone, tongue: Tongue| {
            let mut game = session.game.clone();
            let turn = game.step_in_tongue(scene, said, report, tone, on_way(scene, &game, &transcript), tongue);
            (key(&turn, &game, tone, tongue), turn)
        };
        let from = self.desk.now();
        let puzzled = Cell::new(false);
        let near = async {
            let report = self.desk.near_words(clip, &whole, scene).await;
            let shown = |r: &Report| r.words.iter().any(|w| scene.traps.iter().any(|t| t.meant == w.meant && t.heard == w.heard));
            puzzled.set(report.as_ref().is_some_and(shown));
            if self.desk.listens() > 1 {
                self.desk.mark("near", from);
            }
            report
        };

        // Most lines mean what their words say, so the answer starts from that, and the model's reading comes on the way.
        let empty = !transcript.chars().any(char::is_alphanumeric);
        let listed = self.desk.library.manners.get(&scene.lang).is_some_and(|m| m.find(&transcript).is_some());
        let guess = (!empty && !listed).then(|| step(&session.game.yes_or_breath(understand(None, &transcript, scene, numbers, session.game.asked), &transcript, scene.lang), None, Tone::Plain, tongue).0);
        let early = async {
            match guess {
                Some(guess) => self.words(scene, session, guess, &transcript).await,
                None => None,
            }
        }
        .shared();
        let answer = async {
            // A word of the lists is checked while the model reads the line. Only a word that the model found has to wait.
            let ((said, label), checked) = join(self.understood(scene, &session.game, &transcript, numbers), self.manner(scene, clip, &transcript, None)).await;
            let manner = if listed { checked } else { self.manner(scene, clip, &transcript, label.as_ref()).await };
            self.desk.mark("read", from);
            let (now, turn) = step(&said, None, manner.tone, tongue);
            // He is puzzled about a word, and has a line for that.
            if puzzled.get() {
                return (said, manner, now, None);
            }
            let words = if guess == Some(now) { early.clone().await } else { self.words(scene, session, now, &transcript).await };
            if !puzzled.get() {
                ready(&turn, words.as_ref(), now);
            }
            (said, manner, now, Some(words))
        };
        let ahead = async {
            early.clone().await;
            std::future::pending::<()>().await
        };
        let answer = async {
            match select(pin!(answer), pin!(ahead)).await {
                Either::Left((answer, _)) => answer,
                Either::Right(_) => unreachable!("it never ends"),
            }
        };
        let (report, (said, manner, now, words)) = join(near, answer).await;
        let holds = step(&said, report.as_ref(), manner.tone, tongue).0 == now;
        Ok(Heard { transcript: transcript.clone(), said, report, draft: words.filter(|_| holds), manner, read: false, tongue })
    }

    async fn understood(&self, scene: &Scene, game: &Game, transcript: &str, numbers: &engine::Numbers) -> (Said, Option<Label>) {
        let empty = !transcript.chars().any(char::is_alphanumeric);
        let label = if empty { None } else { self.desk.read(scene, transcript, game.asked).await };
        let said = understand(label.as_ref().map(|l| &l.reading), if empty { "" } else { transcript }, scene, numbers, game.asked);
        (game.yes_or_breath(said, transcript, scene.lang), label)
    }

    fn numbers(&self, scene: &Scene) -> Result<&'a engine::Numbers, Failure> {
        self.desk.library.numbers(scene.lang).ok_or(Fail::Server.into())
    }

    /// The scene of a play that may be over already, while the session lives.
    fn lived(&self, session: &Session, now_ms: u64) -> Result<&'a Scene, Failure> {
        if now_ms.saturating_sub(session.started_ms) > LIFE_MS {
            return Err(Fail::Gone.into());
        }
        self.desk.library.scene(&session.game.scene).ok_or(Fail::Gone.into())
    }

    /// One word, said again. When the game asked for it, this try decides if the slip counts.
    pub async fn drill(&self, session: &mut Session, word: &str, clip: &Wav, now_ms: u64) -> Result<EarWord, Failure> {
        // A drill is allowed after the scene has ended.
        let scene = self.lived(session, now_ms)?;
        if !session.words.iter().any(|w| w == word) {
            return Err(Failure::with(Fail::Input, "this word is not in the last line"));
        }
        let asked = session.game.asking() == Some(word);
        // Most asked words were right. So the answer to the line that waits gets its words while the ear listens.
        let ahead = async {
            let mut game = session.game.clone();
            let turn = game.settle(scene, None).filter(|_| asked)?.1?;
            let key = key(&turn, &game, Tone::Plain, Tongue::Street);
            Some((key, self.words(scene, session, key, &session.held).await))
        };
        let longest = asked.then(|| self.desk.talk_ms());
        let hear = async {
            let start = self.desk.now();
            let (plan, heard) = self.desk.first(clip, word, scene.lang).await?;
            self.desk.mark("listen", start);
            // Nobody has to say the word again. A new sentence without it says nothing about how the word was said.
            if asked && heard.first().is_some_and(|h| engine::talk::something_else(word, &h.text, scene.lang)) {
                return Ok(None);
            }
            let from = self.desk.now();
            let report = self.desk.closer(clip, &plan, heard, longest).await;
            self.desk.mark("ear", from);
            Ok(Some(Ear { report, other: false, ms: self.desk.now().saturating_sub(start) as u32 }))
        };
        let (ear, ahead) = join(hear, ahead).await;
        let ear = match ear {
            Ok(Some(ear)) => ear,
            Ok(None) => return self.went_on(session, word, clip, now_ms).await,
            Err(_) if asked => return self.unheard(session, word, now_ms).await,
            Err(e) => return Err(e),
        };
        let right = ear.report.words.iter().all(|w| w.verdict == Verdict::Ok);
        if session.game.drilled(word, right) {
            session.game.come_down(scene);
        }
        let settled = if asked { session.game.settle(scene, Some(&ear.report)) } else { None };
        let mut turn = settled.as_ref().and_then(|s| s.1.as_ref()).map(|turn| {
            let key = key(turn, &session.game, Tone::Plain, Tongue::Street);
            let words = ahead.filter(|a| a.0 == key).and_then(|a| a.1);
            Box::new(self.resumed(scene, session, turn, words.as_ref()))
        });
        let out = self.ear_out(&ear.report, &session.ui, ear.ms, Some(scene)).await;
        let (listens, word) = (out.listens, out.words.into_iter().next().ok_or(Fail::Server)?);
        let money = Some(money(scene, &session.game));
        // The character goes on because of this one word, so it is what he heard.
        if let Some(turn) = turn.as_mut().filter(|_| matches!(word.verdict, Verdict::Ok | Verdict::Slip)) {
            let (text, roman) = (word.heard.clone(), word.heard_roman.clone());
            let slip = word.slip.as_ref();
            let wrong = slip.map(|s| HeardWrong { text: text.clone(), roman: roman.clone(), meaning: s.heard_meaning.clone() });
            turn.heard = Some(HeardLine { text, roman, meaning: None, english: false, wrong });
        }
        Ok(EarWord { listens, money, local: Some(session.game.local), asked: settled.map(|s| s.0), turn, ..word })
    }

    /// A try that nobody could hear: silence, or no answer from the ear. The player gets the benefit.
    pub async fn unheard(&self, session: &mut Session, word: &str, now_ms: u64) -> Result<EarWord, Failure> {
        let turn = self.carry_on(session, now_ms)?;
        self.forgotten(session, word, turn, now_ms).await
    }

    /// Asked for a word, the player said something new. The question is forgotten, and he answers what they say now.
    async fn went_on(&self, session: &mut Session, word: &str, clip: &Wav, now_ms: u64) -> Result<EarWord, Failure> {
        let mut next = session.clone();
        next.game.settle(self.lived(session, now_ms)?, None);
        next.held.clear();
        let turn = self.turn_with(&mut next, clip, None, now_ms, |_| {}).await?;
        *session = next;
        self.forgotten(session, word, turn, now_ms).await
    }

    /// The answer to an asked word that nobody can judge, with the turn that comes now.
    async fn forgotten(&self, session: &Session, word: &str, turn: TurnOut, now_ms: u64) -> Result<EarWord, Failure> {
        let scene = self.lived(session, now_ms)?;
        let nothing = strict_ear::report(&strict_ear::plan(word, scene.lang), &[]);
        let word = self.ear_out(&nothing, &session.ui, 0, Some(scene)).await.words.into_iter().next().ok_or(Fail::Server)?;
        let money = Some(money(scene, &session.game));
        Ok(EarWord {
            verdict: Verdict::Unsure, money, local: Some(session.game.local), asked: Some(Asked::Cleared), turn: Some(Box::new(turn)), ..word
        })
    }

    /// The player does not want to say the word again: it is forgotten, and the talk goes on. It costs nothing. When
    /// nothing was asked, the answer is the play as it stands.
    pub fn carry_on(&self, session: &mut Session, now_ms: u64) -> Result<TurnOut, Failure> {
        let scene = self.lived(session, now_ms)?;
        Ok(match session.game.settle(scene, None).and_then(|s| s.1) {
            Some(turn) => self.resumed(scene, session, &turn, None),
            None => self.out(scene, session, &Turn { mv: Move::Nudge, price: None, mood: Mood::Idle, trap: None, asks_price: false }, None),
        })
    }

    /// The turn that waited for a word.
    fn resumed(&self, scene: &Scene, session: &mut Session, turn: &Turn, words: Option<&Worded>) -> TurnOut {
        let salt = session.game.turn as usize + session.id.len() + session.started_ms as usize % 7;
        session.npc = self.answer(scene, turn, words, session.game.asked, &session.ui, salt, session.past(Tongue::Street));
        self.remember(scene, session, turn.price);
        session.say = self.offers(scene, session);
        session.held.clear();
        self.out(scene, session, turn, None)
    }

    /// What a line of the player says, for the screen. The app asks after the turn, so nobody waits for it. `heard` is the text of
    /// [`HeardLine`]: the ride itself keeps no words of the player.
    pub async fn means(&self, session: &Session, heard: &str, now_ms: u64) -> Result<Option<String>, Failure> {
        Ok(self.desk.means(heard, self.lived(session, now_ms)?.lang, &session.ui).await)
    }

    /// Says a line of the play, or a word of it, in the player's own voice. The sample lives as long as this call.
    pub async fn own_voice(&self, session: &Session, line: Option<&str>, word: Option<&str>, sample: Vec<u8>, now_ms: u64) -> Result<Vec<u8>, Failure> {
        if now_ms.saturating_sub(session.started_ms) > LIFE_MS {
            return Err(Fail::Gone.into());
        }
        let scene = self.desk.library.scene(&session.game.scene).ok_or(Fail::Gone)?;
        let text = match (line, word) {
            (Some(id), _) => session.say.iter().find(|l| l.id == id).map(|l| l.text.as_str()),
            (None, Some(w)) => session.words.iter().map(String::as_str).find(|k| *k == w),
            _ => None,
        };
        let text = text.ok_or_else(|| Failure::with(Fail::Input, "no such line or word in this turn"))?;
        let ask = CopyVoice { text, lang: code(scene.lang), sample, pace: 0.85 };
        let call = self.desk.call(Product::Bulbul, Cost::copy_voice(text), 1);
        let answer = call.sarvam.copy_voice(ask, Limit::new(15_000, 1)).await;
        Ok(call.settle(answer)?)
    }

    /// The character's answer: the model's words when they are good, else a line of the scene file.
    fn answer(&self, scene: &Scene, turn: &Turn, words: Option<&Worded>, asked: u32, ui: &str, salt: usize, past: Past<'_>) -> Offered {
        match words {
            // An aside may repeat the standing fare or lead back to the language of the street.
            Some(w) => self.filled(scene, "npc", &w.text, &w.meaning, PRICE, w.text.contains(PRICE).then_some(turn.price.unwrap_or(asked))),
            None => self.fixed_line(scene, turn, asked, ui, salt, past),
        }
    }

    fn fixed_line(&self, scene: &Scene, turn: &Turn, asked: u32, ui: &str, salt: usize, past: Past<'_>) -> Offered {
        if let Some(i) = turn.trap {
            // "Rice? I drive an auto!" And then what the price is now, or the question for it.
            let joke = &scene.traps[i].line;
            let rest = match turn.mv {
                Move::Misheard => turn.asks_price.then(|| self.how_many(scene, ui)).flatten(),
                _ => Some(self.fixed_line(scene, &Turn { trap: None, ..turn.clone() }, asked, ui, salt, past)),
            };
            let joke = Offered { id: "npc".into(), text: joke.text.clone(), meaning: pick(&joke.meaning, ui).into(), offer: None, recall: None };
            return match rest {
                Some(r) => Offered { text: two(&joke.text, &r.text), meaning: two(&joke.meaning, &r.meaning), ..r },
                None => joke,
            };
        }
        if let Some(ask) = turn.asks_price.then(|| self.how_many(scene, ui)).flatten() {
            return ask;
        }
        // The checks of a scene file make sure that every move has lines.
        let lines = &scene.lines[&spoken_as(turn.mv, asked)];
        let fare = turn.price.and_then(|p| self.desk.library.numbers(scene.lang)?.say(p));
        let spoken = past.next(lines, scene.lang, salt, fare).unwrap_or(&lines[0]);
        let meaning = pick(&spoken.meaning, ui);
        let scold = self.desk.library.manners.get(&scene.lang).filter(|_| turn.mood == Mood::Angry).map_or(&[][..], |m| &m.scold);
        match scold.get(salt % scold.len().max(1)) {
            // "Speak with respect. Not less than 220 rupees."
            Some(w) => self.filled(scene, "npc", &format!("{}. {}", w.native, spoken.text), &format!("{}. {meaning}", self.desk.library.word_meaning(w, ui)), PRICE, turn.price),
            None => self.filled(scene, "npc", &spoken.text, meaning, PRICE, turn.price),
        }
    }

    /// "How many rupees?" in the language of the street, and what it means in the language of the app.
    fn how_many(&self, scene: &Scene, ui: &str) -> Option<Offered> {
        let ask = |lang: Lang| self.desk.library.numbers(lang)?.ask.clone();
        let meaning = self.desk.library.scenes.iter().map(|s| s.lang).find(|l| code(*l) == ui).and_then(ask).unwrap_or_else(|| "How many rupees?".into());
        Some(Offered { id: "npc".into(), text: ask(scene.lang)?, meaning, offer: None, recall: None })
    }

    /// Puts a number in its place: words in the spoken line, digits in the meaning. The voice never gets digits: it read
    /// "150" in Kannada as 100. A scene with a price that has no words does not load.
    fn filled(&self, scene: &Scene, id: &str, text: &str, meaning: &str, slot: &str, amount: Option<u32>) -> Offered {
        let digits = amount.map(|a| a.to_string()).unwrap_or_default();
        let words = amount.map_or("", |a| {
            let numbers = self.desk.library.numbers(scene.lang);
            numbers.and_then(|n| n.say(a)).unwrap_or_else(|| panic!("{} has no words for {a}", scene.id))
        });
        Offered { id: id.into(), text: text.replace(slot, words), meaning: meaning.replace(slot, &digits), offer: amount, recall: None }
    }

    fn offers(&self, scene: &Scene, session: &Session) -> Vec<Offered> {
        let hints = session.game.hints(scene);
        let long = hints.iter().position(|(h, _)| h.says == Says::Offer && h.text.split_whitespace().count() > LONG_BID);
        let lines = hints.into_iter();
        let english = |offer: Option<u32>| self.desk.library.numbers(scene.lang)?.english(offer?);
        let mut say: Vec<Offered> = lines.map(|(h, offer)| {
            let line = self.filled(scene, &h.id, &h.text, pick(&h.meaning, &session.ui), OFFER, offer);
            // The first offer has the price as people say it in the city: "ಒನ್ ಫಿಫ್ಟಿ". It is in the script of the language, so the
            // voice can say it.
            match h.mixed.as_ref().zip(english(offer)) {
                Some((mixed, price)) => Offered { text: mixed.replace(OFFER, price), ..line },
                None => line,
            }
        }).collect();
        // A long bid is a lot to say for a beginner. Then the short one comes first, and the long one waits at the end of the list. Its
        // price is in the words of the language: the English one is for the first bid only.
        let short = scene.hints.iter().find(|h| h.says == Says::Offer && h.level == 1);
        let mut last = None;
        if let Some((at, h)) = long.zip(short) {
            let line = self.filled(scene, &h.id, &h.text, pick(&h.meaning, &session.ui), OFFER, say[at].offer);
            last = Some(std::mem::replace(&mut say[at], line));
        }
        // Only the number is missing, so the line is only the number.
        if let Some(bid) = session.game.asks_price() {
            let short = scene.hints.iter().filter(|h| h.level == 1).find_map(|h| Some((h, h.text.strip_prefix(OFFER)?.split_whitespace().next()?)));
            if let Some((h, rupees)) = short {
                say.retain(|l| l.offer.is_none());
                say.insert(0, self.filled(scene, &h.id, &format!("{OFFER} {rupees}"), &format!("₹{OFFER}"), OFFER, Some(bid)));
            }
        }
        if let Some(day) = session.game.day.filter(|_| matches!(session.game.stage, Stage::Greet | Stage::Want)) {
            let hint = &day.lines().hint;
            let today = Offered {
                id: TODAY.into(), text: hint[code(scene.lang)].clone(), meaning: pick(hint, &session.ui).into(), offer: None, recall: None,
            };
            let greet = session.game.stage == Stage::Greet;
            say.insert(if greet { 0 } else { 1.min(say.len()) }, today);
        }
        if session.game.asks_price().is_none() {
            self.bring_back(scene, session, &mut say);
        }
        say.truncate(3);
        // Not when only the price is asked for, and not next to a line that has a word to remember: one bid is enough there.
        if session.game.asks_price().is_none() && !say.iter().any(|l| l.offer.is_some() && l.recall.is_some()) {
            say.extend(last);
        }
        // The long bid at the end keeps all its words: it is there for who looks for it.
        let first = say.len().min(3);
        if session.game.asks_price().is_none() {
            self.from_memory(scene, session, &mut say[..first]);
        }
        // Who hurt the character can say sorry: it takes the place of the last line.
        let sorry = self.desk.library.manners.get(&scene.lang).and_then(|m| m.sorry.first()).filter(|_| session.game.hurt());
        if let Some(w) = sorry {
            say.truncate(2);
            say.insert(0, Offered { id: SORRY.into(), text: w.native.clone(), meaning: self.desk.library.word_meaning(w, &session.ui).into(), offer: None, recall: None });
        }
        say
    }

    /// A word that they missed in an earlier ride comes back where it does its job: in the first line of the moment that has such a
    /// line, marked with [`Offered::recall`]. The character calls for it: "Where to?", and then his price. Another sentence than
    /// the usual one of this moment comes first. A line that takes the deal or walks away only changes its words, never its
    /// place, or the word would end the ride.
    fn bring_back(&self, scene: &Scene, session: &Session, say: &mut Vec<Offered>) {
        let game = &session.game;
        let early = matches!(game.stage, Stage::Greet | Stage::Want);
        let bid = say.iter().find_map(|l| l.offer);
        let says = |line: &Offered| scene.hints.iter().find(|h| h.id == line.id).map(|h| h.says);
        let now = match game.stage {
            Stage::Greet => vec![Says::Greet],
            Stage::Want => vec![Says::Want],
            _ => vec![Says::Offer, Says::No],
        };
        let hint = |h: &Hint, text: &str| self.filled(scene, &h.id, text, pick(&h.meaning, &session.ui), OFFER, bid.filter(|_| h.says == Says::Offer));
        let marked = |line: Offered, word: &str| {
            let holds = spoken_words(&line.text).any(|w| w == word);
            holds.then(|| Offered { recall: Some(word.into()), ..line })
        };
        // The lines of our scene for this move that hold the word, a short one first.
        let lines = |word: &str, says: Says| {
            let mut fit: Vec<&Hint> = scene.hints.iter().filter(|h| h.says == says && (says != Says::Offer || bid.is_some())).collect();
            fit.sort_by_key(|h| h.level);
            fit.into_iter().filter_map(|h| marked(hint(h, &h.text), word)).collect::<Vec<_>>()
        };
        for word in &session.practice {
            let usual = |line: &Offered| say.iter().any(|l| l.id == line.id);
            let shown = || say.iter().find_map(|l| marked(l.clone(), word));
            let first = now.iter().find_map(|m| {
                let fit = lines(word, *m);
                fit.iter().find(|l| !usual(l)).or(fit.first()).cloned()
            });
            let day = shown().filter(|l| l.id == TODAY);
            let bid = shown().filter(|l| l.offer.is_some());
            if let Some(line) = day.or(first).or(bid) {
                // One line for each move: this one takes the place of the usual offer.
                say.retain(|l| l.id != line.id && (line.offer.is_none() || l.offer.is_none()));
                say.insert(0, line);
                return;
            }
        }
        for (word, line) in session.practice.iter().flat_map(|w| (0..say.len()).map(move |i| (w, i))) {
            let end = says(&say[line]).filter(|s| matches!(s, Says::Yes | Says::Leave));
            if let Some(other) = end.and_then(|s| lines(word, s).into_iter().next()) {
                say[line] = other;
                return;
            }
        }
        // A word that stands in no line of ours has no other place. The number of a price comes back with the words around it.
        let homeless = |w: &String| early && !scene.hints.iter().any(|h| spoken_words(&h.text).any(|x| x == w));
        let price = session.practice.iter().any(|w| homeless(w) && strict_ear::rupees(w, scene.lang).is_some());
        let in_price = |w: &String| price && scene.hints.iter().any(|h| h.says == Says::Offer && spoken_words(&h.text).any(|x| x == w));
        let words: Vec<String> = session.practice.iter().filter(|w| homeless(w) || in_price(w)).take(2).cloned().collect();
        if words.iter().any(homeless) {
            let words = words.join(", ");
            let (text, meaning) = engine::replay_question(code(scene.lang), &session.ui, &words, &roman(&words, scene.lang));
            say.insert(0, Offered { id: REPLAY.into(), text, meaning, offer: None, recall: None });
        }
    }

    /// In a first ride there is no earlier one to remember. So a word that the player said in this ride comes back with a gap in its
    /// place: first one that slipped or that was not sure, then the last word of the bid that they said well, which is mostly the
    /// verb ("will you come?"). A line that takes the deal or walks away never has a gap, and neither has the number of a price.
    fn from_memory(&self, scene: &Scene, session: &Session, say: &mut [Offered]) {
        let (game, memory) = (&session.game, &session.memory);
        if game.day.is_some() || game.turn < READ_FIRST || memory.asked.len() >= GAPS || game.hurt() || game.over() {
            return;
        }
        let says = |line: &Offered| scene.hints.iter().find(|h| h.id == line.id).map(|h| h.says);
        let numbers = self.desk.library.numbers(scene.lang);
        // The gap must be the only place of the word, and the app finds it by counting the words of both scripts.
        let fits = |line: &Offered, word: &str| {
            let price = |n: u32| numbers.into_iter().flat_map(move |all| [all.say(n), all.english(n)]).flatten().any(|p| spoken_words(p).any(|w| w == word));
            says(line).is_some_and(|s| !matches!(s, Says::Yes | Says::Leave))
                && spoken_words(&line.text).filter(|w| *w == word).count() == 1
                && line.text.split(' ').count() == roman(&line.text, scene.lang).split(' ').count()
                && strict_ear::aksharas(word, scene.lang).len() > 1
                && !line.offer.is_some_and(price)
                && !memory.asked.iter().any(|w| w == word)
        };
        let bid = say.iter().position(|l| l.offer.is_some());
        let order = || bid.into_iter().chain((0..say.len()).filter(|i| Some(*i) != bid));
        let missed = memory.missed.iter().find_map(|w| order().find(|i| fits(&say[*i], w)).map(|i| (i, w.clone())));
        // He named his second price: a missed word that the usual bid does not have can bring its own short one.
        let other = || {
            let (at, line) = bid.map(|i| (i, &say[i])).filter(|_| game.turn > READ_FIRST)?;
            let bids = scene.hints.iter().filter(|h| h.says == Says::Offer && h.level <= 2 && h.text.split_whitespace().count() <= LONG_BID);
            let bids: Vec<Offered> = bids.map(|h| self.filled(scene, &h.id, &h.text, pick(&h.meaning, &session.ui), OFFER, line.offer)).collect();
            memory.missed.iter().find_map(|w| bids.iter().find(|l| fits(l, w)).map(|l| (at, Offered { recall: Some(w.clone()), ..l.clone() })))
        };
        let useful = || {
            let at = bid?;
            let words: Vec<&str> = spoken_words(&say[at].text).collect();
            words.into_iter().rev().find(|w| memory.right.iter().any(|r| r == w) && fits(&say[at], w)).map(|w| (at, w.to_string()))
        };
        if let Some((at, word)) = missed {
            say[at].recall = Some(word);
        } else if let Some((at, line)) = other() {
            say[at] = line;
        } else if let Some((at, word)) = useful() {
            say[at].recall = Some(word);
        }
    }

    fn link(&self, scene: &Scene, line: &Offered, Way { moment, feeling }: Way, slow: bool) -> String {
        let voice = &scene.npc.voice;
        let rest = moment == Moment::Line && voice.acting.get(&moment).is_some_and(|a| a.rest);
        let text = if rest { rested(&line.text, scene) } else { line.text.clone() };
        let sound = Sound::acted(&text, code(scene.lang), voice, moment, slow);
        // A line to repeat stays with the clear voice that teaches.
        let sound = if moment == Moment::Line || slow { sound } else { self.signer.latest(sound, feeling) };
        self.signer.url(&sound)
    }

    pub(crate) fn line(&self, scene: &Scene, line: &Offered, way: impl Into<Way>) -> Line {
        let way = way.into();
        Line {
            id: line.id.clone(),
            text: line.text.clone(),
            roman: roman(&line.text, scene.lang),
            meaning: line.meaning.clone(),
            audio: Some(self.link(scene, line, way, false)),
            slow: (way.moment == Moment::Line).then(|| self.link(scene, line, way, true)),
            recall: line.recall.clone(),
        }
    }

    /// The word in a sentence that was not in the ride. Its sound costs nothing until the player asks to hear it.
    fn again(&self, scene: &Scene, word: &str, ui: &str) -> Option<Line> {
        let a = self.desk.library.again(scene.lang, word)?;
        let line = Offered { id: "again".into(), text: a.text.clone(), meaning: pick(&a.meaning, ui).into(), offer: None, recall: None };
        Some(self.line(scene, &line, Moment::Line))
    }

    fn out(&self, scene: &Scene, session: &Session, turn: &Turn, ear: Option<EarReport>) -> TurnOut {
        let game = &session.game;
        let misheard = turn.trap.map(|i| &scene.traps[i]).map(|t| Misheard {
            word: t.heard.clone(),
            meaning: pick(&t.meaning, &session.ui).into(),
            prop: t.prop.clone(),
            answered: turn.mv != Move::Misheard,
        });
        let money = scene.money;
        let phrase = |w: &Word| Phrase { text: w.native.clone(), roman: w.roman.clone(), meaning: self.desk.library.word_meaning(w, &session.ui).into() };
        let mut npc = self.line(scene, &session.npc, way(turn));
        if let Some(day) = game.day.filter(|_| game.turn == 0) {
            npc.audio = Some(format!("/days/{}/{}.mp3", scene.id, day.name()));
        }
        TurnOut {
            day: game.day,
            session: session.id.clone(),
            turn: game.turn,
            scene: scene_info(scene, &session.ui, self.desk.library),
            npc,
            say: session.say.iter().map(|l| self.line(scene, l, Moment::Line)).collect(),
            money: self::money(scene, game),
            local: game.local,
            ear,
            misheard,
            ask_price: game.asks_price().is_some(),
            ask: game.asking().map(|w| Ask { word: w.into(), roman: roman(w, scene.lang) }),
            mood: turn.mood,
            turns_left: game.turns_left(),
            stage: match game.stage {
                Stage::Won => StageName::Won,
                Stage::Lost => StageName::Lost,
                _ => StageName::Talk,
            },
            receipt: game.paid.map(|paid| Receipt {
                paid,
                outsider: money.outsider,
                fair: money.fair,
                fixed: game.fixed.iter().map(|f| fixed_word(f, scene.lang)).collect(),
                turns: game.turn,
            }),
            tone: None,
            heard: None,
            not_sure: game.not_sure.iter().map(|w| Ask { word: w.clone(), roman: roman(w, scene.lang) }).collect(),
            manners: session.manners.iter().map(|l| crate::contract::Manner { said: l.said.as_ref().map(phrase), say: phrase(&l.say) }).collect(),
            sarvam: None,
        }
    }

    /// The report for a person: Roman letters, meanings of a real near word, and a tip.
    pub async fn ear_out(&self, report: &Report, ui: &str, ms: u32, scene: Option<&Scene>) -> EarReport {
        let lang = report.lang;
        let slips = report.words.iter().filter(|w| w.verdict == Verdict::Slip);
        let found = join_all(slips.take(MEANINGS).map(|w| async {
            let trap = scene.and_then(|s| s.traps.iter().find(|t| t.meant == w.meant && t.heard == w.heard));
            let known = trap.map(|t| pick(&t.meaning, ui).to_string());
            let pair = self.desk.meanings(&w.meant, &w.heard, lang, ui).await;
            let heard = known.or(pair.as_ref().map(|p| p.1.clone()));
            (w.meant.clone(), w.heard.clone(), pair.map(|p| p.0), heard)
        }))
        .await;
        // `Report::heard` is the first listen of the ear: the whole clip, and nothing that helps speech-to-text.
        let line = Some(&report.heard).filter(|l| !l.is_empty());
        let first = strict_ear::ProbeResult { id: 0, text: report.heard.clone(), words: vec![] };
        let plan = strict_ear::plan(&report.meant, lang);
        // The report of free speech has some words of its line only.
        let first = [first];
        let wrote = strict_ear::plain_words(&plan, &first).into_iter().zip(strict_ear::written_as_another(&plan, &first));
        let mut plain = plan.words.iter().zip(wrote.zip(strict_ear::number_words(&plan)));
        let words = report.words.iter().map(|w| {
            // `number`: the word is part of a price in English, as a person writes it: "fifty".
            let ((plain, another), number) = plain.by_ref().find(|(p, _)| p.meant == w.meant).map(|(_, found)| found).unwrap_or_default();
            let roman = |t: &str, lang| number.as_ref().and_then(|_| english_number_word(t, lang)).unwrap_or_else(|| roman(t, lang));
            let meaning = found.iter().find(|f| f.0 == w.meant && f.1 == w.heard);
            let slip = w.slip.as_ref().filter(|_| w.verdict == Verdict::Slip);
            let drill = matches!(w.verdict, Verdict::Slip | Verdict::Unsure | Verdict::Missing);
            EarWord {
                meant: w.meant.clone(),
                meant_roman: roman(&w.meant, lang),
                heard: w.heard.clone(),
                heard_roman: roman(&w.heard, lang),
                verdict: w.verdict,
                start: w.start,
                end: w.end,
                slip: slip.map(|s| EarSlip {
                    kind: s.kind,
                    at: s.at.clone(),
                    meant_meaning: meaning.and_then(|m| m.2.clone()),
                    heard_meaning: meaning.and_then(|m| m.3.clone()),
                    // The ear decides what was different, and not the content files.
                    tip: s.at.first().and_then(|at| w.aksharas.get(*at as usize))
                        .and_then(|a| self.desk.library.letter_tip(lang, ui, &a.text, &w.heard).map(String::from))
                        .unwrap_or_else(|| self.desk.library.tip(s.kind, ui, &roman(&w.meant, lang))),
                }),
                proof: w.proof,
                // Nobody reads "fifty" in syllables, and no part of it is ever wrong.
                aksharas: number.iter().map(|n| EarAkshara { text: w.meant.clone(), roman: n.clone(), ok: w.verdict != Verdict::Missing }).chain(w.aksharas.iter().filter(|_| number.is_none()).map(|a| EarAkshara { text: a.text.clone(), roman: roman(&a.text, lang), ok: a.ok })).collect(),
                audio: scene.filter(|_| drill).map(|s| self.signer.url(&Sound::new(&w.meant, code(lang), &s.npc.voice, true))),
                plain_roman: plain.as_ref().map(|p| roman(p, lang)),
                plain,
                disputed: another && scene.is_some() && w.verdict == Verdict::Ok,
                again: scene.filter(|_| w.verdict == Verdict::Slip).and_then(|s| self.again(s, &w.meant, ui)),
                money: None,
                local: None,
                asked: None,
                turn: None,
                listens: vec![],
                sarvam: None,
            }
        });
        EarReport {
            lang,
            state: EarState::of(self.desk.library, lang),
            meant: report.meant.clone(),
            heard: report.heard.clone(),
            score: report.score,
            words: words.collect(),
            reading: (&report.reading).into(),
            plain: line.cloned(),
            plain_roman: line.map(|l| roman(l, lang)),
            lost: self.desk.lost(),
            listens: self.desk.close_listens(),
            ms,
            measured: report.measured,
            other: false,
            tone: None,
            insult: None,
            prices: vec![],
            sarvam: None,
        }
    }

    /// The answer of POST /v1/ear. `lesson` is that field of the request. With "1" the answer also says how the player spoke and
    /// which prices they said, and never repeats an insult. Without it the ear only writes what it heard.
    pub async fn line_out(&self, report: &Report, ui: &str, ms: u32, lesson: Option<&str>) -> EarReport {
        let out = self.ear_out(report, ui, ms, None).await;
        if lesson != Some("1") {
            return out;
        }
        // A number under ten is a word like "one minute", and never a price here.
        let numbers = self.desk.library.numbers(report.lang);
        let prices = numbers.map(|n| n.said(&report.heard.to_lowercase())).unwrap_or_default().into_iter().map(|a| a.value).filter(|n| *n >= 10).collect();
        let out = EarReport { prices, ..out };
        let mut found = self.desk.library.tone_in_lesson(&report.heard, &report.meant, report.lang);
        // Nobody can list every insult. Who says something else than the line may have said one, so the model reads it. A try at the
        // line never gets here: the player waits for that answer, and a wrong sound is no insult.
        if found.is_none() && report.score < NO_TRY && !report.heard.trim().is_empty() && self.desk.insulted(report.lang, &report.heard).await == Some(true) {
            found = Some(LessonTone::insulted(&report.heard));
        }
        let Some(found) = found else { return out };
        let mut out = EarReport { tone: Some(found.tone), insult: found.insult.as_ref().map(|i| i.key().into()), ..out };
        if found.insult.is_some() {
            let clean = |text: &mut String, letters: &mut String| {
                *text = found.hide(text);
                *letters = roman(text, report.lang);
            };
            out.heard = found.hide(&out.heard);
            if let (Some(text), Some(letters)) = (&mut out.plain, &mut out.plain_roman) {
                clean(text, letters);
            }
            for w in &mut out.words {
                if found.hide(&w.heard) != w.heard {
                    clean(&mut w.heard, &mut w.heard_roman);
                }
                w.plain = w.plain.take().filter(|p| found.hide(p) == *p);
                w.plain_roman = w.plain_roman.take().filter(|_| w.plain.is_some());
            }
            out.reading.added.clear();
            out.listens.clear();
        }
        out
    }
}

fn money(scene: &Scene, game: &Game) -> Money {
    Money { asked: game.asked, fair: scene.money.fair, outsider: scene.money.outsider, paid: game.paid }
}

fn fixed_word(f: &Fixed, lang: Lang) -> FixedWord {
    FixedWord { meant: f.meant.clone(), roman: roman(&f.meant, lang), kind: f.kind }
}

pub fn scene_info(scene: &Scene, ui: &str, library: &Library) -> SceneInfo {
    // `en-IN` is always there: the checks of a scene file make sure of it.
    let s = scene.strings.get(ui).unwrap_or_else(|| &scene.strings[engine::EN]);
    SceneInfo {
        id: scene.id.clone(),
        city: scene.city.clone(),
        lang: scene.lang,
        ear: EarState::of(library, scene.lang),
        title: s.title.clone(),
        place: s.place.clone(),
        goal: s.goal.clone(),
        npc: NpcInfo { id: scene.npc.id.clone(), name: scene.npc.name.clone(), role: pick(&scene.npc.role, ui).into() },
    }
}

/// The lines that are said when no model is asked, so that a caller can make their sound before the show.
pub fn opening(scene: &Scene) -> &[engine::Spoken] {
    scene.lines.get(&Move::Greet).map_or(&[], Vec::as_slice)
}

/// The spoken text of a line to repeat, with a comma after the word that is easy to get wrong: Bulbul makes a short rest
/// there. The line on the screen has no comma.
fn rested(text: &str, scene: &Scene) -> String {
    let words: Vec<&str> = text.split(' ').collect();
    let hard = words.iter().take(words.len() - 1).position(|w| scene.traps.iter().any(|t| t.meant == *w));
    let with = |(i, w): (usize, &&str)| if Some(i) == hard { format!("{w},") } else { w.to_string() };
    words.iter().enumerate().map(with).collect::<Vec<_>>().join(" ")
}

/// Two sentences, one after the other.
fn two(a: &str, b: &str) -> String {
    let end = if a.ends_with(|c: char| c.is_ascii_punctuation() || c == '।') { "" } else { "." };
    format!("{a}{end} {b}")
}

/// How the driver says the answer of this turn. The early link and the last one must agree, or a line is paid twice.
fn way(turn: &Turn) -> Way {
    match turn {
        Turn { mood: Mood::Angry, .. } => Moment::Angry.into(),
        Turn { trap: Some(_), .. } => Moment::Shock.into(),
        // He jokes about what so little money buys.
        Turn { mv: Move::TooLow, .. } => Way { moment: Moment::Talk, feeling: Feeling::Laugh },
        // The player walks away, and he gives in.
        Turn { mv: Move::CallBack, .. } => Way { moment: Moment::Talk, feeling: Feeling::Sigh },
        _ => Moment::Talk.into(),
    }
}

/// How a line is said: the settings of the voice, and what the person does before they speak.
#[derive(Clone, Copy)]
pub(crate) struct Way {
    moment: Moment,
    feeling: Feeling,
}

impl From<Moment> for Way {
    fn from(moment: Moment) -> Way {
        Way { moment, feeling: if moment == Moment::Shock { Feeling::Laugh } else { Feeling::Plain } }
    }
}
