import { beforeAll, expect, it } from "vitest";
import knSaid from "../../../lab/human/answers/kn-IN.jsonl?raw";
import taSaid from "../../../lab/human/answers/ta-IN.jsonl?raw";
import hiSaid from "../../../lab/human/tune/hi/answers.jsonl?raw";
import knLines from "../../../lab/human/tune/kn/lines.json?raw";
import knClips from "../../../lab/human/clips/kn-IN.json?raw";
import taClips from "../../../lab/human/clips/ta-IN.json?raw";
import hiLines from "../../../lab/human/tune/hi/lines.json?raw";
import load, { listens, plan, report, rivals } from "../../../packages/strict-ear/wasm/ear.js";
import earWasm from "../../../packages/strict-ear/wasm/ear_bg.wasm?url&inline";
import type { Listen, EarWord, SlipKind } from "../contract";
import { isThisLine } from "./other-line";

/** Real people who read a line out loud, and what Saaras wrote for each listen. No answer here is made up. */
interface Said { text: string; lang: string; heard: unknown[]; seconds: number }

const lineOf = new Map([...[knLines, knClips, taClips, hiLines].join("\n").matchAll(/"id":\s*"([^"]+)"[^{}]*?"text":\s*"([^"]+)"/g)].map((m) => [m[1]!, m[2]!]));
const saidIn = (lang: string, answers: string): Said[] =>
  answers.trim().split("\n").map((row) => JSON.parse(row) as { id: string; heard: unknown[]; seconds: number }).flatMap(({ id, ...said }) => {
    const text = lineOf.get(id);
    return text ? [{ ...said, text, lang }] : [];
  });
const real = [...saidIn("kn-IN", knSaid), ...saidIn("ta-IN", taSaid), ...saidIn("hi-IN", hiSaid)];

beforeAll(async () => load({ module_or_path: await fetch(earWasm).then((r) => r.arrayBuffer()) }));

const accepted = ({ text, lang, heard, seconds }: Said) => {
  const asked = plan(text, lang);
  const answer = JSON.stringify(heard);
  return isThisLine({ words: JSON.parse(report(asked, answer)).words, listens: JSON.parse(listens(asked, answer, seconds)) });
};
const refused = (all: Said[]) => all.filter((s) => !accepted(s)).map((s) => s.text);

it("never tells a person who read the line that it was another line", () => {
  expect(real.length).toBe(240);
  expect(refused(real)).toEqual([]);
});

/** The voice is real and the line has a near word at each place that has one: to the ear, a learner who slips at every word. */
it("accepts a line with a slip in each word that can slip", () => {
  const slipped = real.map((s) => ({ ...s, heard: s.heard.slice(0, 1), text: s.text.replace(/[.,?!।"']/g, "").trim().split(/\s+/)
    .map((w) => (JSON.parse(rivals(w, s.lang)) as { text: string }[])[0]?.text ?? w).join(" ") }));
  expect(slipped.filter((s, i) => s.text !== real[i]!.text).length).toBeGreaterThan(200);
  expect(refused(slipped)).toEqual([]);
});

/** What Saaras wrote for "Our village is very far away", said in English by a computer voice. The ear then said that "ide" was "avee". */
it("refuses the meaning of the line said in English", () => {
  const word = (meant: string, verdict: EarWord["verdict"], kind?: SlipKind) => ({ meant, verdict, ...(kind && { slip: { kind } }) }) as EarWord;
  const words = [word("ನಮ್ಮ", "unsure"), word("ಹಳ್ಳಿ", "unsure"), word("ತುಂಬಾ", "unsure"), word("ದೂರ", "ok"), word("ಇದೆ", "slip", "other")];
  const whole = { words: [0, 1, 2, 3, 4], wrote: ["ಆವರ್", "ವಿಲೇಜ್", "ಇಸ್", "ವೆರಿ", "ಅವೇ"] } as Listen;
  expect(isThisLine({ words, listens: [whole] })).toBe(false);
});

it("refuses another line of the same language", () => {
  const other = real.flatMap((s, i) => [7, 14, 21].flatMap((step) => {
    const { text, lang } = real[(i + step) % real.length]!;
    return lang === s.lang && text !== s.text ? [{ ...s, text, heard: s.heard.slice(0, 1) }] : [];
  }));
  expect(other.length).toBeGreaterThan(500);
  expect(refused(other).length / other.length).toBeGreaterThan(0.99);
});
