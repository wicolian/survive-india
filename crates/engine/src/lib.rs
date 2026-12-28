//! The rules of the street. Pure Rust, no network.
//!
//! A turn goes through three steps, and the caller runs the model between them:
//! 1. [`understand`] turns the transcript, and the model's reading of it, into a [`Said`]. Rust has the last word.
//! 2. [`Game::step`] picks the character's [`Move`] and every number.
//! 3. [`voice::check`] decides if the model's wording of that move may be spoken. If not, the scene has fixed lines.

mod day;
mod game;
mod heard;
mod lesson;
mod library;
mod numbers;
mod scene;
pub mod talk;
mod tone;
mod tongue;
mod understand;
pub mod voice;

pub use day::{replay_question, spoken_words, Day};
pub use game::*;
pub use heard::{compare as compare_plain, compare_in, one_form, HeardLanguage, HeardPhrase, HeardWord, Measured, NotCompared, State};
pub use lesson::{Insult, LessonTone};
pub use library::*;
pub use numbers::Numbers;
pub use scene::*;
pub use tone::*;
pub use tongue::{only_a_breath, Tongue};
pub use understand::*;
