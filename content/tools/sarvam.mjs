// The Sarvam calls that check the content. Every answer is kept in content/cache (not in git), so a second run is free.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CACHE = new URL("../cache/", import.meta.url);
const LEDGER = new URL("ledger.tsv", CACHE);
const CAP = Number(process.env.SARVAM_CAP ?? 200);
mkdirSync(CACHE, { recursive: true });

let spent = existsSync(LEDGER)
  ? readFileSync(LEDGER, "utf8").trim().split("\n").filter(Boolean).reduce((sum, row) => sum + Number(row.split("\t")[2]), 0)
  : 0;
export const spend = () => spent;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const next = {};
async function turn(path, gap) {
  const at = Math.max(Date.now(), next[path] ?? 0);
  next[path] = at + gap;
  await pause(at - Date.now());
}

async function call(path, body, gap, price) {
  const key = createHash("sha256").update(path + JSON.stringify(body)).digest("hex").slice(0, 32);
  const file = new URL(key + ".json", CACHE);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  if (!process.env.SARVAM_API_KEY) throw new Error("Set SARVAM_API_KEY.");
  for (let attempt = 0; ; attempt++) {
    if (spent >= CAP) throw new Error(`Stopped at the cap of ${CAP} rupees.`);
    await turn(path, gap);
    let res;
    try {
      res = await fetch("https://api.sarvam.ai" + path, {
        method: "POST",
        headers: { "api-subscription-key": process.env.SARVAM_API_KEY, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      if (attempt >= 4) throw e;
      await pause(2000 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const data = await res.json();
      const cost = price(data);
      spent += cost;
      appendFileSync(LEDGER, `${new Date().toISOString()}\t${path}\t${cost.toFixed(5)}\n`);
      writeFileSync(file, JSON.stringify(data));
      return data;
    }
    const text = await res.text();
    if (attempt >= 5 || ![408, 429, 500, 502, 503, 504].includes(res.status)) throw new Error(`${path} ${res.status} ${text.slice(0, 300)}`);
    await pause(Number(res.headers.get("retry-after") ?? 0) * 1000 || 2000 * 2 ** attempt);
  }
}

export async function translate(input, from, to) {
  const body = { input, source_language_code: from, target_language_code: to, model: "sarvam-translate:v1" };
  return (await call("/translate", body, 1050, () => ([...input].length * 2) / 1000)).translated_text.trim();
}

// One answer for each text, kept by itself. A new row in a draft then costs only that row.
const ITEMS = new URL("items.jsonl", CACHE);
const items = new Map();
if (existsSync(ITEMS)) for (const row of readFileSync(ITEMS, "utf8").split("\n")) if (row) { const [k, v] = JSON.parse(row); items.set(k, v); }
const keep = (k, v) => { items.set(k, v); appendFileSync(ITEMS, JSON.stringify([k, v]) + "\n"); };
const groupsOf = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** Translates many short texts in few calls (the limit is 60 calls a minute). A group that comes back with another number of lines is sent one by one. */
export async function translateAll(list, from, to, size = 8) {
  const id = (t) => `translate ${from} ${to} ${t}`;
  const all = [...new Set(list)];
  await Promise.all(groupsOf(all.filter((t) => !items.has(id(t))), size).map(async (group) => {
    const lines = (await translate(group.join("\n"), from, to)).split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === group.length) return group.forEach((g, i) => keep(id(g), lines[i]));
    await Promise.all(group.map(async (g) => keep(id(g), await translate(g, from, to))));
  }));
  return new Map(all.map((t) => [t, items.get(id(t))]));
}

/** Asks sarvam-105b for JSON. Prices: 10 rupees a million tokens in, 25 out. */
export async function ask(system, user, { max = 3500, effort = "low", seed = 7 } = {}) {
  const body = {
    model: "sarvam-105b", temperature: 0.2, seed, max_tokens: max, reasoning_effort: effort,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  };
  const data = await call("/v2/chat/completions", body, 1050, (d) => ((d.usage?.prompt_tokens ?? 0) * 10 + (d.usage?.completion_tokens ?? 0) * 25) / 1e6);
  const text = data.choices[0].message.content ?? "";
  const from = text.search(/[[{]/);
  const to = Math.max(text.lastIndexOf("]"), text.lastIndexOf("}"));
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}

/**
 * Asks one question about a list, a group at a time. `question(group)` must ask for a JSON array in the same order.
 * The model does not think first: with thinking on, sarvam-105b often used all its tokens and answered nothing.
 * A group with a broken answer is cut in half and asked again. `key(item)` names the answer in the cache.
 */
export async function askEach(topic, system, list, size, key, question) {
  const id = (it) => `${topic} ${key(it)}`;
  const run = async (group, seed) => {
    let answer = await ask(system, question(group), { max: 200 + 180 * group.length, effort: "none", seed });
    if (group.length === 1 && answer && !Array.isArray(answer)) answer = [answer];
    if (Array.isArray(answer) && answer.length === group.length) return group.forEach((g, i) => keep(id(g), answer[i]));
    if (group.length === 1) return seed < 9 ? run(group, seed + 1) : undefined;
    const half = Math.ceil(group.length / 2);
    await Promise.all([run(group.slice(0, half), seed), run(group.slice(half), seed)]);
  };
  await Promise.all(groupsOf(list.filter((it) => !items.has(id(it))), size).map((group) => run(group, 7)));
  return new Map(list.map((it) => [it, items.get(id(it))]));
}
