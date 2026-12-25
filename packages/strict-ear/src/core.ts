import * as wasm from "../wasm/ear.js";
import { EarError } from "./errors.js";
import type { Lang, Plan, Probe, ProbeResult, Report, Rival } from "./types.js";

let load: () => Promise<WebAssembly.Module>;
let ready: Promise<void> | undefined;

/** Each entry of the package says how its runtime gets the WebAssembly module. */
export function loadWith(how: () => Promise<WebAssembly.Module>): void {
  load = how;
}

async function ear<T>(run: () => T): Promise<T> {
  ready ??= load().then(async (module) => void (await wasm.default({ module_or_path: module })));
  try {
    await ready;
  } catch (cause) {
    ready = undefined;
    throw new EarError("server", "the WebAssembly module of strict-ear did not load", { cause });
  }
  try {
    return run();
  } catch (cause) {
    // The Rust side gives its errors as text.
    if (typeof cause === "string") throw new EarError("input", cause);
    throw cause;
  }
}

/** Reads a line before any audio exists: its words, and the near words of each. */
export const plan = (meant: string, lang: Lang): Promise<Plan> => ear(() => JSON.parse(wasm.plan(meant, lang)));

/**
 * The listens to run now, from the answers so far. An empty list means done. A listen that failed must be given back
 * with an empty text, or the ear asks for it again.
 */
export const next = (plan: Plan, heard: ProbeResult[]): Promise<Probe[]> =>
  ear(() => JSON.parse(wasm.next(JSON.stringify(plan), JSON.stringify(heard))));

/** Joins all answers into "meant against heard". */
export const report = (plan: Plan, heard: ProbeResult[]): Promise<Report> =>
  ear(() => JSON.parse(wasm.report(JSON.stringify(plan), JSON.stringify(heard))));

/** The near words that a learner can say in place of a word, the most likely slip first. */
export const rivals = (word: string, lang: Lang): Promise<Rival[]> => ear(() => JSON.parse(wasm.rivals(word, lang)));

/** The written syllables of a text. */
export const aksharas = (text: string, lang: Lang): Promise<string[]> => ear(() => JSON.parse(wasm.aksharas(text, lang)));

/** The text in Roman letters. A capital letter means: curl the tongue back. A doubled letter is held longer. */
export const roman = (text: string, lang: Lang): Promise<string> => ear(() => wasm.roman(text, lang));

/** Many texts at once, in one trip. */
export const romans = (texts: string[], lang: Lang): Promise<string[]> => ear(() => texts.map((t) => wasm.roman(t, lang)));
