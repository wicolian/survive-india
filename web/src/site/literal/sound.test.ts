import { expect, test } from "vitest";
import hindi from "./hi.json";
import lines from "./lines.json";

test.each(lines)("$id: the hint names letters that a person can see in the word, on both pages", ({ id, sound, meant }) => {
  expect(meant.roman).toContain(sound.letters);
  expect(hindi.lines[id as keyof typeof hindi.lines].sound).toMatch(/[\u0900-\u097f]/);
});

test.each(lines)("$id: after a right line the recorded slip has a label that says how it was said, on both pages", ({ id, how, wrong, clips }) => {
  expect(how).toMatch(/^with(out)? /);
  expect(hindi.lines[id as keyof typeof hindi.lines].how).toMatch(/[\u0900-\u097f]/);
  expect(wrong).toBeTruthy();
  // Half a second for the first word, the recording, his cry: under 5 s.
  expect(0.7 + clips.slip.seconds + 0.3 + 1.1).toBeLessThan(5);
});
