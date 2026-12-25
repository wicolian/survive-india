//! A small typed client for Sarvam: speech-to-text, text-to-speech, translation, chat and voice copy.
//!
//! The client owns the shapes, the time limits, the retries and the price of each call. How bytes travel is behind
//! [`Transport`], so the same code runs inside a Cloudflare Worker and in a test.

mod client;
mod cost;
mod multipart;
mod transport;
pub mod wav;

#[cfg(any(test, feature = "mock"))]
pub mod mock;
#[cfg(feature = "native")]
pub mod native;

pub use client::*;
pub use cost::{Bill, Cost, Product};
pub use transport::*;
