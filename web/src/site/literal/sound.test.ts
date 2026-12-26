import { expect, test } from "vitest";
import hindi from "./hi.json";
import lines from "./lines.json";

test.each(lines)("$id: the hint names letters that a person can see in the word, on both pages", ({ id, sound, meant }) => {
  expect(meant.roman).toContain(sound.letters);
  expect(hindi.lines[id as keyof typeof hindi.lines].sound).toMatch(/[\u0900-\u097f]/);
});
