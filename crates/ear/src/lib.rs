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
//! ```text
//! let plan = plan("ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", Lang::Kn);
//! let mut heard = vec![];
//! loop {
//!     let probes = next(&plan, &heard);
//!     if probes.is_empty() { break }
//!     for p in probes { heard.push(run(p)) }      // the caller's speech-to-text
//! }
//! let report = report(&plan, &heard);
//! ```

mod api;
pub use api::*;
