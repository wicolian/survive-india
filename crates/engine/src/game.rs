//! The bargain. The engine owns every number: the price on the table, the lowest price that is taken, and the meter.

use crate::{one_form, only_a_breath, Day, Act, Hint, Move, Place, Prices, Said, Says, Scene, Stage, Tone, Tongue, Trap, OFFER};
use serde::{Deserialize, Serialize};
use strict_ear::{compare, Proof, Report, Slip, SlipKind, Verdict, WordReport};

pub const MOST_TURNS: u32 = 30;
/// A new face. Not an outsider yet, not a local.
const START: i32 = 30;
/// How often the character lowers a price before the last one.
const COUNTERS: u32 = 3;
/// How many insults or empty rounds the character takes.
const PATIENCE: i32 = 3;
/// The second line without respect ends the talk.
const RUDE_LINES: u32 = 2;
/// In a gentle language the ear is less sure. So it does not stop the talk more often than this in one play.
const QUESTIONS: u32 = 2;
/// What an insult costs, and what a kind word is worth in the first counter-offer.
const STEP: u32 = 10;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mood {
    Idle,
    Happy,
    Annoyed,
    Confused,
    Leaving,
    /// The player was rude: the character tells them off.
    Angry,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Fixed {
    pub meant: String,
    pub kind: SlipKind,
}

/// A word that sounded like another one only when it was cut out alone. A right word said fast can do that too, so nothing
/// counts yet: the player says this one word once more.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Asking {
    pub word: String,
    /// The trap that puzzles the character, and the line that waits for its answer. Without a trap the talk goes on.
    held: Option<(usize, Said)>,
    /// The second try may turn this into a slip that counts.
    #[serde(default)]
    counts: bool,
}

/// The whole line, as one listen wrote it, has this word right.
pub(crate) fn right_in_the_line(report: &Report, w: &WordReport) -> bool {
    let bare = |t: &str| one_form(t).chars().filter(|c| c.is_alphanumeric() || !c.is_ascii()).collect::<String>();
    let meant = bare(&w.meant);
    report.heard.split_whitespace().any(|t| bare(t) == meant)
}

/// How a second try ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Asked {
    /// The slip is there again, and not only in the word cut out alone. Now it counts.
    Confirmed,
    /// It was right, or nobody can tell. Nothing is saved, and this word is never asked for again in this play.
    Cleared,
}

/// One scene in play. It holds no text of the character and no sound, so it is small and easy to store.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Game {
    pub scene: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub day: Option<Day>,
    #[serde(default)]
    home_discount: bool,
    pub stage: Stage,
    pub turn: u32,
    /// 0 to 100: how local the player sounds so far.
    pub local: i32,
    /// The price on the table. 0 before the first one.
    pub asked: u32,
    pub paid: Option<u32>,
    pub fixed: Vec<Fixed>,
    counters: u32,
    patience: i32,
    called_back: bool,
    last_offer: Option<u32>,
    /// The highest price that the player named, also before the first quote or next to a "no". Only the suggested lines use
    /// it. It decides nothing about money.
    #[serde(default)]
    named: Option<u32>,
    /// Trap words that the character already reacted to.
    sprung: Vec<String>,
    /// Words that slipped and are not fixed yet.
    slipped: Vec<Fixed>,
    #[serde(default)]
    asking: Option<Asking>,
    /// Words that were asked for once more and did not count.
    #[serde(default)]
    cleared: Vec<String>,
    #[serde(default)]
    respect: Respect,
    /// See [`Game::gently`].
    #[serde(default)]
    gentle: bool,
    #[serde(default)]
    questions: u32,
    /// Only in a gentle play: words that sounded different, and nobody could tell. No blame.
    #[serde(default)]
    pub not_sure: Vec<String>,
    /// The bid in the line that the player read, when its number did not come through.
    #[serde(default)]
    unheard_bid: Option<u32>,
    /// He joked about the language of the player already.
    #[serde(default)]
    teased: bool,
    /// The last thing that he heard was only a breath, and he asked what it was.
    #[serde(default)]
    breath: bool,
    /// See [`Game::by_heart`].
    #[serde(skip)]
    by_heart: Option<String>,
}

/// What the character remembers of how the player spoke.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
struct Respect {
    /// Rude lines that are not forgiven.
    rude: u32,
    /// Still hurt: until the player says sorry.
    hurt: bool,
    /// A "sorry" gives the chance back once in a play.
    forgave: bool,
    /// The player used a kind word of their own.
    kind: bool,
    /// Rupees that insults put on the price.
    more: u32,
}

