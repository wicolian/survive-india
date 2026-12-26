import { expect, test } from "vitest";
import type { EarWord } from "../../contract";
import { firstToTell, toneOf } from "./tone";

const word = (verdict: EarWord["verdict"], proof?: EarWord["proof"]) => ({ verdict, ...(proof ? { proof } : {}) }) as EarWord;

test("only a proven language calls a word a slip. Everywhere else it only sounded like another word", () => {
  expect(toneOf(word("slip", "together"), { state: "strict" })).toBe("slip");
  expect(toneOf(word("slip", "together"), { state: "gentle" })).toBe("ask");
  expect(toneOf(word("slip", "together"), {})).toBe("ask");
});

test("a word that sounded odd only when it was cut out is a question, in a proven language too", () => {
  expect(toneOf(word("slip", "alone"), { state: "strict" })).toBe("ask");
});

test("the answer talks about the slip before a word that nobody can tell, and about nothing when all is clear", () => {
  const line = [word("ok"), word("unsure"), word("slip", "together")];
  expect(firstToTell(line, { state: "strict" })).toBe(2);
  expect(firstToTell([word("ok"), word("ok")], { state: "strict" })).toBe(-1);
});
