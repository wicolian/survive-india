# Working in this repo

Survive India is built for the Sarvam Year-End Hackathon (25 to 29 Dec 2026). All code here is written in that week.

## Layout

| Path | What it is |
|---|---|
| `crates/ear` | `strict-ear`: plans narrow listens and joins them into "meant against heard". No network. |
| `crates/sarvam` | Typed client for the Sarvam APIs. Runs on Cloudflare Workers and on a laptop. |
| `crates/engine` | The rules of the street: prices, turns, who wins. No model decides money. |
| `crates/edge` | The Cloudflare Worker: `/v1/ear`, the game API, the daily spend guard. |
| `web` | The app: React, TypeScript, three.js. |
| `content` | Scenes, lines and near-word pairs for each language. |
| `lab` | Tests of the ear against real speech-to-text. Numbers in the README come from here. |

## Rules

- Numbers are honest. Say what was tested, with what voices, and what was not.
- The model talks. Rust decides money and scores.
- Blame a speaker for a slip only when the listens agree. When they do not, the answer is "not sure".
- No secrets in the repo. Keys come from the environment.
- A voice is copied only for its own speaker, after a clear yes, and is not kept.
- App text: short, plain words. No em dash, en dash or middle dot.
- A test must prove a behaviour a person can see. Never change what an older test expects to make a change pass.
