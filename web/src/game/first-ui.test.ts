import { afterEach, expect, test, vi } from "vitest";
import { firstUi } from "./live";

afterEach(() => vi.unstubAllGlobals());

function visit(search: string, kept?: string) {
  vi.stubGlobal("location", { search });
  vi.stubGlobal("navigator", { languages: ["en-IN"] });
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "street.ui" && kept ? JSON.stringify(kept) : null) });
  return firstUi();
}

test("a link from the Hindi front page opens the game in Hindi, but never over the player's own choice", () => {
  expect(visit("?ui=hi-IN")).toBe("hi-IN");
  expect(visit("?ui=hi-IN", "ta-IN")).toBe("ta-IN");
  expect(visit("?ui=nonsense")).toBe("en-IN");
});
