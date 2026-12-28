import { expect, it, vi } from "vitest";
import type { Clip, Recorder } from "../audio/recorder";
import { mockTransport } from "../net/mock";
import { createGame, type State } from "./store";

/** A ride on the canned street that writes down what is heard and seen, in order. The server needs `ms` for an answer. */
async function ride(say: string, o: { ms?: number; clip?: Partial<Clip>; pause?: true; hums?: () => Promise<void> } = {}) {
  const seen: string[] = [];
  const line: Clip = { wav: new Blob(["line"]), seconds: 2, spoke: true, ...o.clip };
  const record: Recorder["record"] = async (r) => {
    r?.onOpen?.();
    seen.push("mic open");
    if (o.pause) r?.onPause?.(Promise.resolve(line));
    await new Promise((ok) => setTimeout(ok, 5));
    seen.push("mic shut");
    return line;
  };
  const net = mockTransport(new URLSearchParams(`ms=0&say=${say}`)), turn = net.turn.bind(net);
  net.turn = async (...a) => {
    await new Promise((ok) => setTimeout(ok, o.ms ?? 0));
    return turn(...a);
  };
  const game = createGame({
    net,
    recorder: { record, finish() {}, cancel() {} },
    speaker: {
      unlock() {}, stop() {},
      play: async () => (seen.push("voice"), "played"),
      hum: async (src) => { seen.push(src); await o.hums?.(); },
      hush: () => void seen.push("hush"),
    },
    react: { nod: (kind) => void seen.push(kind), hums: () => ["hmm", "haa", "ho"] },
    wait: (ms) => new Promise((ok) => setTimeout(ok, ms / 20)),
    onLevel() {}, onMouth() {}, onStreet() {}, buzz() {},
    loadUi: async () => {}, save() {}, load: () => null, clipOf: async () => line,
  }, "en-IN");
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => expect(ok(game.get())).toBe(true), { timeout: 4000 });
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");
  const talk = async () => {
    seen.length = 0;
    const { turn } = game.get();
    game.talk();
    await until((s) => (s.turn !== turn && s.mode === "yours") || s.quiet);
    return [...seen];
  };
  return { talk };
}

it("nods when the line goes out, and hums only between the microphone and his voice, not each time and never the same twice", async () => {
  const { talk } = await ride("ok,ok,ok,ok,ok", { ms: 30, pause: true });
  const turns = [];
  for (let n = 0; n < 4; n++) turns.push(await talk());
  expect(turns).toEqual([
    ["mic open", "nod", "mic shut", "hmm", "voice"],
    ["mic open", "nod", "mic shut", "haa", "voice"],
    ["mic open", "tilt", "mic shut", "voice"],
    ["mic open", "nod", "mic shut", "ho", "voice"],
  ]);
});

it("goes on to his answer while the hum still sounds", async () => {
  const { talk } = await ride("ok", { ms: 30, hums: () => new Promise(() => {}) });
  expect((await talk()).at(-1)).toBe("voice");
});

it("does nothing when nobody spoke", async () => {
  const { talk } = await ride("ok", { clip: { spoke: false } });
  expect(await talk()).toEqual(["mic open", "mic shut"]);
});

it("does not hum for a rude line, nor while he waits for a sorry, and stops when he learns it late", async () => {
  const fast = await ride("rude,ok");
  expect(await fast.talk()).toEqual(["mic open", "mic shut", "nod", "voice"]);
  expect(await fast.talk()).toEqual(["mic open", "mic shut", "voice"]);
  const slow = await ride("rude", { ms: 60 });
  expect(await slow.talk()).toEqual(["mic open", "mic shut", "nod", "hmm", "hush", "voice"]);
});
