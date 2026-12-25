//! Saaras writes a letter with a dot below as one sign or as two. Our files always have two.

use edge::desk::Desk;
use engine::{Library, Tone};
use sarvam::mock::{speech, Mock};
use sarvam::Sarvam;
use strict_ear::{Lang, Verdict};

#[tokio::test]
async fn a_word_with_a_dot_below_is_the_same_word_in_both_forms_for_the_tone_the_price_and_the_ear() {
    let library = Library::built_in();
    let sarvam = Sarvam::new(Mock::default(), "k");
    let desk = Desk::new(&sarvam, &library);
    // The mock writes what was said, sign for sign.
    let hindi = desk.transcribe(&speech("मा\u{95e} कीजिए, डे\u{95d} सौ"), Lang::Hi, &[]).await.unwrap();
    assert_eq!(library.manners[&Lang::Hi].find(&hindi).map(|f| f.tone), Some(Tone::Sorry), "he stays angry at a sorry");
    assert_eq!(library.numbers[&Lang::Hi].find(&hindi).iter().map(|a| a.value).collect::<Vec<_>>(), [150]);
    // The model writes the lines of the driver, and it can use the other form too.
    assert!(library.insults("तुम बेवकू\u{95e} हो", Lang::Hi), "a slur gets past the list");

    let (one, two) = ("কাপড় ধো\u{9df}া হবে", "কাপড় ধোয\u{9bc}া হবে");
    for (meant, heard) in [(two, one), (one, two), (one, one)] {
        let report = desk.hear(&speech(heard), meant, Lang::Bn).await.unwrap().report;
        assert!(report.words.iter().all(|w| w.verdict == Verdict::Ok), "{meant:?} {heard:?}: {:?}", report.words);
    }
}
