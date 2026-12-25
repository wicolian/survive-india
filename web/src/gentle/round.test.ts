import { expect, it } from "vitest";
import type { HeardWord } from "../contract";
import { count, wholePhrase } from "./round";

const said = (...states: HeardWord["state"][]) => ({ words: states.map((state): HeardWord => ({ meant: "x", state })) });

it("never holds a word against a person when nobody could compare it", () => {
  expect(count(said("same", "notCompared"))).toEqual({ same: 1, all: 1 });
  expect(wholePhrase(said("same", "notCompared"))).toBe(true);
  expect(wholePhrase(said("same", "else"))).toBe(false);
  // Nothing to compare is not a success either.
  expect(wholePhrase(said("notCompared"))).toBe(false);
});