/// A slip that counts at once. The other kind is asked for once more.
fn counts(w: &WordReport) -> bool {
    w.verdict == Verdict::Slip && w.proof != Some(Proof::Alone)
}

/// The first hearing of a line in a gentle language: every slip is a question, as if only the word cut out alone had it.
/// A text of one word is the second try, and there the ear's own proof decides.
pub fn gentle(mut report: Report) -> Report {
    if report.words.len() > 1 {
        for w in report.words.iter_mut().filter(|w| w.verdict == Verdict::Slip) {
            w.proof = Some(Proof::Alone);
        }
    }
    report
}

/// What the ear made of free speech, where nobody knows what the player meant to say. We only guessed the line, so no slip counts
/// here: each one is a question, and the second try decides. A right word is no proof of a line read well either, so only the
/// slips stay. `None`: there is nothing to ask, and the talk goes on as if nobody had listened again.
pub fn only_questions(mut report: Report) -> Option<Report> {
    report.words.retain(|w| w.verdict == Verdict::Slip);
    for w in report.words.iter_mut() {
        w.proof = Some(Proof::Alone);
    }
    let all = report.words.len() as u32;
    report.reading = strict_ear::Reading { changed: (0..all).collect(), ..strict_ear::Reading::default() };
    let (good, letters) = report.words.iter().flat_map(|w| &w.aksharas).fold((0, 0), |(g, n), a| (g + a.ok as usize, n + 1));
    report.score = (good * 100).checked_div(letters).unwrap_or(50) as u8;
    (all > 0).then_some(report)
}

/// The listens do not agree, and what they wrote is a near word that this street can show. In a gentle language that is a
/// question too, and it never costs money. Gives these words, for [`Game::only_a_doubt`].
pub fn ask_about_traps(report: &mut Report, scene: &Scene) -> Vec<String> {
    let mut doubts = vec![];
    for w in report.words.iter_mut().filter(|w| w.verdict == Verdict::Unsure && scene.traps.iter().any(|t| fell(t, w, scene))) {
        w.slip = compare(&w.meant, &w.heard, scene.lang).slip().map(|(kind, at)| Slip { kind, at, rival: true });
        (w.verdict, w.proof) = (Verdict::Slip, Some(Proof::Alone));
        doubts.push(w.meant.clone());
    }
    doubts
}

/// What the character does now.
#[derive(Clone, Debug, PartialEq)]
pub struct Turn {
    pub mv: Move,
    /// The number that belongs in the line, for the moves that have one.
    pub price: Option<u32>,
    pub mood: Mood,
    /// The word that sounded like another one: which trap of the scene. With [`Move::Misheard`] he has heard nothing else. With
    /// another move he makes his joke, and answers the bid too.
    pub trap: Option<usize>,
    /// He asks for the price only: the rest of the line got through. See [`Game::asks_price`].
    pub asks_price: bool,
}

impl Game {
    /// The scene opens: the character greets first.
    pub fn start(scene: &Scene) -> (Game, Turn) {
        Self::start_on(scene, None)
    }

    pub fn start_on(scene: &Scene, day: Option<Day>) -> (Game, Turn) {
        let patience = PATIENCE + match day {
            Some(Day::Cricket) => 1,
            Some(Day::Queue) => -1,
            _ => 0,
        };
        let game = Game {
            day, home_discount: false,
            scene: scene.id.clone(), stage: Stage::Greet, turn: 0, local: START, asked: 0, paid: None,
            fixed: vec![], counters: 0, patience, called_back: false, last_offer: None, named: None, sprung: vec![],
            slipped: vec![], asking: None, cleared: vec![], respect: Respect::default(), gentle: false, questions: 0, not_sure: vec![], unheard_bid: None, teased: false, breath: false, by_heart: None,
        };
        (game, act(Move::Greet, None, Mood::Idle))
    }

    /// For a language where the ear is not proven with real people. The caller gives reports in which no slip counts at the
    /// first hearing: see [`gentle`]. Here the number of questions has a limit, and what stays open is on the end card.
    pub fn gently(self, gentle: bool) -> Game {
        Game { gentle, ..self }
    }

    /// The word that the player finds alone in the line that comes now. A try from memory never makes the ride dearer: a slip in it
    /// does not lower the meter.
    pub fn by_heart(&mut self, word: Option<String>) {
        self.by_heart = word;
    }

    /// The player does not answer the question about a word, or nobody could tell. It is never asked again.
    fn leave_open(&mut self, word: Option<String>) {
        self.cleared.extend(word.clone());
        self.open(word);
    }

