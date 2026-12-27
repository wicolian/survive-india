import { afterEach, expect, test, vi } from "vitest";
import { asksFirst } from "./first";

afterEach(() => vi.unstubAllGlobals());

const asks = (link: string, kept: Record<string, unknown> = {}) => {
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key in kept ? JSON.stringify(kept[key]) : null) });
  return asksFirst(new URL(link, "https://survive.example"));
};

test("the two questions come once, and never in front of a link to one line, one page or a recording", () => {
  expect(asks("/")).toBe(true);
  expect(asks("/play/?ui=hi-IN")).toBe(true);
  expect(asks("/", { "street.scene": "chennai-auto" })).toBe(false);
  expect(asks("/", { "street.ui": "ta-IN" })).toBe(false);
  expect(asks("/", { "street.first": 1 })).toBe(false);
  for (const link of ["/?line=rain", "/play/#manju/ta-IN", "/play/?watch=1", "/play/?key"]) expect(asks(link)).toBe(false);
});
