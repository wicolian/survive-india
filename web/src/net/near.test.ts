import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type * as Near from "./near";

const STRAIGHT = "https://straight.example";
const OURS = { "x-survive": "1" };
const json = (body: unknown, status = 200, headers: Record<string, string> = OURS) => new Response(JSON.stringify(body), { status, headers });

/** What the network does. `slow`: the milliseconds of a tiny post by the front door. */
let slow = 0;
let voice: () => Response | Promise<Response>;
let sent: { url: string; for: string | null; pass: string | null; request: string | null }[] = [];

beforeEach(() => {
  let now = 0;
  slow = 900;
  voice = () => json({ words: [] });
  sent = [];
  vi.resetModules();
  const kept = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("window", { requestIdleCallback: true });
  vi.stubGlobal("requestIdleCallback", (f: () => void) => f());
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const h = new Headers(init.headers);
    if (url.startsWith("/v1/way")) return json(url.includes("here=") ? { straight: STRAIGHT, pass: "pass", seconds: 600 } : { straight: STRAIGHT });
    if (url.endsWith("/v1/near") && !h.get("x-for")) {
      now += url.startsWith(STRAIGHT) ? 40 : slow;
      return json({ here: "ticket" });
    }
    sent.push({ url, for: h.get("x-for"), pass: h.get("x-way"), request: init.body instanceof FormData ? (init.body.get("request") as string) : null });
    return url.startsWith(STRAIGHT) ? voice() : json({ front: true });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function opened(): Promise<typeof Near> {
  const near = await import("./near");
  near.openWay();
  await new Promise((r) => setTimeout(r, 20));
  return near;
}
const ear = (near: typeof Near, signal?: AbortSignal) => near.send("", "/v1/ear", { method: "POST", body: new FormData(), signal }).then((r) => r.json());

it("sends a voice straight, with the pass, only when that is clearly faster", async () => {
  await ear(await opened());
  expect(sent).toMatchObject([{ url: `${STRAIGHT}/v1/near`, for: "/v1/ear", pass: "pass" }]);

  vi.resetModules();
  [slow, sent] = [120, []];
  await ear(await opened());
  expect(sent).toMatchObject([{ url: "/v1/ear", pass: null }]);
});

it("looks again when the front door gets slow after the page has opened", async () => {
  slow = 60;
  const near = await opened();
  await ear(near);
  slow = 1000;
  near.warmWay();
  await new Promise((r) => setTimeout(r, 20));
  await ear(near);
  expect(sent.map((s) => s.url)).toEqual(["/v1/ear", `${STRAIGHT}/v1/near`]);
});

it("sends nothing else straight", async () => {
  const near = await opened();
  await near.send("", "/v1/account/me", { method: "POST" });
  await near.send("", "/v1/phrases", {});
  expect(sent.map((s) => s.url)).toEqual(["/v1/account/me", "/v1/phrases"]);
});

it.each([
  { how: "the network fails", fails: () => Promise.reject(new TypeError("no")) },
  { how: "somebody else answers", fails: () => json({}, 403, {}) },
])("after one failure ($how) the same request goes to the front door, and so does all of this visit", async ({ fails }) => {
  const near = await opened();
  voice = fails;
  expect(await ear(near)).toEqual({ front: true });
  // The server knows the number, so it never does the paid work twice.
  expect(sent[1]).toMatchObject({ url: "/v1/ear", request: sent[0]!.request });
  expect(sent[0]!.request).toMatch(/^[0-9a-f]{32}$/);

  voice = () => json({ words: [] });
  await ear(near);
  vi.resetModules();
  await ear(await opened()); // the next page
  expect(sent.slice(2).map((s) => s.url)).toEqual(["/v1/ear", "/v1/ear"]);
});

it("does not repeat a request that the player left", async () => {
  const near = await opened();
  const stop = new AbortController();
  voice = () => {
    stop.abort();
    return Promise.reject(stop.signal.reason);
  };
  await expect(ear(near, stop.signal)).rejects.toThrow();
  voice = () => json({ words: [] });
  await ear(near);
  expect(sent.map((s) => s.url)).toEqual([`${STRAIGHT}/v1/near`, `${STRAIGHT}/v1/near`]);
});

it("an answer that says no, from our own server, is the answer", async () => {
  const near = await opened();
  voice = () => json({ error: "budget" }, 429);
  expect(await ear(near)).toEqual({ error: "budget" });
  expect(sent).toHaveLength(1);
});

it("a pass that is refused costs one more way, and the voice still gets its answer", async () => {
  const near = await opened();
  voice = () => json({ error: "way" }, 401);
  expect(await ear(near)).toEqual({ front: true });
});