    fn open(&mut self, words: impl IntoIterator<Item = String>) {
        for w in words {
            if self.gentle && !self.not_sure.contains(&w) {
                self.not_sure.push(w);
            }
        }
    }

    /// The slips of this line that did not count and that nobody asks about.
    fn open_rest(&mut self, report: &Report) {
        let pass = |w: &&WordReport| w.verdict == Verdict::Slip && !counts(w) && !self.cleared.contains(&w.meant) && self.asking() != Some(&w.meant);
        let passed: Vec<String> = report.words.iter().filter(pass).map(|w| w.meant.clone()).collect();
        self.open(passed);
    }

    /// The number that did not come through, while the character asks for it. The player says the price once more, and nothing else.
    pub fn asks_price(&self) -> Option<u32> {
        self.unheard_bid.filter(|_| !self.over())
    }

    /// The player was rude and has not said sorry yet.
    pub fn hurt(&self) -> bool {
        self.respect.hurt && !self.over()
    }

    pub fn over(&self) -> bool {
        matches!(self.stage, Stage::Won | Stage::Lost)
    }

    pub fn turns_left(&self) -> u32 {
        if self.over() { 0 } else { MOST_TURNS.saturating_sub(self.turn) }
    }

    /// One line of the player. `ear` is what the strict ear made of it, when they read a line that we know.
    pub fn step(&mut self, scene: &Scene, said: &Said, ear: Option<&Report>) -> Turn {
        self.step_in_tone(scene, said, ear, Tone::Plain)
    }

    /// The same, when the tone of the player's OWN words is known. The caller makes sure that a rude word was heard twice.
    pub fn step_in_tone(&mut self, scene: &Scene, said: &Said, ear: Option<&Report>, tone: Tone) -> Turn {
        self.step_spoken(scene, said, ear, tone, false)
    }

    /// `on_way` comes only from words heard in this turn. Every scene has one right destination.
    pub fn step_spoken(&mut self, scene: &Scene, said: &Said, ear: Option<&Report>, tone: Tone, on_way: bool) -> Turn {
        if tone.hurts() && !self.over() {
            self.turn += 1;
            self.unheard_bid = None;
            let asked = self.asking.take().map(|a| a.word);
            self.leave_open(asked);
            if let Some(report) = ear {
                self.listen(report);
                self.open_rest(report);
            }
            // The character is busy with the insult, and hears nothing else of this line.
            let turn = self.told_off(scene, tone);
            return self.close_if_late(turn);
        }
        self.respect.kind |= tone == Tone::Polite;
        let calmed = tone == Tone::Sorry && self.sorry(scene);
        let was_asked = self.asked;
        let mut turn = self.take(scene, said, ear);
        if self.day == Some(Day::Home) && on_way && !self.home_discount && !self.hurt()
            && said.place != Place::Other && !matches!(turn.mv, Move::Misheard | Move::Unclear) && !self.over()
        {
            self.home_discount = true;
            if self.stage == Stage::Bargain {
                self.come_down(scene);
                if self.asked < was_asked || turn.mv == Move::Quote {
                    // A joke about a word stays in front of the new price.
                    let trap = turn.trap;
                    turn = Turn { trap, ..act(if was_asked == 0 { Move::Quote } else { Move::Counter }, Some(self.asked), Mood::Happy) };
                }
            }
        }
        if calmed && turn.mv == Move::Nudge && self.stage == Stage::Bargain {
            // "Sorry, brother", and nothing else: the old price is back on the table.
            turn = act(Move::Counter, Some(self.asked), Mood::Idle);
        }
        if tone == Tone::Polite && turn.mood == Mood::Idle && !self.respect.hurt {
            turn.mood = Mood::Happy;
        }
        turn
    }

    /// A sigh can sound like "yes", and a yes ends the ride at his price. So a yes that is only a breath is not understood: he
    /// asks. The same sound as the answer to that is a yes.
    pub fn yes_or_breath(&self, said: Said, heard: &str, lang: strict_ear::Lang) -> Said {
        let doubt = said.act == Act::Yes && !self.breath && only_a_breath(heard, lang);
        if doubt { Said { act: Act::Unclear, ..said } } else { said }
    }

    /// Call it after the step, with what was heard in it.
    pub fn heard(&mut self, said: &Said, heard: &str, lang: strict_ear::Lang) {
        self.breath = said.act == Act::Unclear && only_a_breath(heard, lang);
    }

