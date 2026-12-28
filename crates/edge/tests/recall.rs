//! A word that somebody missed comes back in the next ride, where it does its job.

use edge::contract::{Line, TurnOut};
use edge::desk::Desk;
use edge::play::{Session, Street};
use edge::sound::Signer;
use engine::{spoken_words, Library, Says, Scene};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;

const NOW: u64 = 1_800_000_000_000;

struct Town {
    sarvam: Sarvam<Mock>,
    library: Library,
    signer: Signer,
}

impl Town {
    fn new() -> Town {
        Town { sarvam: Sarvam::new(Mock::default().chat(|_| "not json".into()), "k"), library: Library::built_in(), signer: Signer::new("k") }
    }

    fn street(&self) -> Street<'_, Mock> {
        Street { desk: Desk::new(&self.sarvam, &self.library), signer: &self.signer }
    }

    fn again(&self, scene: &Scene, words: &[&str]) -> (Session, TurnOut) {
        self.street().start_again(scene, "ride".into(), "en-IN", NOW, Some(&[]), words.iter().map(|w| w.to_string()).collect())
    }

    /// The first ride in this city.
    fn first(&self, scene: &Scene) -> (Session, TurnOut) {
        self.street().start(scene, "ride".into(), "en-IN", NOW)
    }

    async fn says(&self, session: &mut Session, line: &Line, said: &str) -> TurnOut {
        self.street().turn(session, &speech(said), Some(&line.id), NOW + 1).await.unwrap()
    }

    async fn say(&self, session: &mut Session, line: &Line) -> TurnOut {
        self.street().turn(session, &speech(&line.text), Some(&line.id), NOW + 1).await.unwrap()
    }
}

fn recalls(out: &TurnOut) -> Vec<Option<&str>> {
    out.say.iter().map(|l| l.recall.as_deref()).collect()
}

/// In each city: the place comes back when he asks where to go, and the word of an offer when he named his price.
#[tokio::test]
async fn a_missed_word_comes_back_in_the_line_of_the_moment_that_needs_it() {
    let town = Town::new();
    for scene in &town.library.scenes {
        // A word that stands only in lines of this one move.
        let only = |says: Says| {
            let words = scene.hints.iter().filter(|h| h.says == says).flat_map(|h| spoken_words(&h.text));
            words.filter(|w| !w.is_ascii()).find(|w| scene.hints.iter().all(|h| h.says == says || !spoken_words(&h.text).any(|x| x == *w))).unwrap()
        };
        let (place, offer) = (only(Says::Want), only(Says::Offer));
        let (mut session, start) = town.again(scene, &[offer, place]);
        assert!(start.say.iter().all(|l| l.id != "replay" && l.recall.is_none()), "{}: {:?}", scene.id, start.say);

        let want = town.say(&mut session, &start.say[0]).await;
        assert_eq!((recalls(&want)[0], want.say.len()), (Some(place), 3), "{}", scene.id);
        assert!(want.say[0].id.starts_with("want") && spoken_words(&want.say[0].text).any(|w| w == place));

        let price = town.say(&mut session, &want.say[0]).await;
        assert!(price.money.asked > 0 && price.say[0].id.starts_with("offer") && price.say[0].text.contains(offer), "{}: {:?}", scene.id, price.say);
        assert_eq!((recalls(&price), session.say[0].offer.is_some()), (vec![Some(offer), None, None], true), "{}", scene.id);

        // It was said, so it does not come back.
        let after = town.say(&mut session, &price.say[0]).await;
        assert!(after.say.iter().all(|l| l.recall.is_none()));
    }
}

#[tokio::test]
async fn a_missed_word_never_takes_the_deal_or_ends_the_ride_first() {
    let town = Town::new();
    let scene = town.library.scene("bengaluru-auto").unwrap();
    // "I have to get home" stands only in a line that takes the deal.
    let (mut session, start) = town.again(scene, &["ಸೇರ್ಬೇಕು"]);
    let want = town.say(&mut session, &start.say[0]).await;
    let price = town.say(&mut session, &want.say[0]).await;
    assert!(price.say[0].id.starts_with("offer"));
    let line = price.say.iter().find(|l| l.recall.is_some()).unwrap();
    assert_eq!((line.id.as_str(), line.recall.as_deref()), ("yes-3", Some("ಸೇರ್ಬೇಕು")));
}

