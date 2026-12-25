// node content/tools/translate-ui.mjs [--back] hi-IN [...more]
// Puts the English meanings of all scenes into another player language with sarvam-105b, and writes the missing ones to
// tools/draft/ui/<ui>.json (a text that is there stays, so a correction by hand is safe). A line that a scene already says
// in the player's language needs no translation. With --back it asks sarvam-105b, in a new question without our English,
// what each text means, and writes both side by side to cache/ui-<ui>.txt for a reader.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { LANGS } from "./sounds.mjs";
import { askEach, spend } from "./sarvam.mjs";

const here = (p) => new URL(p, import.meta.url);
/** Words that the model gets wrong without help: names of places, "brother", "lizard". */
const GLOSSARY = JSON.parse(readFileSync(here("draft/glossary.json"), "utf8"));
const texts = new Map(), own = {};
const add = (m, what) => { const en = typeof m === "string" ? m : m?.["en-IN"]; if (en && !texts.has(en)) texts.set(en, { en, what }); };
for (const f of readdirSync(here("../scenes/"))) {
  const s = JSON.parse(readFileSync(here("../scenes/" + f), "utf8"));
  const { title, place, goal } = s.strings["en-IN"];
  add(title, "title of a game scene"); add(place, "place where the scene starts"); add(goal, "goal of the player");
  add(s.npc.role, "job of a person"); add(s.want.meaning, "name of a place or thing");
  s.hints.forEach((h) => add(h.meaning, "a passenger or customer says"));
  Object.values(s.lines).flat().forEach((l) => add(l.meaning, "the driver or seller says"));
  for (const l of [...s.hints, ...Object.values(s.lines).flat(), ...s.traps.map((t) => t.line)]) (own[s.lang] ??= {})[l.meaning["en-IN"]] ??= l.text;
  s.traps.forEach((t) => { own[s.lang][t.meaning["en-IN"]] ??= t.heard; add(t.meaning, "one word"); add(t.line.meaning, "the driver or seller says, surprised by a wrong word"); });
}

mkdirSync(here("draft/ui/"), { recursive: true });
const withBack = process.argv.includes("--back");
await Promise.all(process.argv.slice(2).filter((a) => a !== "--back").map(async (ui) => {
  const before = spend();
  const path = here(`draft/ui/${ui}.json`), name = LANGS[ui].name;
  const map = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  for (const en of texts.keys()) if (!map[en] && own[ui]?.[en]) map[en] = own[ui][en];
  const slots = (t) => (t.match(/\{\w+\}/g) ?? []).join();
  const terms = (part) => {
    const hit = Object.entries(GLOSSARY[ui] ?? {}).filter(([en]) => part.some((t) => new RegExp(`\\b${en}\\b`, "i").test(t.en)));
    return hit.length ? ` Use these words: ${hit.map(([en, w]) => `${en} = ${w}`).join(", ")}.` : "";
  };
  const system = `You translate a funny street game from English to ${name}. Answer with JSON only.`;
  const got = await askEach(`ui ${ui}`, system, [...texts.values()].filter((t) => !map[t.en]), 10, (t) => t.what + "|" + t.en,
    (part) => `Translate each text to simple spoken ${name}, the way a warm person talks on the street, short and polite. Say what the text means, not word for word. Where the passenger speaks, use words that fit a woman and a man. Write everything in the ${name} script, names of places too. Keep {offer} and {price} exactly as they are. Use no dash and no digit.${terms(part)}\n${part.map((t, i) => `${i + 1}. (${t.what}) ${t.en}`).join("\n")}\n\nAnswer with a JSON array in the same order: {"n": number, "text": the ${name} text}`);
  let bad = 0;
  for (const [t, a] of got) {
    // The model likes to repeat our note in brackets, and to change one placeholder for the other.
    let text = a?.text?.normalize("NFC").replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/^\([^)]*\)\s*|\s*\([^)]*\)$/g, "").trim();
    if (text && !t.en.endsWith(".")) text = text.replace(/[.\u0964]+$/, "");
    if (text && slots(text).split(",").length === 1 && slots(t.en)) text = text.replace(/\{\w+\}/, () => slots(t.en));
    if (text && slots(text) === slots(t.en)) map[t.en] = text; else { bad++; console.log(ui, "no good answer:", t.en, "=>", text); }
  }
  writeFileSync(path, JSON.stringify(Object.fromEntries([...texts.keys()].filter((en) => map[en]).map((en) => [en, map[en]])), null, 1) + "\n");
  const list = [...texts.values()].filter((t) => map[t.en]).map((t) => ({ ...t, text: map[t.en] }));
  const back = !withBack ? new Map() : await askEach(`ui back ${ui}`, `You are a native ${name} speaker and a translator. Answer with JSON only.`, list, 10, (t) => t.text,
    (part) => `Lines from a street game in ${name}:\n${part.map((t, i) => `${i + 1}. ${t.text}`).join("\n")}\n\nAnswer with a JSON array in the same order: {"n": number, "english": a close English translation}`);
  if (withBack) writeFileSync(here(`../cache/ui-${ui}.txt`), list.map((t) => `${t.en}\n   ${t.text}\n   = ${back.get(t)?.english}`).join("\n") + "\n");
  console.log(`${ui}: ${list.length} of ${texts.size} texts, ${bad} without a good answer. Spent ${(spend() - before).toFixed(2)} rupees since the start, all languages.`);
}));