    /// The same, when it is known in which language the player spoke. He understands a bid in English, and may take it. But his
    /// price only comes down for the language of the street, and he says so once.
    pub fn step_in_tongue(&mut self, scene: &Scene, said: &Said, ear: Option<&Report>, tone: Tone, on_way: bool, tongue: Tongue) -> Turn {
        let before = self.clone();
        let turn = self.step_spoken(scene, said, ear, tone, on_way);
        // A question or an offer in kind gets the same one invitation as a bid in another language.
        let invite = matches!(turn.mv, Move::Counter | Move::Hold | Move::TooLow | Move::Nudge) && turn.trap.is_none();
        // A number that he says back is a deal to agree to, and to be on his way home has its own price.
        let settled = said.doubt && said.act == Act::Offer || self.home_discount != before.home_discount;
        if tongue != Tongue::Other || !invite || settled || before.stage != Stage::Bargain || !matches!(tone, Tone::Plain | Tone::Polite) {
            return turn;
        }
        let first = !std::mem::replace(&mut self.teased, true) && scene.lines.contains_key(&Move::Tease);
        if turn.mv == Move::Nudge && !first {
            return turn;
        }
        (self.asked, self.counters, self.last_offer) = (before.asked, before.counters, before.last_offer);
        let (mv, mood) = match turn.mv {
            _ if first => (Move::Tease, Mood::Happy),
            Move::Counter => (Move::Hold, turn.mood),
            mv => (mv, turn.mood),
        };
        act(mv, Some(self.asked), mood)
    }

    fn take(&mut self, scene: &Scene, said: &Said, ear: Option<&Report>) -> Turn {
        self.turn += 1;
        let missed = self.unheard_bid.take();
        // Who speaks on instead of trying again is not asked a second time.
        let asked = self.asking.take().map(|a| a.word);
        self.leave_open(asked);
        if let Some(report) = ear {
            self.listen(report);
            let price = if self.stage == Stage::Bargain { price_in(scene, said, report, missed) } else { PriceIn::None };
            if let Some(i) = self.spring(scene, report) {
                return match price {
                    PriceIn::Heard => self.jokes_and_answers(scene, said, i),
                    PriceIn::Unclear(bid) => {
                        self.unheard_bid = Some(bid);
                        self.close_if_late(Turn { asks_price: true, ..misheard(i) })
                    }
                    // The character is busy with the lizard. The player says it again, and nothing else is lost.
                    PriceIn::None => self.close_if_late(misheard(i)),
                };
            }
            let some = report.words.iter().any(|w| w.verdict == Verdict::Ok);
            if let (PriceIn::Unclear(bid), Act::Other | Act::Unclear, true) = (price, said.act, some || missed.is_some()) {
                // The rest of the line got through. So he asks for the number, and for nothing else.
                self.open_rest(report);
                self.unheard_bid = Some(bid);
                return self.close_if_late(Turn { asks_price: true, ..act(Move::Unclear, None, Mood::Confused) });
            }
            // In the last turn there is no time to ask.
            if self.turn < MOST_TURNS && !(self.gentle && self.questions >= QUESTIONS) {
                self.asking = self.doubt(scene, said, report);
                self.questions += self.asking.is_some() as u32;
            }
            self.open_rest(report);
            if let Some((i, _)) = self.asking.as_ref().and_then(|a| a.held.as_ref()) {
                return misheard(*i);
            }
        }
        self.answer(scene, said)
    }

    /// One word was another one, and the price was clear: he makes his joke, and the bid counts as if the word was right.
    fn jokes_and_answers(&mut self, scene: &Scene, said: &Said, trap: usize) -> Turn {
        let turn = self.answer(scene, said);
        let mood = if self.over() { turn.mood } else { Mood::Confused };
        Turn { trap: Some(trap), mood, ..turn }
    }

    /// What the character makes of the words alone.
    fn answer(&mut self, scene: &Scene, said: &Said) -> Turn {
        // A price for another place says nothing about this ride.
        if said.place != Place::Other {
            self.named = self.named.max(said.offer);
        }
        let act = match self.stage {
            Stage::Greet | Stage::Want => self.before_the_price(scene, said),
            Stage::Bargain => self.bargain(scene, said),
            Stage::Won | Stage::Lost => act(Move::Bye, None, Mood::Idle),
        };
        let mut turn = self.close_if_late(act);
        if self.over() {
            self.asking = None;
        } else if self.respect.hurt && matches!(turn.mood, Mood::Idle | Mood::Happy) {
            turn.mood = Mood::Annoyed;
        }
        turn
    }

