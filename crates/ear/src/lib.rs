//! strict-ear: what was really said.
//!
//! Speech-to-text is built to understand a speaker in spite of slips. In a full
//! sentence it writes the word the speaker meant. This crate plans a set of
//! narrower listens (one word at a time, with the near words as rivals) and
//! joins the answers into a report: what was meant, what was heard, where.
//!
//! The crate does no network calls. The caller runs each [`Probe`] against
//! speech-to-text and gives the text back.
//!
//! ```
//! use strict_ear::*;
//! # fn run(p: Probe) -> ProbeResult { ProbeResult { id: p.id, text: "".into(), words: vec![] } }
//! let plan = plan("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", Lang::Kn);
//! let mut heard = vec![];
//! loop {
//!     let probes = next(&plan, &heard);
//!     if probes.is_empty() { break }
//!     for p in probes { heard.push(run(p)) }      // the caller's speech-to-text
//! }
//! let report = report(&plan, &heard);
//! ```
//!
//! # The Roman scheme
//!
//! [`roman`] writes all languages with one scheme. It aims at a learner who
//! reads English, not at a scholar.
//!
//! | Rule | Example |
//! |---|---|
//! | A capital letter: curl the tongue back | `haLLi` village, `halli` lizard; `T D N L Sh` |
//! | A doubled vowel is long | `haalu` milk, `hallu` tooth; `aa ii uu ee oo` |
//! | A doubled consonant is held longer | `illi` here, `ili` rat |
//! | `h` after a consonant is a puff of air | `kha gha tha dha bha` |
//! | `t d` touch the teeth, softer than in English | `tumbaa` |
//! | `n` after a vowel in Hindi, Punjabi, Marathi and Gujarati can be a nasal vowel | `main` |
//! | `zh` is the Tamil and Malayalam curled r | `tamizh` |
//! | `rr` is the hard r of Malayalam | `marram` tree |
//! | `R` is the flapped D of Hindi, Punjabi, Bengali and Odia | `laRkaa` |
//!
//! Vowel length is written only where the language uses it: Hindi `e` and `o`
//! have no short partner and get one letter, and so do i and u in Marathi,
//! Gujarati, Bengali and Odia. Vowels that are written but not said are left
//! out (Hindi `kamal`, not `kamala`). Tamil letters are written as they sound
//! in their place (`k` or `g`, `t` or `d`). The spelling follows rules, not a
//! dictionary, so some words come out a little different from how people say them.

mod arabic;
mod api;
mod compare;
mod known;
mod line;
mod listen;
mod prices;
mod rivals;
mod roman;
mod script;
mod settings;
mod sound;

pub use api::*;
pub use compare::{compare, Comparison, Difference};
pub use known::known;
pub use line::{not_this_line, other_line, without_far_guesses};
pub use prices::{english_number_word, english_numbers, rupees, EnglishNumber};
pub use listen::{hear_word, listens, next, next_careful, number_words, plain_words, plan, report, report_with_lost, written_as_another, WordHeard};
pub use rivals::rivals;
pub use roman::{aksharas, roman, roman_as_people_write};
