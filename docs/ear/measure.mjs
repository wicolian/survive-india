// Measures one check on your own key: calls, billed seconds, rupees and time. It asks Sarvam each time, with no cache.
//
//   cd packages/strict-ear && npm install && cd -
//   SARVAM_API_KEY=... node docs/ear/measure.mjs            about 90 seconds and 3 rupees; writes measured.json next to it
//   SARVAM_API_KEY=... node docs/ear/measure.mjs passage    only one case: one, line or passage
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { check } from "../../packages/strict-ear/dist/index.js";

const clips = new URL("../../packages/strict-ear/examples/clips/", import.meta.url);
const line = "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ";
const passage = `${line}. ಅಲ್ಲಿ ಒಂದು ದೊಡ್ಡ ಮರ ಇದೆ. ಮರದ ಕೆಳಗೆ ಒಂದು ಬಾವಿ ಇದೆ. ಮಕ್ಕಳು ಅಲ್ಲಿ ಆಟ ಆಡುತ್ತಾರೆ.`;
const CASES = [
  { name: "one word", file: "village-word.wav", meant: "ಹಳ್ಳಿ", runs: 6 },
  { name: "a line of 5 words", file: "lizard.wav", meant: line, runs: 10 },
  { name: "a passage of 19 words", file: "passage.wav", meant: passage, runs: 4 },
];
const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey) throw new Error("set SARVAM_API_KEY");

let refused = 0;

/** Keeps the time of the first listen alone, which is what a plain transcript takes, and counts the refusals. */
function timed(times) {
  return async (url, init) => {
    const start = performance.now();
    const answer = await fetch(url, init);
    const body = await answer.arrayBuffer();
    if (!answer.ok) refused += 1;
    if (init.body.get("timestamp_granularity")) times.push(performance.now() - start);
    return new Response(body, answer);
  };
}

const middle = (all) => Math.round([...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]);
const out = new URL("measured.json", import.meta.url);
/** The commit of the ear that was measured. The numbers hold for that recipe. */
const ear = execFileSync("git", ["log", "-1", "--format=%h", "--", new URL("../../crates/ear/src", import.meta.url).pathname], { encoding: "utf8", cwd: new URL(".", import.meta.url).pathname }).trim();
const { rows } = await readFile(out, "utf8").then(JSON.parse, () => ({ rows: {} }));
for (const { name, file, meant, runs } of CASES.filter((c) => c.name.includes(process.argv[2] ?? ""))) {
  const audio = await readFile(new URL(file, clips));
  const ms = [], first = [];
  let last;
  let crowded = 0;
  const answers = new Set();
  while (ms.length < runs && crowded < runs) {
    // A new account may send 150 requests a minute. This stays at 100, so that a try again does not spoil a time.
    const start = Date.now();
    refused = 0;
    const report = await check({ meant, lang: "kn-IN", audio, apiKey, fetch: timed(first) });
    // Somebody else is on this account at the same moment: that is not the time of a check.
    if (refused) {
      crowded += 1;
      await new Promise((done) => setTimeout(done, 10_000));
    }
    else ms.push((last = report).ms);
    answers.add(report.words.map((w) => w.verdict).join(" "));
    await new Promise((done) => setTimeout(done, Math.max(0, (report.words.length / 100) * 60_000 - (Date.now() - start))));
  }
  if (!last) throw new Error("the account is too busy to measure: try again later");
  const { calls, seconds, rupees } = last.usage;
  rows[name] = { day: new Date().toISOString().slice(0, 10), ear, words: last.words.length, runs: ms.length, calls, billedSeconds: seconds, rupees: +rupees.toFixed(3), ms: { least: Math.min(...ms), median: middle(ms), most: Math.max(...ms) }, firstListenMs: middle(first), crowded, differentAnswers: answers.size };
  console.log(name, JSON.stringify(rows[name]));
  await writeFile(out, `${JSON.stringify({ rows }, null, 2)}\n`);
}
