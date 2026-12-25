// node content/tools/check-pairs.mjs kn-IN
// Reads a draft, checks every word by independent means, and writes content/pairs/<lang>.json with the pairs that pass.
// content/README.md says what each check is.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LANGS, difference, words } from "./sounds.mjs";
import { askEach, spend, translateAll } from "./sarvam.mjs";

const lang = process.argv[2];
const dry = process.argv.includes("--dry");
const name = LANGS[lang].name;
const here = (p) => new URL(p, import.meta.url);
const before = spend();

const rows = readFileSync(here(`draft/${lang}.txt`), "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#"));
const pairs = [];
const seen = new Set();
for (const row of rows) {
  const [a, b, aAll, bAll, aCarrier, bCarrier] = row.split("|").map((s) => s.trim().normalize("NFC"));
  const [aMeaning, bMeaning] = [aAll, bAll].map((m) => m?.split("~")[0].trim());
  const [aExtra, bExtra] = [aAll, bAll].map((m) => m?.split("~")[1]?.trim().split(/ +/) ?? []);
  const kind = bCarrier ? difference(a, b, lang) : null;
  const wrong = !bCarrier ? "a field is missing"
    : !kind ? "not one difference in sound"
    : !words(aCarrier).includes(a) ? "line a does not hold the word"
    : !words(bCarrier).includes(b) ? "line b does not hold the word"
    : words(aCarrier).length < 2 || words(bCarrier).length < 2 ? "a line must hold more than the word"
    : seen.has([a, b].sort().join()) ? "written twice" : null;
  if (wrong) { console.log(`draft  ${a} / ${b}: ${wrong}`); continue; }
  seen.add([a, b].sort().join());
  pairs.push({ a, b, aMeaning, bMeaning, kind, aCarrier, bCarrier, aExtra, bExtra });
}
const tally = {};
for (const p of pairs) tally[p.kind] = (tally[p.kind] ?? 0) + 1;
console.log(`${lang}: ${pairs.length} of ${rows.length} rows are well formed`, tally);
if (dry) process.exit(0);

const items = new Map();
for (const p of pairs) for (const s of ["a", "b"]) items.set(p[s] + "|" + p[s + "Carrier"], { word: p[s], meaning: p[s + "Meaning"], extra: p[s + "Extra"], line: p[s + "Carrier"] });
const list = [...items.values()];

// Check 1, translation: the word alone, the line alone, and our English meaning back into the language.
const spread = (xs) => [...new Set(xs)].sort((x, y) => hash(x) - hash(y));
const first = (it) => it.meaning.split(",")[0];
const [alone, lines, back] = await Promise.all([
  translateAll(spread(list.map((it) => it.word)), lang, "en-IN"),
  translateAll(spread(list.map((it) => it.line)), lang, "en-IN"),
  translateAll(spread(list.map(first)), "en-IN", lang),
]);
for (const it of list) Object.assign(it, { alone: alone.get(it.word), lineEn: lines.get(it.line), back: back.get(first(it)) });

// Check 2, a blind dictionary question. The model does not see our meaning. The list is shuffled, so near words are apart.
function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) % 1000003; return h; }
const dictionary = await askEach(
  `dictionary ${lang}`,
  `You are a careful ${name} dictionary editor. For each word, judge the exact spelling given. Many words have a near twin with another spelling: never swap in the twin. If the exact spelling is not a real ${name} word, say so. Answer with JSON only.`,
  spread(list.map((it) => it.word)), 6, (w) => w,
  (part) => `Words:\n${part.map((w, i) => `${i + 1}. ${w}`).join("\n")}\n\nAnswer with a JSON array, one object per word in the same order: {"word": the word, "real": true or false, "meanings": [up to 6 short English meanings, every common sense, most common first], "common": 1 to 5 (5 = every child knows it, 1 = rare or only in old books), "swear": true only when the word itself is a swear word}`,
);

// Check 3, plain code compares our meaning with the English that came back. No model decides.
// "elder brother" looks for "brother". Extra words after "~" in the draft also count: "meal ~food lunch".
function looksFor(meaning, extra) {
  const heads = meaning.split(",").map((m) => m.replace(/\(.*?\)/g, "").split(/ (?:of|to|for|on|in|with|that|at|from) /)[0].trim().split(" ").at(-1));
  return [...new Set([...heads, ...extra])].filter(Boolean).map((w) => w.toLowerCase());
}
const stem = (w) => (w.length > 4 ? w.replace(/(?:ies|es|s|e|y)$/, "") : w);
const shows = (text, looks) => looks.some((w) => new RegExp(`(^|[^a-z])${stem(w)}${w.length < 4 ? "(?![a-z])" : ""}`).test((text ?? "").toLowerCase()));

for (const it of list) {
  const d = dictionary.get(it.word);
  const looks = looksFor(it.meaning, it.extra);
  it.votes = { dictionary: shows((d?.meanings ?? []).join("; "), looks), alone: shows(it.alone, looks), sentence: shows(it.lineEn, looks), back: it.back === it.word };
  it.fails = [
    !d ? "no dictionary answer" : !d.real ? "dictionary: not a word" : d.common < 2 ? "rare" : d.swear ? "swear word" : null,
    d && !it.votes.dictionary ? "the dictionary gives another meaning" : null,
    !it.votes.alone && !it.votes.sentence && !it.votes.back ? "no translation shows the meaning" : null,
  ].filter(Boolean);
}

const kept = [];
let out = 0;
const audit = [];
for (const p of pairs) {
  const a = items.get(p.a + "|" + p.aCarrier);
  const b = items.get(p.b + "|" + p.bCarrier);
  const ok = !a.fails.length && !b.fails.length;
  if (ok) kept.push({ a: p.a, b: p.b, aMeaning: p.aMeaning, bMeaning: p.bMeaning, kind: p.kind, aCarrier: p.aCarrier, bCarrier: p.bCarrier, checked: "model" });
  else out++;
  audit.push(`\n${ok ? "keep" : "DROP"} ${p.a} / ${p.b} (${p.kind})`);
  for (const it of [a, b]) audit.push(`   ${it.fails.length ? "x" : " "} ${it.word} = ${it.meaning} | alone: ${it.alone} | back: ${it.back} | dict: ${(dictionary.get(it.word)?.meanings ?? []).join("; ")} (${dictionary.get(it.word)?.common}) | ${it.line} => ${it.lineEn} ${it.fails.length ? "| FAIL " + it.fails.join(", ") : ""}`);
}
mkdirSync(here("../pairs/"), { recursive: true });
writeFileSync(here(`../cache/audit-${lang}.txt`), audit.join("\n"));
writeFileSync(here(`../pairs/${lang}.json`), `{\n  "lang": "${lang}",\n  "pairs": [\n${kept.map((k) => "    " + JSON.stringify(k)).join(",\n")}\n  ]\n}\n`);
console.log(`${lang}: kept ${kept.length}, dropped ${out}. Spent ${(spend() - before).toFixed(2)} rupees now, ${spend().toFixed(2)} in all.`);
