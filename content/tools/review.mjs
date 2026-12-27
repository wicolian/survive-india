// node content/tools/review.mjs
// Writes content/review/<lang>.md: one page for a native speaker, the 31 lines that a player meets most.
// A sheet that somebody has filled in is never written again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LANGS } from "./sounds.mjs";

const here = (p) => new URL("../" + p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(here(p), "utf8"));
const SCENE = { "kn-IN": "bengaluru-auto", "hi-IN": "delhi-auto", "ta-IN": "chennai-auto", "te-IN": "hyderabad-auto", "ml-IN": "kochi-auto", "mr-IN": "mumbai-auto", "bn-IN": "kolkata-taxi", "gu-IN": "ahmedabad-auto", "pa-IN": "amritsar-auto", "od-IN": "bhubaneswar-auto" };
const en = read("tips/en-IN.json");
mkdirSync(here("review/"), { recursive: true });

for (const [lang, id] of Object.entries(SCENE)) {
  const s = read(`scenes/${id}.json`), tips = read(`tips/${lang}.json`), { say, english } = read(`numbers/${lang}.json`);
  const { outsider, fair, floor } = s.money, rows = [];
  let n = 0;
  const fill = (text, value) => text.replace(/\{(price|offer)\}/, value);
  const part = (title, list) => {
    rows.push("", `**${title}**`, "", "| | Line | It must mean | ok / fix |", "|---|---|---|---|");
    for (const [text, meaning, price, words = say] of list) rows.push(`| ${++n} | ${fill(text, words[price])} | ${fill(meaning, price)} | |`);
  };
  const hint = (h) => { const x = s.hints.find((l) => l.id === h); return [x.mixed ?? x.text, x.meaning["en-IN"], floor, x.mixed ? english : say]; };
  const line = (move, price) => [s.lines[move][0].text, s.lines[move][0].meaning["en-IN"], price];
  part("You say this to the driver", ["greet-1", "want-1", "offer-1", "leave-1"].map(hint));
  part("The driver says this", [line("greet"), line("quote", outsider), line("counter", fair + 20), line("too_low", outsider), line("agree", fair)]);
  part("The driver hears a wrong word, and plays along", s.traps.map((t) => [t.line.text, `${t.line.meaning["en-IN"]} (You meant ${t.meant}, the driver heard ${t.heard})`]));
  part("Help on the screen", [["tips", "length"], ["tips", "retroflex"], ["tips", "double"], ["errors", "audio"]].map(([a, k]) => [tips[a][k], en[a][k]]));
  if (n !== 20) throw new Error(`${lang} has ${n} lines, not 20`);
  const days = Object.values(read("days.json"));
  rows.push("", "No native speaker has checked the next eleven lines. Sarvam Prism compared the meanings.");
  for (const [field, title] of [["opening", "Another day on the street"], ["hint", "Your reply"]]) {
    part(title, days.map((d) => [d[field][lang], d[field]["en-IN"]]));
  }
  const replay = read("replay.json");
  part("A word from the last ride", [[replay[lang], replay["en-IN"]]]);
  const path = here(`review/${lang}.md`);
  if (existsSync(path) && /^\| \d+ \|.*\| +[^|\s][^|]*\|$/m.test(readFileSync(path, "utf8"))) { console.log(`${lang}: somebody has filled in this sheet, so it stays.`); continue; }
  writeFileSync(path, `# ${LANGS[lang].name}: ${n} lines

Hi! Survive India is a small game: you talk to people on the street in their language. A computer wrote these lines. You know better.

Read each line aloud. Would a friendly person in ${s.city[0].toUpperCase() + s.city.slice(1)} say it like this?

- Yes: write **ok**.
- No: write how **you** would say it.

In a hurry? Send only the numbers that sound wrong. Thank you!
${rows.join("\n")}
`);
}
console.log("Wrote the sheets in content/review.");
