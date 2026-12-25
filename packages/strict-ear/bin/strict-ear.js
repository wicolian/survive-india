#!/usr/bin/env node
// strict-ear check clip.wav "the line" --lang kn-IN
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { check, rivals, roman, EarError } from "../dist/index.js";

const HELP = `What was really said, word by word.

  strict-ear check <clip.wav> "<the line>" --lang kn-IN [--json]
  strict-ear rivals <word> --lang kn-IN [--json]      the near words that a learner may say

check needs one of these:
  SARVAM_API_KEY    your Sarvam key: the check runs on this machine
  EAR_ENDPOINT      the URL of an ear, or --endpoint <url>

Languages: kn-IN hi-IN ta-IN te-IN ml-IN mr-IN bn-IN gu-IN pa-IN od-IN en-IN
New, not measured yet: ne-IN kok-IN mai-IN doi-IN brx-IN sa-IN as-IN sd-IN sat-IN mni-IN ur-IN ks-IN`;

const color = (n, text) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${n}m${text}\x1b[0m` : text);
const MARK = { ok: color(32, "ok     "), slip: color(31, "slip   "), unsure: color(33, "unsure "), missing: color(31, "missing") };

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { lang: { type: "string", short: "l" }, endpoint: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } },
  });
  const [command, first, line] = positionals;
  if (values.help || !command) return console.log(HELP);
  if (!values.lang) throw new Error("say which language it is, for example --lang kn-IN");

  if (command === "rivals" && first) {
    const all = await rivals(first, values.lang);
    if (values.json) return console.log(JSON.stringify(all, null, 2));
    for (const r of all) console.log(`${r.kind.padEnd(11)} ${r.text} (${await roman(r.text, values.lang)})`);
    return;
  }
  if (command !== "check" || !first || !line) throw new Error(`this command is not complete.\n\n${HELP}`);

  const endpoint = values.endpoint ?? process.env.EAR_ENDPOINT;
  const apiKey = process.env.SARVAM_API_KEY;
  if (!endpoint && !apiKey) throw new Error("no key. Get one at https://dashboard.sarvam.ai, then run: export SARVAM_API_KEY=your-key (or set EAR_ENDPOINT to the URL of an ear)");
  const ask = { meant: line, lang: values.lang, audio: await readFile(first).catch(() => { throw new Error(`there is no file at ${first}`); }) };
  const report = await check(endpoint ? { ...ask, endpoint } : { ...ask, apiKey }).catch((e) => {
    // The command to convert the clip, ready to paste.
    e.message = e.message.replace(/-i in\.\w+/, `-i ${JSON.stringify(first)}`);
    throw e;
  });
  if (values.json) return console.log(JSON.stringify(report, null, 2));

  for (const w of report.words) {
    const heard = w.verdict === "slip" || w.verdict === "unsure" ? `  heard ${w.heard} (${w.heardRoman})` : "";
    console.log(`${MARK[w.verdict]} ${w.meant} (${w.meantRoman})${heard}${w.slip ? `  ${w.slip.kind}. ${w.slip.tip}` : ""}`);
    if (w.proof === "alone") console.log("        only the word alone sounded like this. Say it once more, alone, to be sure.");
  }
  if (report.measured === false) console.log("\nnot measured: nobody has scored the ear on this language. Take each slip as a question, not as a verdict.");
  console.log(`\ntranscript of the whole line: ${report.heard}`);
  const { usage } = report;
  const cost = usage ? `, ${usage.calls} listens, about ${usage.rupees.toFixed(2)} rupees` : "";
  console.log(`score ${report.score} of 100   ${(report.ms / 1000).toFixed(1)} s${cost}`);
}

main().catch((e) => {
  console.error(`strict-ear: ${e instanceof EarError ? `${e.message} (${e.code})` : e.message}`);
  process.exitCode = 1;
});
