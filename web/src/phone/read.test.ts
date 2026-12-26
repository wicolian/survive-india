import { expect, it } from "vitest";
import told from "../../../agents/phone/prompt.md?raw";
import toldHindi from "../../../agents/phone/prompt.hi.md?raw";
import toldTamil from "../../../agents/phone/prompt.ta.md?raw";
import { answerTo, found, moves, type Spot } from "./read";
import { CALLS, RECORDED } from "./recorded";
import { HINDI, KANNADA, TAMIL } from "./tongues";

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

/** A question moved the auto before he had turned, and "I found the temple" ended the call as a win. */
it.each([
  [KANNADA, "ದೇವಸ್ಥಾನಕ್ಕೆ ಬಂದೆ, ಎಡಕ್ಕೆ ತಿರುಗ್ಲಾ?", "ಪೆಟ್ರೋಲ್ ಬಂಕ್ ಹತ್ರ ಇದ್ದೀರಾ?", "ದೇವಸ್ಥಾನ ಸಿಕ್ತು!"],
  [HINDI, "मंदिर पहुँच गया, बाएँ मुड़ना है क्या?", "आपको पेट्रोल पंप दिख रहा है?", "मंदिर मिल गया!"],
  [TAMIL, "கோயிலுக்கு வந்துட்டேன், இடது பக்கம் திரும்பவா?", "பெட்ரோல் பங்க் பக்கத்துல இருக்கீங்களா?", "கோயில பாத்துட்டேன்!"],
])("$lang: a question does not move the auto, and the temple is not the passenger", (tongue, arrives, asks, sees) => {
  expect(moves(arrives, "gate", tongue)).toBe("temple");
  expect(moves(asks, "temple", tongue)).toBe("temple");
  expect(moves(sees, "gate", tongue)).toBe("temple");
});

/** The help shows one phrase at a time. The wrong one sends the auto to the pump. The passenger of each real call says: place, turn, turn, place. */
it.each([KANNADA, HINDI, TAMIL])("$lang: the phrase on the screen is the one that answers him", (tongue) => {
  let spot: Spot = "gate";
  const his = CALLS[tongue.lang].lines.filter(([, who]) => who === "manju").slice(0, -1);
  expect(his.map(([, , line]) => answerTo(line, (spot = moves(line, spot, tongue)), tongue))).toEqual([0, 1, 1, 0]);
});