fn gap(out: &TurnOut) -> Option<&Line> {
    out.say.iter().find(|l| l.recall.is_some())
}

/// The first two lines are read as they stand. Later a word that the player said comes back as a gap: one in a line, two in a
/// ride at most, never the number of the price, and never in a line that takes his price or walks away.
#[tokio::test]
async fn a_first_ride_asks_for_a_word_that_was_said_in_it() {
    let town = Town::new();
    for scene in &town.library.scenes {
        let (mut session, mut out) = town.first(scene);
        let (mut said, mut gaps) = (vec![], vec![]);
        while out.receipt.is_none() {
            for line in out.say.iter().filter(|l| l.recall.is_some()) {
                let word = line.recall.as_deref().unwrap();
                let hint = scene.hints.iter().find(|h| h.id == line.id).unwrap();
                assert!(out.turn >= 2 && matches!(hint.says, Says::Offer | Says::No), "{}: {line:?}", scene.id);
                assert!(said.iter().any(|w| w == word) && spoken_words(&hint.text).any(|w| w == word), "{}: {line:?}", scene.id);
            }
            let line = gap(&out).unwrap_or(&out.say[0]).clone();
            gaps.extend(line.recall.clone());
            said.extend(spoken_words(&line.text).map(String::from));
            out = town.say(&mut session, &line).await;
        }
        assert!((1..=2).contains(&gaps.len()) && gaps.first() != gaps.get(1), "{}: {gaps:?}", scene.id);
    }
}

#[tokio::test]
async fn a_word_that_slipped_in_a_first_ride_comes_back_before_one_that_was_right() {
    let town = Town::new();
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, start) = town.first(scene);
    // "Hello, rice": he is puzzled, and the ride goes on.
    let puzzled = town.says(&mut session, &start.say[0], "ನಮಸ್ಕಾರ ಅನ್ನ").await;
    let mut out = town.say(&mut session, &puzzled.say[0]).await;
    while gap(&out).is_none() {
        out = town.say(&mut session, &out.say[0].clone()).await;
    }
    assert_eq!(gap(&out).unwrap().recall.as_deref(), Some("ಅಣ್ಣ"));
}

/// The number is on the screen, so the bid is the same bid with the hidden word and without it.
#[tokio::test]
async fn a_hidden_word_that_is_wrong_or_missing_never_costs_the_fare() {
    let town = Town::new();
    for scene in &town.library.scenes {
        let (mut session, mut out) = town.first(scene);
        while gap(&out).is_none() {
            out = town.say(&mut session, &out.say[0].clone()).await;
        }
        let line = gap(&out).unwrap().clone();
        let word = line.recall.as_deref().unwrap();
        let without = line.text.replace(word, "").split_whitespace().collect::<Vec<_>>().join(" ");
        let right = town.say(&mut session.clone(), &line).await;
        let missing = town.says(&mut session, &line, &without).await;
        assert_eq!((missing.money.asked, missing.money.paid, missing.stage), (right.money.asked, right.money.paid, right.stage), "{}: {without}", scene.id);
    }
}

/// Two slips in one line lower the meter, and the price hangs on it. A slip in the hidden word is not one of them.
#[tokio::test]
async fn a_slip_in_the_hidden_word_does_not_lower_the_meter() {
    let town = Town::new();
    let scene = town.library.scene("bengaluru-auto").unwrap();
    let (mut session, mut out) = town.first(scene);
    while gap(&out).is_none() {
        out = town.say(&mut session, &out.say[0].clone()).await;
    }
    let line = gap(&out).unwrap().clone();
    assert_eq!(line.recall.as_deref(), Some("ಬರ್ತೀರಾ"));
    let slips = line.text.replace("ಅಣ್ಣ", "ಅನ್ನ").replace("ಬರ್ತೀರಾ", "ಬರ್ತಿರಾ");
    let mut read = session.clone();
    read.say.iter_mut().for_each(|l| l.recall = None);
    let (hidden, read) = (town.says(&mut session, &line, &slips).await, town.says(&mut read, &line, &slips).await);
    assert_eq!(hidden.ear.unwrap().words.iter().filter(|w| w.verdict == strict_ear::Verdict::Slip).count(), 2);
    assert!(hidden.local > out.local && read.local < hidden.local, "{} {} {}", out.local, read.local, hidden.local);
}
