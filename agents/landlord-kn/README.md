# The phone rings: a landlord in Jayanagar

You saw a "To let" board, and Uma picks up the phone. No face, no gestures: only Kannada. Ask for the rent, talk the deposit down, arrange a visit.

- `agent.json`: the agent as code. Voice, greeting, facts, the money, and a line for each move.
- `calls/first-call.json`: what a test caller says. `calls/first-call.transcript.json`: that call, made on 25 Dec 2026 with real Sarvam answers and voices. For the sound, set `REACH_SOUND=call.wav` on the command below.
- `prompt.md`: the same character for Sarvam Voice Agents.

## What works now

The call runs on our own Sarvam key: Saaras listens, Prism says what the caller wants, **Rust decides the deposit**, Sarvam 105B finds the words, Bulbul speaks. The code is `Reach::answer_call` in `crates/reach`.

```
cargo run -p reach --example phone --features native -- agents/landlord-kn first-call
```

In the kept call the deposit goes from one lakh to 80,000 to 60,000. The caller speaks Hindi once. Uma hears it, asks for Kannada, and does not come down for it. The caller is a Bulbul voice, not a person. No native speaker has checked the lines.

## Why Uma is not on Sarvam Voice Agents

There the model says the sum itself. Here Rust picks it and throws away a line that names another one. The agent that does run on Voice Agents is Manju, who has no money in his talk: [`agents/phone`](../phone/README.md). `prompt.md` in this folder was written for a hosted Uma and is not in use.
