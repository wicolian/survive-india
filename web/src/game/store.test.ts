import { describe, expect, it, vi } from "vitest";
import { MicError, type Clip, type Recorder } from "../audio/recorder";
import { encodeWav } from "../audio/wav";
import { canMishear } from "../ear/doubt";
import { mockTransport } from "../net/mock";
import { NetError, type Transport } from "../net/transport";
import { createGame, notSure, type Deps, type State } from "./store";
import type { Feel } from "./tone";

const clip = (spoke = true): Clip => ({ wav: new Blob(["line"]), seconds: 2, spoke });

/** The real store on the canned street. Only the hardware is fake. */
async function ride(say: string, over: { net?: Partial<Transport>; clips?: Clip[]; query?: string; record?: Recorder["record"]; clipOf?: Deps["clipOf"]; mishears?: true } = {}) {
  const net = { ...mockTransport(new URLSearchParams(`ms=0&say=${say}&${over.query ?? ""}`)), ...over.net };
  const turn = vi.spyOn(net, "turn");
  const clips = over.clips ?? [];
  const record = vi.fn<Recorder["record"]>(over.record ?? (async (o) => {
    o?.onOpen?.();
    return clips.shift() ?? clip();
  }));
  const saved: Record<string, unknown> = {};
  const did: Feel[] = [];
  const buzzed: string[] = [];
  const game = createGame(
    {
      net,
      recorder: { record, finish() {}, cancel() {} },
      speaker: { unlock() {}, stop() {}, play: async () => "played" },
      wait: () => new Promise((r) => setTimeout(r, 0)),
      onLevel() {},
      onMouth() {},
      onStreet: (feel) => void did.push(feel),
      buzz: (kind) => void buzzed.push(kind),
      loadUi: async () => {},
      save: (k, v) => void (saved[k] = v),
      load: () => null,
      clipOf: over.clipOf ?? (async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true })),
    },
    "en-IN",
  );
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => (expect(ok(game.get())).toBe(true), game.get()));
  await game.loadScenes();
  if (over.mishears) game.pick(game.get().scenes!.find(canMishear)!);
  game.board();
  await until((s) => s.mode === "yours");
  return { game, until, turn, record, saved, did, buzzed };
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

  it("lowers the price as soon as the word is fixed", async () => {
    const { game, until } = await ride("ok,slip");
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    game.talk();
    const { turn: before } = await until((s) => s.mode === "review");
    game.talk();
    const { turn: after, saved } = await until((s) => s.ear?.fixed.length === 1);
    expect(after?.money.asked).toBeLessThan(before!.money.asked);
    expect(saved).toBe(after!.money.asked - before!.money.asked);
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

  it("keeps a slip for the end, and one more good try there fixes it", async () => {
    const { game, until, saved } = await ride("slip,win");
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    expect(end.slips.map((s) => [s.word.meantRoman, s.fixed])).toEqual([["haLLi", false]]);
    await game.talkAgain(end.slips[0]!.word.meant);
    expect(game.get().slips[0]?.fixed).toBe(true);
    expect(saved.sounds).toMatchObject([{ roman: "haLLi" }]);
  });
});

