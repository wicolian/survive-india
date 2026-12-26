import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Village } from "./Village";
import { countRight, questions, rounds, saveScore } from "./listening";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(["learned", "practice"])("offers a fresh check with no result for the old %s value", (value) => {
  vi.stubGlobal("localStorage", { getItem: () => value });
  const receipt = renderToStaticMarkup(<Village />).split("<dialog")[0]!;
  expect(receipt).not.toMatch(/learned|of 3/i);
  expect(receipt).toContain("Listen to 3 Kannada lines");
});

it("plays both words in three distinct sentences even if the random choices all go the same way", () => {
  const random = vi.spyOn(Math, "random");
  for (const value of [0, 0.5, 0.999]) {
    random.mockReturnValue(value);
    for (const pair of rounds) {
      const round = questions(pair);
      expect(round).toHaveLength(3);
      expect(new Set(round.map((q) => q.line)).size).toBe(3);
      expect(new Set(round.map((q) => q.word))).toEqual(new Set(pair.words));
    }
  }
});

it("counts only the right choices, including after a not sure", () => {
  const lines = questions(rounds[0]);
  const [first, second, third] = lines.map(({ word }) => word);
  const wrong = first === "village" ? "lizard" : "village";
  expect(countRight(lines, [wrong, "unsure", third!])).toBe(1);
  expect(countRight(lines, [first!, "unsure", third!])).toBe(2);
  expect(countRight(lines, [first!, second!, third!])).toBe(3);
  expect(countRight(lines, ["unsure", "unsure", "unsure"])).toBe(0);
});

it("shows the latest dated result on the next visit even when it was lower", () => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  saveScore(3);
  saveScore(0);
  const receipt = renderToStaticMarkup(<Village />);
  expect(receipt).toContain("You heard 0 of 3.");
  expect(receipt).toContain(String(new Date().getFullYear()));
  expect(receipt).not.toContain("You heard 3 of 3.");
  expect(saved.size).toBe(1);
});
