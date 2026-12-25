// node check.mjs clip.wav "the line" kn-IN
import { readFile } from "node:fs/promises";
import { check } from "strict-ear";

const [file, meant, lang] = process.argv.slice(2);
const report = await check({ meant, lang, audio: await readFile(file), apiKey: process.env.SARVAM_API_KEY });

console.log("speech-to-text wrote:", report.heard);
for (const word of report.words) {
  if (word.verdict === "slip") console.log(`${word.meant} was said as ${word.heard}. ${word.slip.tip}`);
}
console.log("score:", report.score);