    /// No respect: the character tells the player off and holds the price. An insult puts one step on it. The second such
    /// line ends the talk.
    fn told_off(&mut self, scene: &Scene, tone: Tone) -> Turn {
        self.respect.rude += 1;
        self.respect.hurt = true;
        if self.respect.rude >= RUDE_LINES {
            return self.lose(Move::NpcLeaves);
        }
        let step = if tone == Tone::Angry { STEP } else { 0 };
        if self.stage != Stage::Bargain {
            // It goes on the first price.
            self.respect.more += step;
            self.stage = Stage::Want;
            return act(Move::Nudge, None, Mood::Angry);
        }
        let before = self.asked;
        // Never more than an outsider pays: that is the highest price that has words.
        self.asked = (before + step).min(scene.money.outsider).max(before);
        self.respect.more += self.asked - before;
        act(Move::Hold, Some(self.asked), Mood::Angry)
    }

    /// True when it calmed the character. What the insult cost comes off the price again.
    fn sorry(&mut self, scene: &Scene) -> bool {
        if !self.respect.hurt {
            return false;
        }
        self.respect.hurt = false;
        if !self.respect.forgave {
            (self.respect.forgave, self.respect.rude) = (true, 0);
        }
        let more = std::mem::take(&mut self.respect.more);
        if self.stage == Stage::Bargain {
            let lowest = lowest_price(scene.money, self.local).min(self.asked);
            self.asked = self.asked.saturating_sub(more).max(lowest);
        }
        more > 0
    }

    /// The one word to ask for once more. A word that the street can show comes first. Never next to a slip that counts:
    /// one thing at a time.
    fn doubt(&self, scene: &Scene, said: &Said, report: &Report) -> Option<Asking> {
        if report.words.iter().any(counts) {
            return None;
        }
        let words = || report.words.iter().filter(|w| w.verdict == Verdict::Slip && !self.cleared.contains(&w.meant));
        let trap = |w: &WordReport| scene.traps.iter().position(|t| !self.sprung.contains(&t.meant) && fell(t, w, scene));
        let ask = |w: &WordReport, held| Asking { word: w.meant.clone(), held, counts: true };
        let shown = words().find_map(|w| Some(ask(w, Some((trap(w)?, said.clone())))));
        // In a gentle language nobody stops the talk for a word that was right in the line and that the street cannot show.
        // It is on the end card.
        shown.or_else(|| words().find(|w| !self.gentle || !right_in_the_line(report, w)).map(|w| ask(w, None)))
    }

    /// The first hearing was only a doubt about these words, see [`ask_about_traps`]. One word alone gives speech-to-text
    /// nothing to lean on: of 60 right Tamil words, 16 came back as the near word. So a doubt and a second try alone are no
    /// proof together, when the word was right in the line.
    pub fn only_a_doubt(&mut self, words: &[String], report: &Report) {
        if let Some(asking) = self.asking.as_mut().filter(|a| words.contains(&a.word)) {
            asking.counts = !report.words.iter().any(|w| w.meant == asking.word && right_in_the_line(report, w));
        }
    }

    /// The word that the player should say once more, alone.
    pub fn asking(&self) -> Option<&str> {
        self.asking.as_ref().map(|a| a.word.as_str())
    }

    /// The second try decides. `heard` is `None` when there was none: the player carries on, or nothing could be heard.
    /// The turn is there when the character waited: a slip that counts puzzles it as ever, and in the other case it
    /// answers the line that it did not answer yet. `None` when nothing was asked.
    pub fn settle(&mut self, scene: &Scene, heard: Option<&Report>) -> Option<(Asked, Option<Turn>)> {
        let Asking { word, held, counts: may } = self.asking.take()?;
        let Some(slip) = heard.and_then(|r| r.words.iter().find(|w| may && counts(w))) else {
            let right = heard.is_some_and(|r| r.words.iter().all(|w| w.verdict == Verdict::Ok));
            if right { self.cleared.push(word) } else { self.leave_open(Some(word)) }
            return Some((Asked::Cleared, held.map(|(_, said)| self.answer(scene, &said))));
        };
        if let Some(s) = &slip.slip {
            self.slip(&word, s.kind);
        }
        let turn = held.map(|(i, said)| {
            self.sprung.push(scene.traps[i].meant.clone());
            // The bid waited for this word, and it is not said again.
            let bid = self.stage == Stage::Bargain && said.act == Act::Offer && said.offer.is_some();
            if bid { self.jokes_and_answers(scene, &said, i) } else { misheard(i) }
        });
        Some((Asked::Confirmed, turn))
    }

