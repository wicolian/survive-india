//! The Cloudflare Worker of Survive India. See `README.md` in this folder for how to run it.

pub mod budget;
pub mod busy;
pub mod contract;
pub mod desk;
pub mod home;
pub mod judge;
pub mod kept;
pub mod near;
pub mod play;
pub mod pots;
mod private;
pub mod sound;
pub mod street;
pub mod talk;

#[cfg(target_arch = "wasm32")]
mod worker_glue;

#[cfg(any(test, target_arch = "wasm32"))]
mod voice_note;
