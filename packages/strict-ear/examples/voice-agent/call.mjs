// A call with two clips in place of a caller: node call.mjs
// The first clip has a slip (halli, lizard). The second one is the word alone, said right (haLLi, village).
import { readFile, writeFile } from "node:fs/promises";
import { strictTurn } from "./strict-turn.mjs";

const key = process.env.SARVAM_API_KEY;
const clips = ["../clips/lizard.wav", "../clips/village-word.wav"];
const lang = "kn-IN";

async function hear() {
  const clip = clips.shift();
  console.log(`caller  ${clip}`);
  return readFile(new URL(clip, import.meta.url));
}

async function say(word) {
  const text = `ಈ ಪದ ಮಾತ್ರ ಮತ್ತೆ ಹೇಳಿ: ${word.meant}`; // "Say only this word again: ..."
  const answer = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, language_code: lang, model: "bulbul:v4-flash", speaker: "chaitra_kn_conversation", pace: 0.9 }),
  });
  if (!answer.ok) throw new Error(`text-to-speech answered with ${answer.status}`);
  await writeFile("again.wav", Buffer.from((await answer.json()).audios[0], "base64")); // your bot plays this
  console.log(`bot     ${text}   (heard ${word.heardRoman}, not ${word.meantRoman})`);
}

const { report, open, unsure } = await strictTurn({ meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", lang, ear: { apiKey: key }, hear, say });
console.log(`the transcript alone said: ${report.heard}`);
console.log(open.length ? `still wrong: ${open.map((w) => w.meant).join(" ")}` : "the line is right now");
if (unsure.length) console.log(`not sure: ${unsure.map((w) => w.meant).join(" ")}`);
