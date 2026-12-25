//! 50 things that a player can say, with the readings that the real model gave. See eval/sentences.json.

use edge::desk::code;
use engine::{understand, Act, Library, Reading, Said};
use serde::Deserialize;

#[derive(Deserialize)]
struct Row {
    line: String,
    asked: u32,
    acts: Vec<Act>,
    offers: Vec<Option<u32>>,
    reading: Option<Reading>,
}

fn rows() -> Vec<Row> {
    #[derive(Deserialize)]
    struct File {
        rows: Vec<Row>,
    }
    serde_json::from_str::<File>(include_str!("../eval/sentences.json")).unwrap().rows
}

fn each(mut judge: impl FnMut(&Row, &dyn Fn(Option<&Reading>) -> Said)) {
    let library = Library::built_in();
    let scene = library.scene("bengaluru-auto").unwrap();
    let numbers = library.numbers(scene.lang).unwrap();
    assert_eq!(code(scene.lang), "kn-IN");
    for row in rows() {
        judge(&row, &|reading| understand(reading, &row.line, scene, numbers, row.asked));
    }
}

#[test]
fn with_the_model_every_line_counts_as_what_it_says() {
    each(|row, say| {
        let said = say(row.reading.as_ref());
        // In the bargain the engine does the same thing for a wish and for other talk.
        let act = if row.asked > 0 && said.act == Act::Want { Act::Other } else { said.act };
        assert!(row.acts.contains(&act) && row.offers.contains(&said.offer), "{}: {said:?}, the model said {:?}", row.line, row.reading);
    });
}

/// The model can be down, late or wrong. Then a line may be missed, but it must not cost the player money.
#[test]
fn no_reading_can_turn_a_refusal_or_a_discount_into_a_payment() {
    let acts = [Act::Greet, Act::Want, Act::Offer, Act::Yes, Act::No, Act::Less, Act::Leave, Act::Other, Act::Unclear];
    each(|row, say| {
        let pays_nothing = !row.acts.contains(&Act::Yes) && !row.acts.contains(&Act::Offer);
        // A number that is not in the line is thrown away, so these are the ones that can do harm.
        let mut wrong = vec![];
        for act in acts {
            for offer in [None, Some(50), Some(220)] {
                wrong.extend([None, Some(20), Some(50)].map(|off| Reading { act, place: engine::Place::None, offer, off }));
            }
        }
        for reading in std::iter::once(None).chain(wrong.iter().map(Some)) {
            let said = say(reading);
            let has_refusal = row.acts.first() == Some(&Act::No) && row.asked > 0;
            if pays_nothing && has_refusal {
                assert!(said.act != Act::Yes && said.act != Act::Offer, "{} read as {reading:?} gave {said:?}", row.line);
            }
            let has_discount = row.acts.contains(&Act::Less) || row.offers.iter().flatten().any(|o| *o == 170);
            if let Some(offer) = said.offer.filter(|o| *o < row.asked / 2 && (has_discount || reading.is_none())) {
                assert!(row.offers.contains(&Some(offer)), "{} read as {reading:?} became a bid of {offer}", row.line);
            }
        }
    });
}

/// The ear learns languages that Sarvam cannot speak. A caller who asks the street for one must get a reason, not a ride
/// without a voice, and a player who reads such a language gets English.
#[test]
fn a_language_without_a_voice_is_for_the_ear_only() {
    for (it, _) in reach::EAR_ONLY {
        assert_eq!(edge::desk::street(it), Err(edge::desk::NO_VOICE), "{it}");
        assert_eq!(edge::desk::speaks(it), None, "{it}");
        if let Some(lang) = edge::desk::lang(it) {
            assert_eq!(code(lang), it, "Sarvam gets the wrong language");
        }
    }
    assert!(edge::desk::street("kn-IN").is_ok());
    assert_ne!(edge::desk::street("xx-IN"), Err(edge::desk::NO_VOICE));
}
