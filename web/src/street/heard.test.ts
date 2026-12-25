import { expect, test } from "vitest";
import list from "./heard.json";
// @ts-expect-error a small script without types
import { heard } from "./heard.mjs";
import { kindOf } from "./props";

test("every scene gets the things of its own slips: after a change in content/, run node web/src/street/heard.mjs", () => {
  expect(list).toEqual(heard());
});

test("the street can show every thing that a scene can hear, never the question mark", () => {
  const all = Object.values(heard() as Record<string, string[]>).flat();
  expect(all.length).toBeGreaterThan(0);
  expect(all.filter((name) => kindOf(name) === "?")).toEqual([]);
});
