import { afterEach, expect, it, vi } from "vitest";
import { httpTransport } from "./http";

afterEach(() => vi.unstubAllGlobals());

const line = (text: string, meaning = "") => ({ text, roman: text, meaning, sure: true });
const photo = { photo: new Blob(["x"], { type: "image/jpeg" }), lang: "kn-IN", player: "en-IN" } as const;

/** The network cuts an answer where it likes, also in the middle of a letter. */
function answer(parts: unknown[], cut: number) {
  const bytes = new TextEncoder().encode(parts.map((p) => JSON.stringify(p)).join("\n"));
  const body = new ReadableStream({
    start(c) {
      for (let i = 0; i < bytes.length; i += cut) c.enqueue(bytes.slice(i, i + cut));
      c.close();
    },
  });
  vi.stubGlobal("fetch", async () => new Response(body));
}

it("shows the words of a photo before the lesson, in whatever pieces they come", async () => {
  const lesson = { lang: "kn-IN", place: "menu", items: [line("ಚಹಾ", "tea")], say: [], ms: 5 };
  answer([{ glance: [{ text: "ಚಹಾ", roman: "chahaa" }] }, { items: [line("ಚಹಾ")] }, { items: lesson.items }, { lesson, rupees: 1 }], 7);
  const seen: string[] = [];
  expect(await httpTransport().street(photo, undefined, (items) => seen.push(items.map((i) => i.text + i.meaning).join()))).toEqual(lesson);
  expect(seen).toEqual(["ಚಹಾ", "ಚಹಾ", "ಚಹಾtea"]);
});

it.each([
  { how: "an error after the first words", last: [{ error: "busy", message: "", retryAfter: 9, advice: "Wait a moment." }], fails: { failure: "busy", retryAfter: 9, advice: "Wait a moment." } },
  { how: "no lesson, the network is gone", last: [], fails: { failure: "offline" } },
])("a photo fails with $how", async ({ last, fails }) => {
  answer([{ items: [line("ಚಹಾ")] }, ...last], 11);
  await expect(httpTransport().street(photo)).rejects.toMatchObject(fails);
});
