import { expect, it } from "vitest";
import { CALLS } from "./recorded";
import { KANNADA, TONGUES } from "./tongues";
import { trip } from "./trip";

it.each(TONGUES)("$lang: keeps the detour and the actual instructions that moved the auto", (tongue) => {
  const lines = CALLS[tongue.lang].lines.map(([, who, text]) => ({ who, text }));
  const receipt = trip(lines, tongue);
  expect(receipt.path).toEqual(["gate", "temple", "pump", "turned", "bakery"]);
  expect(receipt.understood.map((x) => x.text)).toEqual([lines[3]!.text, lines[5]!.text, lines[7]!.text]);
  expect(receipt.attempts).toEqual([]);
  expect(trip(lines.slice(0, 4), tongue).understood).toEqual([]);
});

it("keeps the two replies before he finally took the turn, without counting a request to repeat", () => {
  const ask = { who: "manju", text: "ಎಡಕ್ಕೆ ಹೋಗ್ಬೇಕಾ ಅಥವಾ ಬಲಕ್ಕೆ?" } as const;
  const say = (text: string) => ({ who: "you" as const, text });
  const tries = [ask, say("ಏಲಕ್ಕಿ"), ask, say("ಮತ್ತೆ ಹೇಳಿ"), ask, say("ಇದಕ್ಕೆ"), ask];
  expect(trip(tries, KANNADA).understood).toEqual([]);
  const receipt = trip([...tries, say("ಎಡಕ್ಕೆ"), { who: "manju", text: "ಸಿಕ್ತು!" }], KANNADA);
  expect(receipt.attempts).toEqual(["ಏಲಕ್ಕಿ", "ಇದಕ್ಕೆ"]);
  expect(receipt.understood.map((x) => x.text)).toEqual(["ಎಡಕ್ಕೆ"]);
  expect(receipt.path).toEqual(["gate", "bakery"]);
  expect(receipt.asking).toBe(false);
});

it("never labels an unanswered question as a direction the driver understood", () => {
  const turn = trip([
    { who: "you", text: "ಬಲಕ್ಕೆ ಹೋಗಬೇಡಿ, ಸರಿ?" },
    { who: "manju", text: "ಇಲ್ಲಿ ಬರೀ ಪೆಟ್ರೋಲ್ ಬಂಕ್ ಇದೆ." },
  ], KANNADA);
  expect(turn.path).toContain("pump");
  expect(turn.understood).toEqual([]);
});
