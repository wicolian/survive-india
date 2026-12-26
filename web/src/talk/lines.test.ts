import { beforeEach, expect, it, vi } from "vitest";
import again from "../../../crates/account/tests/again.json";
import { dropLine, dueLines, keepLines, lines, saidLine } from "./lines";

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});

const tap = { text: "ನಲ್ಲಿ ಸೋರುತ್ತಿದೆ", roman: "nalli sOruttide", meaning: "The tap is leaking" };

/** crates/account/tests/practice.rs plays the same days against the rule of the missed words. */
it("a line comes back on the days that the account has for a missed word", () => {
  // Hour 0 is a midnight in India.
  const first = Date.parse("2026-12-27T00:00:00+05:30");
  for (const step of again) {
    const now = first + step.hour * 3_600_000;
    if (step.did === "came") keepLines("kn-IN", [tap], now);
    else if (step.did) saidLine(lines()[0]!, step.did === "right", now);
    expect(dueLines(now).length > 0, JSON.stringify(step)).toBe(step.due);
  }
});

it("a line that is met again keeps its days, and a deleted one is gone", () => {
  keepLines("kn-IN", [tap], 0);
  saidLine(lines()[0]!, true, 1);
  keepLines("kn-IN", [tap, { ...tap, text: "ನಾಳೆ ಬನ್ನಿ" }], 2);
  expect(lines().map((l) => l.right).sort()).toEqual([0, 1]);
  dropLine(lines().find((l) => l.right === 1)!);
  expect(lines().map((l) => l.text)).toEqual(["ನಾಳೆ ಬನ್ನಿ"]);
});
