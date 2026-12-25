//! The Cloudflare Worker of Survive India. See `README.md` in this folder for how to run it.

pub mod budget;
pub mod contract;
pub mod desk;
pub mod eleven;
pub mod home;
pub mod kept;
pub mod play;
pub mod sound;
pub mod street;

#[cfg(target_arch = "wasm32")]
mod worker_glue;