// Alone, a right word said fast can sound like its neighbour. So one more try decides, and a guess blames nobody.
describe("how the player says it", () => {
  it("a rude word brings the driver out, and only a sorry sends him back", async () => {
    const { game, until, did } = await ride("rude,ok,sorry");
    did.length = 0;
    game.talk();
    await until((s) => s.turn?.say[0]?.id === "sorry" && s.mode === "yours");
    // A line with no sorry in it does not help.
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(did).toContain("angry");
    // Each of these would put him back in his seat.
    expect(did).not.toContain("idle");
    expect(did).not.toContain("happy");
    game.talk();
    await until((s) => s.turn?.say[0]?.id !== "sorry" && s.mode === "yours");
    expect(did.slice(did.indexOf("calmed"))).toEqual(["calmed", "talking", "idle", "idle"]);
  });

  it("the second rude word ends the ride, and the end has the polite one", async () => {
    const { game, until } = await ride("rude,rude");
    game.talk();
    await until((s) => s.turn?.tone === "rude" && s.mode === "yours");
    game.talk();
    const { turn } = await until((s) => s.screen === "receipt");
    expect(turn).toMatchObject({ stage: "lost", manners: [{ said: { roman: "neenu" }, say: { roman: "neevu" } }, {}] });
  });

  it("tells the street how loud a line is next to the first one", async () => {
    const voice = (level: number): Clip => ({ wav: encodeWav(new Float32Array(16_000).map((_, i) => level * Math.sin(i / 8))), seconds: 1, spoke: true });
    const { game, until, turn } = await ride("ok,ok", { clips: [voice(0.2), voice(0.6)] });
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    game.talk();
    await until((s) => s.turn?.turn === 2 && s.mode === "yours");
    expect(turn.mock.calls.map(([a]) => a.loud)).toEqual([1, 3]);
  });
});

describe("a word that only sounded wrong alone", () => {
  const asked = async (o: Parameters<typeof ride>[1] = {}) => {
    const r = await ride("ask,win", o);
    r.game.talk();
    const s = await r.until((s) => s.mode === "review");
    return { ...r, asked: s, open: s.ear!.report.words[s.ear!.open]! };
  };

  it("is asked for, and is no slip yet", async () => {
    const { asked: s, open } = await asked();
    expect(open).toMatchObject({ meantRoman: "haLLi", heardRoman: "halli", proof: "alone" });
    expect(s).toMatchObject({ prop: "lizard", slips: [] });
  });

  it("counts when the one more try is wrong too, and the player can still fix it", async () => {
    const { game, until } = await asked({ query: "drill=slip,ok" });
    game.talk();
    const s = await until((s) => s.slips.length === 1 && s.mode === "review");
    expect(s.ear?.report.words[s.ear.open]?.verdict).toBe("slip");
    expect(s.prop).toBe("lizard");
    game.talk();
    expect((await until((s) => s.ear?.fixed.length === 1)).slips[0]?.fixed).toBe(true);
  });

  it.each([
    ["it is right", { query: "drill=ok" }, "ok"],
    ["nobody can tell again", { query: "drill=ask" }, "unsure"],
    ["the ear is not sure", { query: "drill=unsure" }, "unsure"],
    ["nobody spoke", { clips: [clip(), clip(false)] }, "unsure"],
    ["the player carries on", null, "unsure"],
  ])("is forgotten when %s, and the talk goes on without a third try", async (_, how, verdict) => {
    const { game, until, open } = await asked(how ?? {});
    const words: (string | undefined)[] = [];
    const modes: string[] = [];
    game.watch(() => {
      const s = game.get();
      modes.push(s.mode);
      if (s.ear) words.push(s.ear.report.words.find((w) => w.meant === open.meant)?.verdict);
    });
    if (how) game.talk();
    else game.carryOn();
    const s = await until((s) => s.mode === "yours");
    expect(words.at(-1)).toBe(verdict);
    expect(modes.slice(modes.indexOf("npc"))).not.toContain("review");
    expect(s).toMatchObject({ prop: null, slips: [], ear: null });
    game.talk();
    expect((await until((s) => s.screen === "receipt")).slips).toEqual([]);
  });

  it("is on the end card when the second try was right, with both sounds, and not when nobody could tell", async () => {
    for (const [drill, words] of [["ok", ["haLLi"]], ["unsure", []]] as const) {
      const { game, until } = await asked({ query: `drill=${drill}` });
      game.talk();
      await until((s) => s.mode === "yours");
      game.talk();
      const end = await until((s) => s.screen === "receipt");
      expect(end.cleared.map((s) => s.word.meantRoman)).toEqual(words);
      expect(end.cleared.every((s) => s.word.heardRoman === "halli" && !!s.now)).toBe(true);
      game.board();
      expect(game.get().cleared).toEqual([]);
    }
  });
});