    fn close_if_late(&mut self, now: Turn) -> Turn {
        if !self.over() && self.turn >= MOST_TURNS {
            self.stage = Stage::Lost;
            return act(Move::NpcLeaves, None, Mood::Leaving);
        }
        now
    }

    fn before_the_price(&mut self, scene: &Scene, said: &Said) -> Turn {
        match (said.place, said.act) {
            (Place::Right, a) if a != Act::No && a != Act::Leave => {
                self.stage = Stage::Bargain;
                let normal = first_price(scene.money, self.local);
                let today = match self.day {
                    Some(Day::Rain) => normal + STEP,
                    Some(Day::Cricket) => normal.saturating_sub(STEP),
                    Some(Day::Home) if self.home_discount => normal.saturating_sub(STEP),
                    _ => normal,
                };
                self.asked = (today + self.respect.more).clamp(lowest_price(scene.money, self.local), scene.money.outsider);
                act(Move::Quote, Some(self.asked), Mood::Idle)
            }
            (_, Act::Leave) => self.lose(Move::Bye),
            (Place::Other, _) => {
                self.stage = Stage::Want;
                act(Move::WrongWant, None, Mood::Confused)
            }
            (_, Act::Unclear) => act(Move::Unclear, None, Mood::Confused),
            (_, Act::Greet) => {
                self.stage = Stage::Want;
                act(Move::AskWant, None, Mood::Happy)
            }
            _ if self.stage == Stage::Greet => {
                self.stage = Stage::Want;
                act(Move::AskWant, None, Mood::Idle)
            }
            _ => act(Move::Nudge, None, Mood::Idle),
        }
    }

    fn bargain(&mut self, scene: &Scene, said: &Said) -> Turn {
        let lowest = lowest_price(scene.money, self.local).min(self.asked);
        match said.act {
            Act::Yes => self.win(self.asked),
            Act::Offer => {
                let offer = said.offer.unwrap_or(self.asked);
                if said.doubt && offer >= lowest {
                    // A yes and a no in one line. Say the number back, and let them say yes to it.
                    self.asked = round(offer).clamp(lowest, self.asked);
                    return act(Move::Counter, Some(self.asked), Mood::Idle);
                }
                let better = self.last_offer.is_none_or(|last| offer > last);
                self.last_offer = Some(offer);
                if offer >= lowest {
                    // Nobody pays more than the price on the table. 185 becomes 180: prices are multiples of 10.
                    return self.win(offer.min(self.asked) / 10 * 10);
                }
                if offer * 5 < scene.money.floor * 3 {
                    return self.lose_patience(Move::TooLow);
                }
                self.lower(lowest, offer, better)
            }
            Act::No | Act::Less => self.lower(lowest, 0, false),
            Act::Leave if !self.called_back && self.asked > lowest => {
                self.called_back = true;
                self.asked = round((self.asked + 2 * lowest) / 3).clamp(lowest, self.asked - 10);
                act(Move::CallBack, Some(self.asked), Mood::Idle)
            }
            Act::Leave => self.lose(Move::Bye),
            Act::Unclear => act(Move::Unclear, None, Mood::Confused),
            Act::Greet | Act::Want | Act::Other => act(Move::Nudge, None, Mood::Idle),
        }
    }

    /// Comes down one step, or stays when it is the last price.
    fn lower(&mut self, lowest: u32, offer: u32, better: bool) -> Turn {
        if self.asked <= lowest || self.counters >= COUNTERS {
            // A better bid is still a talk. The same words again are not.
            return if better { act(Move::Hold, Some(self.asked), Mood::Idle) } else { self.lose_patience(Move::Hold) };
        }
        self.counters += 1;
        // With a bid, meet them half way. With only a "no", come down a third of the way.
        let step = if offer > 0 { (self.asked - offer) / 2 } else { (self.asked - lowest) / 3 };
        let step = if self.counters == 1 {
            let kind = if self.respect.kind { STEP } else { 0 };
            step + kind + match self.day {
                Some(Day::First) => STEP,
                Some(Day::Queue) => kind,
                _ => 0,
            }
        } else { step };
        self.asked = round(self.asked.saturating_sub(step)).clamp(lowest, self.asked - 10);
        act(Move::Counter, Some(self.asked), Mood::Idle)
    }

