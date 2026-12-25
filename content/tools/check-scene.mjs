// node content/tools/check-scene.mjs bengaluru-auto
// Asks sarvam-105b to translate each spoken line without our meaning, and prints both next to each other for a reader.
// Trap words also go to Sarvam Translate. It changes no file.
import { readFileSync } from "node:fs";
import { LANGS } from "./sounds.mjs";
import { askEach, spend, translateAll } from "./sarvam.mjs";

const before = spend();
for (const id of process.argv.slice(2)) {
  const s = JSON.parse(readFileSync(new URL(`../scenes/${id}.json`, import.meta.url), "utf8"));
  const name = LANGS[s.lang].name;
  const lines = [
    ...s.hints.map((h) => [h.id, h]), ...Object.entries(s.lines).flatMap(([m, l]) => l.map((x) => [m, x])), ...s.traps.map((t) => ["trap " + t.prop, t.line]),
  ].map(([at, l]) => ({ at, text: l.text.replace(/\{(price|offer)\}/, JSON.parse(readFileSync(new URL(`../numbers/${s.lang}.json`, import.meta.url), "utf8")).say[s.money.fair]), ours: l.meaning["en-IN"] }));
  const answers = await askEach(`line ${s.lang}`, `You are a native ${name} speaker from ${s.city} and a translator. Answer with JSON only.`, lines, 6, (l) => l.text,
    (part) => `These are lines that people say on the street in ${s.city}, in spoken ${name}.\n${part.map((l, i) => `${i + 1}. ${l.text}`).join("\n")}\n\nAnswer with a JSON array in the same order: {"n": number, "english": a close English translation, "mistake": a spelling or grammar mistake in the line, or "" when it is good spoken ${name}}`);
  const heard = await translateAll(s.traps.map((t) => t.heard), s.lang, "en-IN");
  console.log(`\n== ${id}`);
  for (const l of lines) { const a = answers.get(l); console.log(`${l.at.padEnd(10)} ${l.text} => ${a?.english} [${l.ours}]${a?.mistake ? "  !! " + a.mistake.slice(0, 120) : ""}`); }
  for (const t of s.traps) console.log(`trap ${t.meant} > ${t.heard} (${t.meaning["en-IN"]}): ${heard.get(t.heard)}`);
}
console.log(`Spent ${(spend() - before).toFixed(2)} rupees.`);