describe("a word that the ear could not tell", () => {
  it("gives no good buzz, and the end card names it until a later line has it clear", async () => {
    const { game, until, buzzed } = await ride("unsure,ok,win");
    game.talk();
    const after = await until((s) => s.mode === "yours" && s.turn?.turn === 1);
    expect(buzzed).not.toContain("good");
    expect(buzzed).not.toContain("slip");
    expect(after.slips).toEqual([]);
    expect(notSure(after)).toHaveLength(1);
    // The server may name the same word, or not. The player reads it once.
    const [word] = notSure(after);
    expect(notSure({ ...after, turn: { ...after.turn!, notSure: [word!] } })).toEqual([word]);
    game.talk();
    await until((s) => s.mode === "yours" && s.turn?.turn === 2);
    expect(buzzed).toContain("good");
  });
});

// One word alone, said right by native speakers, came back as its neighbour in 16 of 60 Tamil tries. The ear failed, not they.
describe("practice where the ear can be wrong", () => {
  it("closes the word as open after the second try that does not pass, with no blame, and it is no slip", async () => {
    const { game, until, buzzed, saved } = await ride("slip,win", { mishears: true, query: "drill=slip" });
    game.talk();
    const { ear } = await until((s) => s.mode === "review");
    const { meant, meantRoman: roman } = ear!.report.words[ear!.open]!;
    buzzed.length = 0;
    game.talk();
    const one = await until((s) => s.ear?.tries === 1 && s.mic === "off");
    expect(one.ear).not.toHaveProperty("dropped", true);
    expect(one.ear!.report.words[one.ear!.open]).toMatchObject({ verdict: "unsure", heardRoman: "halli" });
    game.talk();
    const two = await until((s) => s.ear?.tries === 2 && s.mic === "off");
    expect(two.ear?.dropped).toBe(true);
    expect(two).toMatchObject({ slips: [], unsure: [{ word: meant, roman }] });
    expect(two.ear?.fixed).toEqual([]);
    expect(saved.sounds).toBeUndefined();
    expect(buzzed).not.toContain("slip");
  });

  it("lets the player's own ear close the word, in the ride and at the end of it", async () => {
    const { game, until } = await ride("slip,slip,win", { mishears: true, query: "drill=slip" });
    game.talk();
    await until((s) => s.mode === "review");
    game.talk();
    await until((s) => s.ear?.tries === 1 && s.mic === "off");
    game.sameToMe();
    expect(game.get()).toMatchObject({ slips: [], ear: { dropped: true } });
    game.carryOn();
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    game.talk();
    const { slips } = await until((s) => s.screen === "receipt");
    expect(slips).toHaveLength(1);
    game.sameToMe(slips[0]!.word.meant);
    expect(game.get().slips).toEqual([]);
    expect(notSure(game.get())).toHaveLength(2);
  });
});

describe("a computer with no microphone", () => {
  it("plays the whole ride with a recording in the place of the voice", async () => {
    const { game, until, turn } = await ride("win", { record: () => Promise.reject(new MicError("nomic")) });
    game.talk();
    await until((s) => s.trouble?.code === "nomic");
    game.withoutMic();
    expect(game.get()).toMatchObject({ screen: "street", mode: "yours", trouble: null });
    await game.useFile(new Blob(["mine"]));
    await until((s) => s.screen === "receipt");
    expect(await turn.mock.calls[0]![0].audio.text()).toBe("file");
  });

  it("says so when the file is not a sound, and the line can be tried again", async () => {
    const { game, turn } = await ride("ok", { clipOf: () => Promise.reject(new Error("not audio")) });
    game.withoutMic();
    await game.useFile(new Blob(["a letter"]));
    expect(game.get()).toMatchObject({ badFile: true, mode: "yours", mic: "off", trouble: null });
    expect(turn).not.toHaveBeenCalled();
  });
});
