// node content/validate.mjs
// Checks the shape and the text of every content file. It needs no network. Run it before each commit.
// The engine has its own reader with its own rules: cargo run -q -p engine --example check-content
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { LANGS, difference, words } from "./tools/sounds.mjs";

const bad = [];
const need = (ok, where, what) => { if (!ok) bad.push(`${where}: ${what}`); };
const here = (p) => new URL(p, import.meta.url);
const files = (dir) => (existsSync(here(dir)) ? readdirSync(here(dir)).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), `${dir}${f}`]) : []);
const read = (path) => {
  const text = readFileSync(here(path), "utf8");
  need(text === text.normalize("NFC"), path, "text is not in NFC form");
  need(!/[\u2013\u2014\u00b7]/.test(text), path, "holds an em dash, an en dash or a middle dot");
  try { return JSON.parse(text); } catch (e) { need(false, path, e.message); return null; }
};

/** The kinds of slip are the ear's. Its table in crates/ear/README.md is the one list. */
const KINDS = [...readFileSync(here("../crates/ear/README.md"), "utf8").split("### The kinds of slip")[1].split("\n\n").find((p) => p.startsWith("|")).matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]).filter((k) => k !== "kind");
need(KINDS.length >= 9 && KINDS.includes("other"), "crates/ear/README.md", "the table of the kinds of slip is not there");
/** What the ear said about each slip of a scene. tools/ask-ear.mjs asks it. */
const EAR = JSON.parse(readFileSync(here("tools/ear.json"), "utf8"));
const ERRORS = ["busy", "budget", "audio", "input", "gone", "server"];
const PRICED = ["quote", "counter", "hold", "too_low", "call_back", "agree"];
/** A scene can do without these: the engine has another move for the same moment. */
const EXTRA = ["tease"];
const MOVES = ["greet", "ask_want", "wrong_want", ...PRICED, "unclear", "nudge", "npc_leaves", "bye"];
/** A digit in any script. */
const DIGIT = /\p{Nd}/u;
const UI = [...Object.keys(LANGS), "en-IN"];
/** The languages of the app: one file for each in web/src/i18n. A player can choose any of them, so the content needs all. */
const APP = readdirSync(here("../web/src/i18n/")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5) + "-IN");
need(APP.length > 1, "web/src/i18n", "holds no language files");