    fn lose_patience(&mut self, mv: Move) -> Turn {
        self.patience -= 1;
        if self.patience <= 0 {
            self.lose(Move::NpcLeaves)
        } else {
            act(mv, Some(self.asked), Mood::Annoyed)
        }
    }

    fn win(&mut self, price: u32) -> Turn {
        self.stage = Stage::Won;
        self.asked = price;
        self.paid = Some(price);
        act(Move::Agree, Some(price), Mood::Happy)
    }

    fn lose(&mut self, mv: Move) -> Turn {
        self.stage = Stage::Lost;
        act(mv, None, Mood::Leaving)
    }

    /// The meter, and with it the price. Only words that the ear is sure of count, so a doubt never costs anything. One
    /// slip alone on a line is shown and can be drilled, but it counts as a doubt here: the ear can be wrong about one
    /// word, and a player must not pay for that.
    fn listen(&mut self, report: &Report) {
        let of = |v| report.words.iter().filter(|w| w.verdict == v).count() as i32;
        let ok = of(Verdict::Ok);
        let slips = Some(report.words.iter().filter(|w| counts(w) && self.by_heart.as_ref() != Some(&w.meant)).count() as i32).filter(|n| *n > 1).unwrap_or(0);
        if ok + slips > 0 {
            let gain = 14 * ok / (ok + slips) - (5 * slips).min(14);
            self.local = (self.local + gain).clamp(0, 100);
        }
        for w in &report.words {
            match (w.verdict, &w.slip) {
                (Verdict::Slip, Some(s)) if counts(w) => self.slip(&w.meant, s.kind),
                (Verdict::Ok, _) => self.fix(&w.meant),
                _ => {}
            }
        }
    }

    fn slip(&mut self, word: &str, kind: SlipKind) {
        if !self.slipped.iter().any(|f| f.meant == word) {
            self.slipped.push(Fixed { meant: word.into(), kind });
        }
    }

    /// The player said one word again. A word that slipped before and is right now counts as fixed, and the meter goes up.
    /// Each word does this once in a play. True when it was that time: see [`Game::come_down`].
    pub fn drilled(&mut self, word: &str, right: bool) -> bool {
        if right {
            self.not_sure.retain(|w| w != word);
        }
        if !right || !self.slipped.iter().any(|f| f.meant == word) {
            return false;
        }
        let first = !self.fixed.iter().any(|f| f.meant == word);
        self.fix(word);
        if first {
            self.local = (self.local + 4).min(100);
        }
        first
    }

    /// The character likes a fixed word: the price on the table comes down one step, and never below the lowest price.
    pub fn come_down(&mut self, scene: &Scene) {
        if self.stage == Stage::Bargain {
            let lowest = lowest_price(scene.money, self.local).min(self.asked);
            self.asked = self.asked.saturating_sub(10).max(lowest);
        }
    }

    fn fix(&mut self, word: &str) {
        self.not_sure.retain(|w| w != word);
        if let Some(i) = self.slipped.iter().position(|f| f.meant == word) {
            let fixed = self.slipped.remove(i);
            if !self.fixed.contains(&fixed) {
                self.fixed.push(fixed);
            }
        }
    }

    /// The first trap that this line fell into. Each one works once.
    fn spring(&mut self, scene: &Scene, report: &Report) -> Option<usize> {
        let fell = |t: &Trap| report.words.iter().any(|w| counts(w) && fell(t, w, scene));
        let i = scene.traps.iter().position(|t| !self.sprung.contains(&t.meant) && fell(t))?;
        self.sprung.push(scene.traps[i].meant.clone());
        Some(i)
    }

