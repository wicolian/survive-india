import { expect, it } from "vitest";
import told from "../../../agents/phone/prompt.md?raw";
import toldHindi from "../../../agents/phone/prompt.hi.md?raw";
import toldTamil from "../../../agents/phone/prompt.ta.md?raw";
import { found, moves, type Spot } from "./read";
import { CALLS, RECORDED } from "./recorded";
import { HINDI, TAMIL } from "./tongues";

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

/** Hindi and Tamil have their own words and their own agent. One changed word there, and the auto stands still or the call never ends. */
it.each([
  [HINDI, toldHindi],
  [TAMIL, toldTamil],
])("$lang: the auto follows a real call, and his last sentence ends it", (tongue, instructions) => {
  let spot: Spot = "gate";
  const way = CALLS[tongue.lang].lines.filter(([, who]) => who === "manju").map(([, , line]) => (spot = moves(line, spot, tongue)));
  expect(way).toEqual(["gate", "temple", "pump", "turned", "bakery"]);
  const last = /say exactly this[^:]*: (.+)/.exec(instructions)?.[1];
  expect(last && found(last, tongue)).toBe(true);
});

/** From a real call on the live site: he said "I am turning left", and the auto stood still. "Shall I turn left?" is not a turn. */
it("the auto turns when he says that he is turning, and not when he asks", () => {
  expect(moves("சரி, இடது பக்கம் திரும்புறேன். அங்க என்ன இருக்கு?", "temple", TAMIL)).toBe("turned");
  expect(moves("இடது பக்கம் திரும்பணுமா?", "temple", TAMIL)).toBe("temple");
});
