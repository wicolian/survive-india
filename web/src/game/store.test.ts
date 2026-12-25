import { describe, expect, it, vi } from "vitest";
import type { Clip, Recorder } from "../audio/recorder";
import { mockTransport } from "../net/mock";
import { NetError, type Transport } from "../net/transport";
import { createGame, type State } from "./store";

const clip = (spoke = true): Clip => ({ wav: new Blob(["line"]), seconds: 2, spoke });

/** The real store on the canned street. Only the hardware is fake. */
async function ride(say: string, over: { net?: Partial<Transport>; clips?: Clip[]; query?: string } = {}) {
  const net = { ...mockTransport(new URLSearchParams(`ms=0&say=${say}&${over.query ?? ""}`)), ...over.net };
  const turn = vi.spyOn(net, "turn");
  const clips = over.clips ?? [];
  const record = vi.fn<Recorder["record"]>(async (o) => {
    o?.onOpen?.();
    return clips.shift() ?? clip();
  });
  const saved: Record<string, unknown> = {};
  const game = createGame(
    {
      net,
      recorder: { record, finish() {}, cancel() {} },
      speaker: { unlock() {}, stop() {}, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel() {},
      onMouth() {},
      onStreet() {},
      buzz() {},
      loadUi: async () => {},
      save: (k, v) => void (saved[k] = v),
      load: () => null,
    },
    "en-IN",
  );
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => (expect(ok(game.get())).toBe(true), game.get()));
  await game.loadScenes();
  game.board();
  await until((s) => s.mode === "yours");
  return { game, until, turn, record, saved };
}

describe("a turn", () => {
  it("opens the red word, and a good second try turns it green and is kept", async () => {
    const { game, until, saved } = await ride("slip,ok");
    game.talk();
    const red = await until((s) => s.mode === "review");
    expect(red.ear?.report.words[red.ear.open]?.heardRoman).toBe("halli");
    expect(red.prop).toBe("lizard");

    game.talk();
    const green = await until((s) => s.ear?.fixed.length === 1);
    expect(green.ear?.report.words.every((w) => w.verdict === "ok")).toBe(true);
    expect(green.prop).toBeNull();
    expect(saved.sounds).toMatchObject([{ roman: "haLLi", kind: "retroflex" }]);

    game.carryOn();
    expect(game.get()).toMatchObject({ mode: "yours", ear: null });
  });

  it("lets the player carry on with a red word", async () => {
    const { game, until } = await ride("slip,ok", { query: "drill=slip" });
    game.talk();
    await until((s) => s.mode === "review");
    game.talk();
    await until((s) => s.ear?.tries === 1);
    expect(game.get().ear?.fixed).toEqual([]);
    game.carryOn();
    expect(game.get()).toMatchObject({ mode: "yours", prop: null });
  });

  it("does not stop the player for a word that the ear is not sure about", async () => {
    const { game, until } = await ride("unsure");
    const modes = new Set<string>();
    game.watch(() => modes.add(game.get().mode));
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(modes).not.toContain("review");
  });

  it("sends nothing when nobody spoke", async () => {
    const { game, until, turn } = await ride("ok", { clips: [clip(false)] });
    game.talk();
    await until((s) => s.quiet);
    expect(turn).not.toHaveBeenCalled();
    expect(game.get()).toMatchObject({ mode: "yours", mic: "off", trouble: null });
  });

  it("keeps the line when the network fails, and sends the same one again", async () => {
    const { game, until, turn, record } = await ride("offline,ok");
    game.talk();
    const { trouble } = await until((s) => s.trouble !== null);
    expect(trouble?.code).toBe("offline");
    trouble?.again();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(record).toHaveBeenCalledTimes(1);
    expect(turn.mock.calls[1]?.[0].audio).toBe(turn.mock.calls[0]?.[0].audio);
  });

  it("ignores an answer that comes after the player left", async () => {
    let answer: (e: Error) => void = () => {};
    const { game, until } = await ride("ok", { net: { turn: () => new Promise((_, no) => (answer = no)) } });
    game.talk();
    await until((s) => s.mic === "sending");
    game.home();
    answer(new NetError("server"));
    await new Promise((r) => setTimeout(r, 5));
    expect(game.get()).toMatchObject({ screen: "start", trouble: null, mic: "off" });
  });

  it("ends in a receipt when the fare is agreed", async () => {
    const { game, until } = await ride("win");
    game.talk();
    const { turn } = await until((s) => s.screen === "receipt");
    expect(turn?.receipt).toMatchObject({ paid: 180, outsider: 300 });
  });
});