    /// Up to three lines that the player can say next, with the price that belongs in an offer. The choice changes from
    /// turn to turn, and it starts with the easiest line. The first person who had never seen the game got nine words for the
    /// first offer.
    pub fn hints<'a>(&self, scene: &'a Scene) -> Vec<(&'a Hint, Option<u32>)> {
        if self.over() {
            return vec![];
        }
        let turn = self.turn as usize;
        let one = |says: Says, level: Option<u8>, skip: usize| {
            let fit: Vec<&Hint> =
                scene.hints.iter().filter(|h| h.says == says && level.is_none_or(|l| h.level == l)).collect();
            (!fit.is_empty()).then(|| fit[skip % fit.len()])
        };
        match self.stage {
            Stage::Greet | Stage::Want => {
                let says = if self.stage == Stage::Greet { Says::Greet } else { Says::Want };
                (1..=3).filter_map(|l| one(says, Some(l), turn)).map(|h| (h, None)).collect()
            }
            _ => {
                // The first answer to a price is a short line. Each time that the price comes down, the next line may be longer.
                let up_to = 1 + self.counters.min(2) as u8;
                let step = |says: Says| scene.hints.iter().filter(|h| h.says == says && h.level <= up_to).map(|h| h.level).max();
                let out = if turn % 2 == 0 { Says::Leave } else { Says::No };
                let bid = self.next_bid(scene).map(|bid| (Says::Offer, Some(bid)));
                bid.into_iter()
                    .chain([(Says::Yes, None), (out, None)])
                    .filter_map(|(says, bid)| Some((one(says, step(says), turn)?, bid)))
                    .collect()
            }
        }
    }

    /// A sensible bid: near what a local pays first, then a small step up each time. A price that the player named before
    /// the first quote was not answered yet, so it comes first. Never the price on the table. `None` when no bid makes sense:
    /// it would be less than the player already offered, or the same offer that was refused and still is not enough.
    fn next_bid(&self, scene: &Scene) -> Option<u32> {
        let m = scene.money;
        let named = self.named.max(self.last_offer).unwrap_or(0);
        let bid = match self.last_offer {
            None => m.floor.max(named.div_ceil(10) * 10),
            Some(_) => round(named.max(m.floor - m.floor / 4)) + 10,
        };
        let bid = bid.min(self.asked.saturating_sub(10)).max(10);
        let refused = self.last_offer.is_some_and(|last| bid <= last) && bid < lowest_price(m, self.local).min(self.asked);
        (bid >= named && !refused).then_some(bid)
    }
}

fn fell(t: &Trap, w: &WordReport, scene: &Scene) -> bool {
    w.meant == t.meant && compare(&t.heard, &w.heard, scene.lang).same()
}

/// The character is puzzled, and never angry: it may be the ear that is wrong.
fn misheard(trap: usize) -> Turn {
    Turn { trap: Some(trap), ..act(Move::Misheard, None, Mood::Confused) }
}

fn act(mv: Move, price: Option<u32>, mood: Mood) -> Turn {
    Turn { mv, price, mood, trap: None, asks_price: false }
}

/// The price in a line that the player read.
enum PriceIn {
    /// It is no bid.
    None,
    Heard,
    /// The bid of our line. The number in it did not come through.
    Unclear(u32),
}

/// Did the ear get the number? `asked`: the bid that he asked for in the turn before. In free speech there is no line of ours to
/// compare with: a number that the words gave is the number.
fn price_in(scene: &Scene, said: &Said, report: &Report, asked: Option<u32>) -> PriceIn {
    if !matches!(said.act, Act::Offer | Act::Other | Act::Unclear) {
        return PriceIn::None;
    }
    let rupees = |text: &str| strict_ear::rupees(text, scene.lang);
    let offer = said.offer.filter(|_| said.act == Act::Offer);
    let line = report.meant.as_str();
    let ours = |bid: &u32| {
        let is = |text: &str| text.split_once(OFFER).is_some_and(|(a, b)| line.starts_with(a) && line.ends_with(b));
        let hint = |h: &Hint| h.says == Says::Offer && (is(&h.text) || h.mixed.as_deref().is_some_and(is));
        asked == Some(*bid) || scene.hints.iter().any(hint)
    };
    let Some(bid) = rupees(line).filter(ours) else {
        return if offer.is_some() { PriceIn::Heard } else { PriceIn::None };
    };
    let number = || report.words.iter().filter(|w| rupees(&w.meant).is_some());
    let wrong = number().any(|w| matches!(w.verdict, Verdict::Slip | Verdict::Missing));
    let unsure = number().any(|w| w.verdict == Verdict::Unsure);
    match offer {
        Some(offer) if !wrong && (!unsure || offer == bid) => PriceIn::Heard,
        None if !wrong && !unsure => PriceIn::None,
        _ => PriceIn::Unclear(bid),
    }
}

/// To the nearest 10. Every price that is said has words in the numbers file.
fn round(price: u32) -> u32 {
    (price + 5) / 10 * 10
}

/// An outsider hears the outsider price, a local hears the fair one, and most people are in between.
pub fn first_price(m: Prices, local: i32) -> u32 {
    let far = (100 - local.clamp(0, 100)) as u32;
    round(m.fair + (m.outsider - m.fair) * far / 100)
}

/// The least that the character takes from this player. Half of the way that the first price has.
pub fn lowest_price(m: Prices, local: i32) -> u32 {
    let far = (100 - local.clamp(0, 100)) as u32;
    round(m.floor + (m.outsider - m.floor) * far / 200)
}
