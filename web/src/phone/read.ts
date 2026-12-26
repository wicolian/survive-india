import type { Key } from "../i18n";
import { KANNADA, type Tongue } from "./tongues";

/** Where the auto of Manju is on the little map. */
export type Spot = "gate" | "temple" | "pump" | "turned" | "bakery";

/** Hindi has two ways to store one letter (ड़), and Sarvam sends both. After this there is one. */
const same = (line: string) => line.normalize("NFC");

/** He says this only when he knows the bakery and the turn. `agents/phone` holds the same word. */
export const found = (line: string, { words }: Tongue = KANNADA) => words.found.test(same(line));

/** "I came to the temple, shall I turn left?" is a fact and then a question. Only a fact moves the auto. */
const facts = (line: string) => (line.match(/[^.!?।,]+[.!?।,]*/g) ?? []).filter((part) => !part.includes("?"));

/** "Here is only a pump where are you?" often comes without a comma. "Do you see a pump?" is a question about you. */
const atPump = (line: string, { pump, where }: Tongue["words"]) => pump.test(line) && (where.test(line) || facts(line).some((f) => pump.test(f)));

/** The map follows what Manju says that he sees. It never follows what the passenger said: maybe he did not get it. */
export function moves(said: string, from: Spot, tongue: Tongue = KANNADA): Spot {
  const line = same(said);
  const { left, right, came, temple } = tongue.words;
  if (found(line, tongue)) return "bakery";
  if (atPump(line, tongue.words)) return "pump";
  if (facts(line).some((f) => left.test(f) && !right.test(f) && came.test(f))) return "turned";
  if (temple.test(line) && from !== "turned") return "temple";
  return from;
}

/** What a line of Manju is about. It looks for a few words, so it is a help and no translation. Null when no word is known. */
export function gist(said: string, tongue: Tongue = KANNADA): Key | null {
  const line = same(said);
  const { left, right, language, hello, again, near, where } = tongue.words;
  if (found(line, tongue)) return "manju.saysFound";
  if (language.test(line)) return "manju.saysLanguage";
  if (hello.test(line)) return "manju.saysHello";
  if (again.test(line)) return "manju.saysAgain";
  if (atPump(line, tongue.words)) return "manju.saysPump";
  if (left.test(line) && right.test(line)) return "manju.saysWhich";
  if (near.test(line)) return "manju.saysNear";
  if (where.test(line)) return "manju.saysWhere";
  return null;
}

/** Which of the three help lines answers him: 0 is the place, 1 is the turn. A beginner has no words when he asks. */
export function answerTo(said: string, spot: Spot, tongue: Tongue = KANNADA): 0 | 1 {
  const about = gist(said, tongue);
  if (about === "manju.saysNear") return 0;
  return about === "manju.saysWhich" || about === "manju.saysPump" || spot === "temple" || spot === "pump" ? 1 : 0;
}

/** 75 seconds is "1:15". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
