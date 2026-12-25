// node content/tools/check-ui.mjs [ui...]
// A second look at texts that Claude wrote by hand and no other model has seen: tips, error texts, the seven rewritten slip
// lines, the meanings of the two market scenes, the new slips, and the lines corrected by hand (second-look.json). sarvam-105b is
// asked to find faults, not to praise. It changes no file.
// Real old mistakes are mixed in, so that we know how many faults it misses. Results: cache/faults-<ui>.txt, for a reader.
import { readFileSync, writeFileSync } from "node:fs";
import { LANGS } from "./sounds.mjs";
import { askEach, spend } from "./sarvam.mjs";

const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const { faults, lines, byHand, newSlips } = read("tools/draft/second-look.json");
const before = spend();
const en = read("tips/en-IN.json");
const market = ["bengaluru-fruit", "bengaluru-flowers"].map((id) => read(`scenes/${id}.json`));
const uis = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(LANGS);

await Promise.all(uis.map(async (ui) => {
  const list = [], add = (want, text, what) => { if (text && !list.some((l) => l.text === text && l.want === want)) list.push({ want, text, what }); };
  const tips = read(`tips/${ui}.json`);
  for (const part of ["tips", "errors"]) for (const [k, t] of Object.entries(tips[part])) add(en[part][k], t, part === "tips" ? "advice on how to say a sound" : "message in the app");
  for (const id of ["bhubaneswar-auto", "hyderabad-auto", "chennai-auto", "kochi-auto", "mumbai-auto", "amritsar-auto"]) {
    const s = read(`scenes/${id}.json`);
    for (const { line } of s.traps) if (lines.includes(line.meaning["en-IN"])) { add(line.meaning["en-IN"], line.meaning[ui], "a driver jokes"); if (s.lang === ui) add(line.meaning["en-IN"], line.text, "a driver jokes"); }
  }
  for (const s of market) {
    const m = (x, what) => add(x["en-IN"], x[ui], what);
    for (const k of ["title", "place", "goal"]) add(s.strings["en-IN"][k], s.strings[ui]?.[k], "text in the app");
    m(s.npc.role, "a job"); m(s.want.meaning, "a thing");
    s.hints.forEach((h) => m(h.meaning, "a customer says")); Object.values(s.lines).flat().forEach((l) => m(l.meaning, "a seller says"));
    s.traps.forEach((t) => { m(t.meaning, "a word"); m(t.line.meaning, "a seller jokes"); });
  }
  const map = read(`tools/draft/ui/${ui}.json`);
  for (const want of [...newSlips, ...(byHand[ui] ?? [])]) add(want, map[want], "a line in the game");
  const planted = Object.entries(faults[ui] ?? {}).map(([want, text]) => ({ want, text, what: "a text in the app", planted: true }));
  planted.forEach((p, i) => list.splice(Math.floor(((i + 1) * list.length) / (planted.length + 1)), 0, p));
  const got = await askEach(`fault ${ui}`, `You are a strict proofreader and a native ${LANGS[ui].name} speaker. You are paid for each real fault that you find. Answer with JSON only.`, list, 8, (l) => l.want + "|" + l.text,
    (part) => `Some of these ${LANGS[ui].name} texts have a fault: a word with another meaning, a word that does not exist, a spelling or grammar mistake, a rude form, or a meaning that is not the wanted one. Simple spoken style is right, and so are free translations with the same sense.\n${part.map((l, i) => `${i + 1}. (${l.what}) wanted: ${l.want}\n   text: ${l.text}`).join("\n")}\n\nAnswer with a JSON array in the same order: {"n": number, "fault": the fault in a few English words, or "" when there is none, "better": the corrected text, or ""}`);
  const said = list.map((l) => ({ ...l, ...got.get(l) })), hit = said.filter((l) => l.fault);
  writeFileSync(new URL(`../cache/faults-${ui}.txt`, import.meta.url), hit.map((l) => `${l.planted ? "[old mistake] " : ""}${l.want}\n   ${l.text}\n   ! ${l.fault}\n   > ${l.better}`).join("\n") + "\n");
  console.log(`${ui}: ${list.length - planted.length} texts, ${hit.filter((l) => !l.planted).length} with a claimed fault. Old mistakes found: ${hit.filter((l) => l.planted).length} of ${planted.length}. No answer: ${said.filter((l) => l.fault === undefined).length}.`);
}));
console.log(`Spent ${(spend() - before).toFixed(2)} rupees.`);
