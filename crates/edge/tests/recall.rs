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
