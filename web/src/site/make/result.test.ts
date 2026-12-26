import { expect, test } from "vitest";
import { verdict, type Result } from "./result";

const first = (before: [number, number], next_day: [number, number]) => {
  const village = { before, after: [0, 0], next_day };
  return verdict({ groups: { new: { judges: { village } } } } as unknown as Result).join(" ");
};

test("the first line says it when the next day was not better", () => {
  expect(first([3, 12], [7, 12])).toBe("Next day: 7 of 12 right. Before: 3 of 12.");
  expect(first([4, 12], [3, 12])).toBe("The next day was not better: 3 of 12 right. Before: 4 of 12.");
  expect(first([4, 12], [4, 12])).toMatch(/^The next day was not better/);
  // Fewer recordings on the next day: 4 of 8 is more than 5 of 12, and 4 of 10 is less.
  expect(first([5, 12], [4, 8])).toMatch(/^Next day: 4 of 8/);
  expect(first([5, 12], [4, 10])).toMatch(/^The next day was not better/);
  expect(verdict({ groups: {} } as Result)[0]).toBe("Nobody finished the second day, so there is no result.");
});
