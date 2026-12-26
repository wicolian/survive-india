import { expect, it } from "vitest";
import told from "../../../agents/phone/prompt.md?raw";
import { found, moves, type Spot } from "./read";
import { RECORDED } from "./recorded";

/** The page has only the words of Manju to know where he is. These are the words of one real call. */
it("the auto goes where Manju says that he is, and a question does not move it", () => {
  let spot: Spot = "gate";
  const way = RECORDED.lines.filter(([, who]) => who === "manju").map(([, , line]) => (spot = moves(line, spot)));
  expect(way).toEqual(["gate", "temple", "pump", "turned", "bakery"]);
});

/** The page ends a live call when it hears one sentence. The agent gets that sentence from another file. */
it("the sentence that ends the call is the one in his instructions", () => {
  const last = /say exactly this[^:]*: (.+)/.exec(told)?.[1];
  expect(last && found(last)).toBe(true);
  expect(told.match(/ಸಿಕ್ತು!/g)).toHaveLength(1);
});
