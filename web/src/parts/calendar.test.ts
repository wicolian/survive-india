import { expect, test } from "vitest";
import { entryFile, googleEntry } from "./calendar";

// 23:30 in India on 28 December is 18:00 in the time of the file.
const entry = { title: "Lines, today", details: "Open https://survive.kelashik.in/play/#talk/lines", from: new Date("2026-12-28T23:30:00+05:30"), minutes: 5 };

test("a calendar reads the right minute and the whole title", () => {
  const file = entryFile(entry, new Date("2026-12-27T00:00:00Z"));
  expect(file).toContain("DTSTART:20261228T180000Z\r\nDTEND:20261228T180500Z\r\n");
  // A bare comma ends the title in some calendars.
  expect(file).toContain("SUMMARY:Lines\\, today\r\n");
  const link = new URL(googleEntry(entry)).searchParams;
  expect(link.get("dates")).toBe("20261228T180000Z/20261228T180500Z");
  expect(link.get("text")).toBe("Lines, today");
});