/** Letters and signs of the script of the language, spaces, simple marks, and the danda. Nothing else. */
function inScript(text, lang) {
  if (lang === "en-IN") return !/[\u0900-\u0dff]/.test(text);
  const { base } = LANGS[lang];
  return [...text].every((c) => { const p = c.codePointAt(0); return (p >= base && p < base + 0x80) || " .,!?'\u200c\u200d\u0964".includes(c); });
}
/** A meaning for the player. Names in Roman letters are fine in every language. */
const meaning = (m, where, uis = []) => {
  need(m && m["en-IN"]?.trim(), where, "the English meaning is missing");
  // A player who chose a language of the scene must never meet one line in English.
  for (const ui of uis) need(m?.[ui], where, `the meaning in ${ui} is missing`);
  for (const [ui, t] of Object.entries(m ?? {})) {
    need(UI.includes(ui), where, `unknown language ${ui}`);
    need(t.trim(), where, `the meaning in ${ui} is empty`);
    if (UI.includes(ui)) need(ui === "en-IN" ? inScript(t, ui) : inScript(t.replace(/\{\w+\}|[A-Za-z0-9"]/g, ""), ui), where, `the meaning in ${ui} is in the wrong script`);
  }
};

for (const [name, path] of files("pairs/")) {
  const d = read(path);
  if (!d) continue;
  need(d.lang === name && LANGS[name], path, "lang is not the name of the file");
  need(d.pairs.length >= 40, path, `${d.pairs.length} pairs, 40 are needed`);
  const seen = new Set();
  for (const p of d.pairs) {
    const at = `${path} ${p.a}/${p.b}`;
    for (const k of ["a", "b", "aMeaning", "bMeaning", "kind", "aCarrier", "bCarrier"]) need(typeof p[k] === "string" && p[k].trim(), at, `${k} is empty`);
    need(["model", "speaker"].includes(p.checked), at, "checked is model or speaker");
    need(KINDS.includes(p.kind), at, `unknown slip kind ${p.kind}`);
    need(difference(p.a, p.b, name), at, "the two words do not differ by one sound");
    need(typeof p.ear === "boolean", at, "ear is not true or false; run node content/tools/ask-ear.mjs");
    for (const s of ["a", "b"]) {
      need(inScript(p[s], name) && inScript(p[s + "Carrier"], name), at, "not in the script of the language");
      need(words(p[s + "Carrier"]).includes(p[s]), at, `the line does not hold ${p[s]}`);
    }
    const key = [p.a, p.b].sort().join();
    need(!seen.has(key), at, "is there twice");
    seen.add(key);
  }
}

const say = {}, english = {};
for (const [name, path] of files("numbers/")) {
  const d = read(path);
  if (!d) continue;
  say[name] = d.say;
  need(d.lang === name, path, "lang is not the name of the file");
  const all = Array.from({ length: 50 }, (_, i) => d.say[(i + 1) * 10]);
  need(all.every((w) => w && inScript(w, name)), path, "a multiple of 10 from 10 to 500 is missing or in the wrong script");
  need(new Set(all).size === 50, path, "two amounts share one word");
  english[name] = d.english;
  if (d.english) {
    const mixed = Array.from({ length: 50 }, (_, i) => d.english[(i + 1) * 10]);
    need(mixed.every((w) => w && inScript(w, name)), path, "english: a multiple of 10 from 10 to 500 is missing or in the wrong script");
    need(new Set(mixed).size === 50, path, "english: two amounts share one word");
  }
}

for (const ui of APP) need(existsSync(here(`tips/${ui}.json`)), `tips/${ui}.json`, `the app has ${ui}, and this file is missing`);
for (const [name, path] of files("tips/")) {
  const d = read(path);
  if (!d) continue;
  need(d.ui === name, path, "ui is not the name of the file");
  const text = (t, at) => { need(t?.trim(), at, "is empty"); if (t) need(inScript(name === "en-IN" ? t.replace(/[\u0900-\u0dff]/g, "") : t.replace(/\{word\}|[A-Za-z0-9":;()-]/g, "").replace(/[\u0900-\u0dff]/gu, (c) => (c.codePointAt(0) >= LANGS[name].base && c.codePointAt(0) < LANGS[name].base + 0x80 ? c : "")), name), at, "is in the wrong script"); };
  for (const k of KINDS) text(d.tips?.[k], `${path} tips.${k}`);
  for (const k of ERRORS) text(d.errors?.[k], `${path} errors.${k}`);
  for (const [lang, letters] of Object.entries(d.letters ?? {})) for (const [letter, t] of Object.entries(letters)) {
    need(LANGS[lang] && inScript(letter, lang), `${path} letters.${lang}`, `${letter} is not a letter of the language`);
    text(t, `${path} letters.${lang}.${letter}`);
  }
}

const days = read("days.json");
const replay = read("replay.json");
meaning(replay, "replay.json", APP);
for (const ui of APP) need(replay[ui]?.split("{words}").length === 2, ui, "missing word slot on replay");
for (const [name, path] of files("scenes/")) {
  const s = read(path);
  if (!s) continue;
  need(s.id === name && name.startsWith(s.city + "-"), path, "id is not the name of the file");
  need(say[s.lang], path, "there is no numbers file for the language");
  for (const [ui, t] of Object.entries(s.strings)) for (const k of ["title", "place", "goal"]) need(t[k]?.trim(), `${path} strings.${ui}`, `${k} is empty`);
  for (const ui of APP) need(s.strings[ui], path, `the app has ${ui}, and this scene has no strings for it`);
  // Every price that this scene can speak is a multiple of 10 up to the outsider price. The voice reads digits wrong, so
  // each one needs its words.
  for (let p = 10; p <= s.money?.outsider; p += 10) need(say[s.lang]?.[p]?.trim() && !DIGIT.test(say[s.lang][p]), path, `the price ${p} has no number words`);
  const uis = Object.keys(s.strings);
  const line = (l, slot, at) => {
    const plain = slot ? l.text.replace(slot, "") : l.text;
    need(!DIGIT.test(plain), at, "holds a digit; write numbers as words");
    need(!slot || l.text.includes(slot), at, `${slot} is missing`);
    need(inScript(plain, s.lang), at, "not in the script of the language, or a mark or a digit that is not allowed");
    need([...l.text].length <= 90, at, "longer than 90 characters");
    meaning(l.meaning, at, uis);
    for (const [ui, t] of Object.entries(l.meaning)) need(slot ? t.includes(slot) : !t.includes("{"), at, `the placeholder is wrong in ${ui}`);
  };
  for (const day of ["rain", "first", "cricket", "queue", "home"]) {
    const d = days[day], at = `days.json ${day} ${name}`;
    for (const field of ["opening", "hint"]) {
      line({ text: d?.[field]?.[s.lang] ?? "", meaning: d?.[field] ?? {} }, "", at);
    }
    const kinds = d?.trains?.[s.lang];
    need(kinds?.length && kinds.every((k) => KINDS.includes(k)), at, "missing or unknown training sounds");
    if (day === "home") need(d?.listen?.[s.lang]?.length >= 2, at, "missing home question or please");
    const audio = here(`../web/public/days/${name}/${day}.mp3`);
    need(existsSync(audio) && readFileSync(audio).length > 100, at, "missing spoken opening");
  }
  meaning(s.npc.role, `${path} role`, uis);
  meaning(s.want?.meaning, `${path} want`, uis);
  for (const h of s.hints) {
    line(h, h.says === "offer" ? "{offer}" : "", `${path} ${h.id}`);
    if (h.mixed) {
      line({ text: h.mixed, meaning: h.meaning }, "{offer}", `${path} ${h.id} mixed`);
      need(h.says === "offer" && h.level === 1, `${path} ${h.id} mixed`, "only for an offer of level 1: the later offers teach the number of the language");
      need(english[s.lang], `${path} ${h.id} mixed`, `numbers/${s.lang}.json has no english`);
    }
    for (const k of h.trains) need(KINDS.includes(k), `${path} ${h.id}`, `unknown slip kind ${k}`);
  }
  if (s.kind === "bargain") for (const stage of ["greet", "want", "bargain"]) for (const level of [1, 2, 3]) need(s.hints.some((h) => h.stage === stage && h.level === level), path, `no ${stage} hint of level ${level}`);
  for (const [move, list] of Object.entries(s.lines)) list.forEach((l, i) => line(l, [...PRICED, ...EXTRA].includes(move) ? "{price}" : "", `${path} ${move}[${i}]`));
  for (const move of Object.keys(s.lines)) need([...MOVES, ...EXTRA].includes(move), path, `${move} is no move`);
  if (s.kind === "bargain") for (const m of MOVES) need(s.lines[m]?.length >= 2, path, `${m} needs two lines`);
  for (const t of s.traps) {
    const at = `${path} trap ${t.meant}`;
    need(s.hints.some((h) => words(h.text).includes(t.meant)), at, "no hint line holds the meant word");
    need(!s.hints.some((h) => words(h.text).includes(t.heard)), at, "a hint line holds the heard word");
    need(inScript(t.heard, s.lang), at, "heard is in the wrong script");
    need(difference(t.meant, t.heard, s.lang), at, "the two words do not differ by one sound");
    need(/^[a-z_]+$/.test(t.prop), at, "prop is one lower case English word");
    meaning(t.meaning, at, uis);
    line(t.line, "", at);
  }
  // The street reacts only to a slip that the ear can catch. So the first slip must be one, and three in all.
  const heard = s.traps.map((t) => EAR[name]?.[`${t.meant}/${t.heard}`]);
  need(!heard.includes(undefined), path, "a slip has no answer from the ear; run node content/tools/ask-ear.mjs");
  need(heard[0]?.ear, path, `the ear can never catch the main slip ${s.traps[0]?.meant}/${s.traps[0]?.heard}`);
  const live = heard.filter((h) => h?.ear).length;
  need(live >= 3, path, `the ear can catch ${live} slips, 3 are needed`);
  const holding = s.hints.filter((h) => s.traps.some((t) => words(h.text).includes(t.meant))).length;
  need(holding * 2 >= s.hints.length, path, `only ${holding} of ${s.hints.length} hint lines hold a trap word`);
}

// The new sentence after a ride: the word that slipped, in a line that the player has not met. What a wrong file costs a
// player: a "new" sentence that is a line of the ride, one that holds the near word, or a meaning in English.
const RIDES = files("scenes/").map(([, path]) => JSON.parse(readFileSync(here(path), "utf8")));
const AGAIN = read("again/meanings.json")?.texts ?? {};
const threes = (line) => words(line).slice(2).map((_, i) => words(line).slice(i, i + 3).join(" "));
const used = new Set(), withLine = new Map();
for (const [name, path] of files("again/").filter(([name]) => name !== "meanings")) {
  const d = read(path);
  if (!d) continue;
  need(d.lang === name && LANGS[name], path, "lang is not the name of the file");
  need(/No native speaker has checked/.test(d.note ?? ""), path, "the note does not say that no native speaker has checked the file");
  const rides = RIDES.filter((s) => s.lang === name);
  const traps = rides.flatMap((s) => s.traps);
  const met = new Set(rides.flatMap((s) => [...s.hints, ...Object.values(s.lines).flat(), ...s.traps.map((t) => t.line)]).flatMap((l) => threes(l.text)));
  for (const l of d.lines) {
    const at = `${path} ${l.word}`;
    const said = words(l.text ?? "");
    need(traps.some((t) => t.meant === l.word), at, "is not a slip word of a scene in this language");
    const key = `${name} ${l.word}`;
    const lines = withLine.get(key) ?? new Set();
    need(!lines.has(said.join(" ")), at, "repeated sentence");
    lines.add(said.join(" "));
    withLine.set(key, lines);
    need(said.filter((w) => w === l.word).length === 1, at, "the sentence must hold the word one time");
    need(said.length >= 3 && said.length <= 5, at, `${said.length} words, 3 to 5 are needed`);
    need(inScript(l.text, name) && !DIGIT.test(l.text), at, "not in the script of the language, or with a digit");
    for (const t of traps) need(t.meant !== l.word || !said.includes(t.heard), at, `the sentence holds the near word ${t.heard}`);
    for (const three of threes(l.text)) need(!met.has(three), at, `"${three}" is in a line of the ride`);
    need(["model", "speaker"].includes(l.checked), at, "checked is model or speaker");
    meaning({ "en-IN": l.en, ...AGAIN[l.en] }, at, APP);
    used.add(l.en);
  }
}
for (const en of Object.keys(AGAIN)) need(used.has(en), `again/meanings.json ${en}`, "no sentence uses it");
const slipWords = new Set(RIDES.flatMap((s) => s.traps.map((t) => `${s.lang} ${t.meant}`)));

for (const word of slipWords) need(withLine.get(word)?.size === 3, word, "needs three different sentences");

// The words of respect. The engine checks the script, the empty lists and the hint lines (crates/engine/src/tone.rs). Here:
// what a wrong list costs a player. A slip of a scene must never read as an insult, and each word must name its sources.
for (const lang of Object.keys(LANGS)) need(existsSync(here(`tone/${lang}.json`)), `tone/${lang}.json`, "is missing");
/** The meanings of all tone files in the languages of the app. The key is the English text, so one changed letter there loses the line here. */
const MEANT = read("tone/meanings.json")?.texts ?? {};
const TONES = files("tone/").filter(([name]) => name !== "meanings");
for (const [en, all] of Object.entries(MEANT)) for (const ui of Object.keys(LANGS)) {
  const t = all[ui];
  need(t?.trim() && inScript(t, ui), `tone/meanings.json ${en}`, `${ui} is missing, empty or in the wrong script`);
}
for (const [name, path] of TONES) {
  const d = read(path);
  if (!d) continue;
  need(d.lang === name && LANGS[name], path, "lang is not the name of the file");
  const lists = { "you.polite": d.you?.polite, "you.rude": d.you?.rude, polite: d.polite, sorry: d.sorry, rude: d.rude, scold: d.scold ?? [] };
  const least = { "you.polite": 1, "you.rude": 1, polite: 5, sorry: 2, rude: 6, scold: 0 };
  const most = { polite: 8, sorry: 4, rude: 12, scold: 3 };
  need(/No native speaker has checked/.test(d.you?.note ?? ""), path, "the note does not say that no native speaker has checked the file");
  const names = new Set((d.sources ?? []).map((s) => s.match(/^(\w+) = .+/)?.[1]).filter(Boolean));
  const seen = new Set();
  for (const [list, all] of Object.entries(lists)) {
    if (!Array.isArray(all)) { need(false, path, `${list} is not a list`); continue; }
    const count = new Set(all.map((w) => w.en)).size;
    need(count >= least[list] && count <= (most[list] ?? 99), path, `${list} has ${count} meanings, ${least[list]} to ${most[list] ?? 99} are needed`);
    for (const w of all) {
      const at = `${path} ${list} ${w.native}`;
      const keys = list === "you.rude" || list === "rude" ? ["native", "roman", "en", "level"] : ["native", "roman", "en"];
      need(Object.keys(w).join() === keys.join(), at, `the fields are not ${keys.join(", ")}`);
      need(keys.slice(0, 3).every((k) => w[k]?.trim()), at, "a field is empty");
      need(inScript(w.native ?? "", name) && !/[.,!?\u0964]/.test(w.native), at, "not in the script of the language, or with a mark");
      need(MEANT[w.en], at, `tone/meanings.json has no "${w.en}"`);
      need(!seen.has(w.native), at, "is there twice");
      seen.add(w.native);
      if (keys[3]) need([1, 2].includes(w.level), at, "level is 1 or 2");
      if (list === "scold") continue;
      const from = (d.sources ?? []).find((s) => s.startsWith(`${w.native}: `) || s.startsWith(`${w.native} (`))?.split(": ").pop().split(", ") ?? [];
      need(new Set(from).size >= 2 && from.every((s) => names.has(s)), at, "does not name two sources of the list");
    }
  }
  const rude = [...(d.you?.rude ?? []), ...(d.rude ?? [])].map((w) => w.native);
  for (const [, scene] of files("scenes/")) {
    const s = JSON.parse(readFileSync(here(scene), "utf8"));
    if (s.lang !== name) continue;
    const lines = [...s.hints.map((h) => h.text), ...Object.values(s.lines).flat().map((l) => l.text), ...s.traps.flatMap((t) => [t.heard, t.line.text])];
    // A slip changes one word of a hint line. That line is what the ear writes, so it must not be rude too.
    for (const t of s.traps) for (const h of s.hints) if (words(h.text).includes(t.meant)) lines.push(words(h.text).map((w) => (w === t.meant ? t.heard : w)).join(" "));
    for (const r of rude) for (const l of lines) need(!` ${words(l).join(" ")} `.includes(` ${words(r).join(" ")} `), `${path} ${r}`, `is in a line of ${s.id}: ${l}`);
  }
}

// The 12 languages the ear only hears: Sarvam has no voice for them, so no scene and no tips.
// What a wrong file costs a player: a pair that the ear counts as one sound, a line that runs the wrong way, or a phrase
// nobody can trace. "same" lists the letters the ear holds as one sound (lab/bench/OTHER-LANGUAGES.md).
const DEVA = { block: /[\u0900-\u097f\u200c\u200d]/u, same: [] };
const SHORT = { block: DEVA.block, same: ["िी", "ुू", "इई", "उऊ"] };
const ARAB = { block: /[\u0600-\u06ff]/u, rtl: true, same: ["ثسص", "ذزضظ", "تط"] };
const GENTLE = {
  "as-IN": { block: /[\u0980-\u09ff\u200c\u200d]/u, same: ["চছ", "শষস", "তট", "থঠ", "দড", "ধঢ", "নণ", "িী", "ুূ"] },
  "ur-IN": ARAB, "ks-IN": ARAB, "ne-IN": SHORT, "kok-IN": SHORT, "mai-IN": SHORT, "sd-IN": DEVA, "sa-IN": DEVA, "brx-IN": DEVA, "doi-IN": DEVA,
  "sat-IN": { block: /[\u1c50-\u1c7f]/u, same: [] }, "mni-IN": { block: /[\uabc0-\uabff\uaae0-\uaaff]/u, same: [] },
};
const PHRASES = ["how_much", "too_much", "stop_here", "where_is", "thanks", "sorry", "not_want", "water", "help", "not_understand"];
for (const lang of Object.keys(GENTLE)) need(existsSync(here(`gentle/${lang}.json`)), `gentle/${lang}.json`, "is missing");
for (const [name, path] of files("gentle/")) {
  const d = read(path), g = GENTLE[name];
  if (!d) continue;
  if (!g) { need(false, path, "is not one of the 12 languages"); continue; }
  need(d.lang === name, path, "lang is not the name of the file");
  need(d.earOnly === true && d.gentle === true, path, "earOnly and gentle must both be true: there is no voice, and a miss is told softly");
  need(d.direction === (g.rtl ? "rtl" : "ltr"), path, `direction is not ${g.rtl ? "rtl" : "ltr"}`);
  for (const k of ["name", "script", "font"]) need(d[k]?.trim(), path, `${k} is empty`);
  const native = (t) => [...(t ?? "")].every((c) => g.block.test(c) || " .,!?'\u0964".includes(c)) && !DIGIT.test(t ?? "");
  const traced = (list, at) => need(list?.length && list.every((s) => d.sources?.[s.split("#")[0]]?.url && d.sources[s.split("#")[0]].licence), at, "a source is missing, or has no address or no licence");
  const oneSound = (t) => [...t].map((c) => g.same.find((set) => set.includes(c))?.[0] ?? c).join("");
  need(d.pairs?.length >= 8 && d.pairs.length <= 12, path, `${d.pairs?.length} pairs, 8 to 12 are needed`);
  const seen = new Set();
  for (const p of d.pairs ?? []) {
    const at = `${path} ${p.a}/${p.b}`;
    for (const k of ["a", "b", "aMeaning", "bMeaning", "aCarrier", "bCarrier"]) need(p[k]?.trim(), at, `${k} is empty`);
    need(KINDS.includes(p.kind), at, `unknown slip kind ${p.kind}`);
    need(["model", "speaker"].includes(p.checked), at, "checked is model or speaker");
    need(oneSound(p.a) !== oneSound(p.b), at, "the ear holds the two words as one");
    for (const s of ["a", "b"]) {
      need(native(p[s]) && native(p[s + "Carrier"]), at, "not in the script that Saaras writes, or with a digit");
      need(p[s + "Carrier"].split(/[ .,!?\u0964]+/).includes(p[s]), at, `the line does not hold ${p[s]}`);
    }
    traced(p.sources, at);
    const key = [p.a, p.b].sort().join();
    need(!seen.has(key), at, "is there twice");
    seen.add(key);
  }
  need(d.phrases?.map((p) => p.id).join() === PHRASES.join(), path, `the phrases are not ${PHRASES.join(", ")}`);
  for (const p of d.phrases ?? []) {
    const at = `${path} ${p.id}`;
    need(p.text?.trim() && p.meaning?.trim(), at, "the text or the meaning is empty");
    need(native(p.text), at, "not in the script that Saaras writes, or with a digit");
    need(/^[a-z][a-z ,.!?]*$/.test(p.roman ?? ""), at, "roman is missing, or has more than small letters a to z and , . ! ?");
    need(p.roman?.trim().split(/\s+/).length === p.text?.trim().split(/\s+/).length, at, "roman and text do not have the same number of words");
    need(["found", "respelled", "built"].includes(p.line), at, "line is found, respelled or built");
    need(["model", "speaker"].includes(p.checked), at, "checked is model or speaker");
    traced(p.sources, at);
  }
}

for (const b of bad) console.log("BAD  " + b);
console.log(bad.length ? `${bad.length} problems.` : `All content files are good: ${files("scenes/").length} scenes, ${files("pairs/").length} pair files, ${files("numbers/").length} number files, ${files("tips/").length} tip files, ${TONES.length} tone files, three sentences for ${withLine.size} of ${slipWords.size} slip words.`);
process.exit(bad.length ? 1 : 0);
