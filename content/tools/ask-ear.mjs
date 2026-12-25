// node content/tools/ask-ear.mjs [--check]
// Asks the ear which near words it can call a slip, and writes the answer into the content. No network.
// First: cargo build --release -p strict-ear --examples. Another place for the program: EAR_BIN=...
//
// One question: a speaker meant word a and really said word b, in this line. Every close listen writes b. The whole-line
// listen is the kind one: it writes what the speaker meant. Does the ear say "slip"? This is the best case for the ear, so
// "no" here means that a player can never be told "you said b". It does not measure how often speech-to-text hears it.
// The answers go to "ear" in pairs/*.json (both ways round must be a slip) and to tools/ear.json for the slips of the scenes.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { words } from "./sounds.mjs";

const here = (p) => new URL("../" + p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(here(p), "utf8"));
const list = (dir) => readdirSync(here(dir)).filter((f) => f.endsWith(".json")).sort();

const pipe = spawn(process.env.EAR_BIN ?? new URL("../../target-ear/release/examples/ear_jsonl", import.meta.url).pathname, { stdio: ["pipe", "pipe", "inherit"] });
const waiting = [];
createInterface({ input: pipe.stdout }).on("line", (l) => waiting.shift()(JSON.parse(l)));
pipe.on("error", (e) => { console.log(`The ear did not start: ${e.message}`); process.exit(1); });
const ask = (req) => new Promise((yes, no) => { waiting.push((v) => (v?.error ? no(new Error(v.error)) : yes(v))); pipe.stdin.write(JSON.stringify(req) + "\n"); });

/** The ear's verdict on the word `meant` of the line when the speaker says `said` in its place. */
async function verdict(line, meant, said, lang) {
  const plan = await ask({ op: "plan", meant: line, lang });
  const right = plan.words.map((w) => w.meant), at = right.findIndex((w) => words(w).includes(meant));
  if (at < 0) throw new Error(`${meant} is not a word of the plan of: ${line}`);
  const spoken = right.map((w, i) => (i === at ? said : w));
  const heard = [];
  for (let round = 0; round < 5; round++) {
    const probes = await ask({ op: "next", plan, heard });
    if (!probes.length) break;
    for (const p of probes) {
      // Each word takes one second of the clip, so the span of a probe says which words it holds.
      const all = p.span === null;
      const cut = all ? right : spoken.filter((_, i) => Math.min(p.span[1], i + 0.8) - Math.max(p.span[0], i + 0.2) > 0.3);
      heard.push({ id: p.id, text: cut.join(" "), words: all ? right.map((text, i) => ({ text, start: i + 0.2, end: i + 0.8 })) : [] });
    }
  }
  const { words: out } = await ask({ op: "report", plan, heard });
  const w = out[at];
  return w.verdict === "slip" ? w.slip.kind : null;
}

// node content/tools/ask-ear.mjs --try < file: rows "language|line|meant|said", to test a new slip before you write it.
if (process.argv.includes("--try")) {
  for (const row of readFileSync(0, "utf8").split("\n").filter(Boolean)) { const [lang, line, a, b] = row.split("|"); console.log(a, b, (await verdict(line, a, b, lang)) ?? "NO"); }
  process.exit(0);
}
const check = process.argv.includes("--check");
let changed = 0;
const save = (path, before, after) => { if (before === after) return; changed++; if (!check) writeFileSync(here(path), after); console.log(`${check ? "is old" : "written"}: ${path}`); };

for (const f of list("pairs/")) {
  const d = read("pairs/" + f), no = [], kinds = [];
  for (const p of d.pairs) {
    const [x, y] = [await verdict(p.aCarrier, p.a, p.b, d.lang), await verdict(p.bCarrier, p.b, p.a, d.lang)];
    p.ear = Boolean(x && y);
    if (!p.ear) no.push(`${p.a}/${p.b} ${p.kind}${x ? " (one way)" : y ? " (other way)" : ""}`);
    if (p.ear && x !== p.kind) { kinds.push(`${p.a}/${p.b} was ${p.kind}, now ${x}`); p.kind = x; }
  }
  const text = readFileSync(here("pairs/" + f), "utf8");
  save("pairs/" + f, text, `{\n  "lang": ${JSON.stringify(d.lang)},\n  "pairs": [\n${d.pairs.map((p) => "    " + JSON.stringify(p)).join(",\n")}\n  ]\n}\n`);
  console.log(`${d.lang}: ${d.pairs.length - no.length} of ${d.pairs.length} the ear can catch.${no.length ? " Not: " + no.join(", ") : ""}${kinds.length ? " Kinds: " + kinds.join(", ") : ""}`);
}
const scenes = {};
for (const f of list("scenes/")) {
  const s = read("scenes/" + f), mine = (scenes[s.id] = {});
  for (const t of s.traps) {
    const got = [];
    for (const h of s.hints.filter((h) => words(h.text).includes(t.meant))) got.push(await verdict(h.text.replace("{offer}", read(`numbers/${s.lang}.json`).say[100]), t.meant, t.heard, s.lang));
    const kind = got.find(Boolean) ?? null;
    mine[`${t.meant}/${t.heard}`] = { ear: kind !== null, kind, lines: got.length, caught: got.filter(Boolean).length };
  }
  console.log(`${s.id}: ${Object.entries(mine).map(([k, v]) => `${k} ${v.kind ?? "NO"} ${v.caught}/${v.lines}`).join(", ")}`);
}
const path = "tools/ear.json";
let old = ""; try { old = readFileSync(here(path), "utf8"); } catch {}
save(path, old, JSON.stringify(scenes, null, 1) + "\n");
pipe.stdin.end();
if (check && changed) { console.log("Run node content/tools/ask-ear.mjs again."); process.exitCode = 1; }
