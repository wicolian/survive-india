# Survive India

**The street hears what you really said.**

A voice game for people who are new to a city in India. You talk to the street in the local language. If you say "lizard" when you mean "village", the auto driver hears "lizard".

Built for the Sarvam Year-End Hackathon, 25 to 29 Dec 2026. Track: Learn a New Skill.

## Why

Speech-to-text is built to understand you in spite of your slips. In a full sentence it writes the word you meant. So a voice tutor that reads the transcript cannot tell you that you said it wrong.

On day 1 we planted one slip in each of 24 Kannada clips. In a full sentence, Sarvam speech-to-text wrote the correct word 17 times. Heard one word at a time, it caught about twice as many slips. The test and its limits are in [`lab/strict-ear/RESULTS.md`](lab/strict-ear/RESULTS.md).

`strict-ear` (in `crates/ear`) turns that into a method: plan narrow listens for each word, run them on Sarvam speech-to-text, and join the answers into "meant against heard".

## Status

Day 1. The layout is in [`AGENTS.md`](AGENTS.md). Nothing here is playable yet. The game, the ear and the 3D street are in work.

## An honest note

Before the hackathon I built a private practice prototype of a street voice game. The rule here is that projects start from scratch, so nothing from it is in this repo: no code, no content, no assets. This repo started empty on 25 Dec 2026.
