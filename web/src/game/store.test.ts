import { describe, expect, it, vi } from "vitest";
import { MicError, type Clip, type Recorder } from "../audio/recorder";
import { encodeWav } from "../audio/wav";
import type { EarReport, EarWord, TurnOut } from "../contract";
import { canMishear } from "../ear/doubt";
import { mockTransport } from "../net/mock";
import { NetError, type Transport } from "../net/transport";
import { createGame, cuesOf, freshOffer, gapAt, hidden, heUnderstood, nextBack, notSure, openWords, recalls, spokenLines, understoodLines, wordsBack, type Deps, type State } from "./store";
import type { Feel } from "./tone";

const clip = (spoke = true): Clip => ({ wav: new Blob(["line"]), seconds: 2, spoke });

/** The real store on the canned street. Only the hardware is fake. */
async function ride(say: string, over: { net?: Partial<Transport>; clips?: Clip[]; query?: string; record?: Recorder["record"]; clipOf?: Deps["clipOf"]; play?: Deps["speaker"]["play"]; wait?: Deps["wait"]; mishears?: true; kept?: Record<string, unknown>; tab?: { ride: string }; stay?: true; mic?: { save(): void; load(): boolean } } = {}) {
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
      speaker: { unlock() {}, stop() {}, play: over.play ?? (async () => "played") },
      wait: over.wait ?? (() => new Promise((r) => setTimeout(r, 0))),
      onLevel() {},
      onMouth() {},
      onStreet: (feel) => void did.push(feel),
      buzz: (kind) => void buzzed.push(kind),
      loadUi: async () => {},
      save: (k, v) => void (saved[k] = v),
      load: <T,>(key: string) => (over.kept?.[key] ?? null) as T | null,
      ...(over.mic && { micWorks: over.mic }),
      ...(over.tab && { ride: { save: (r: unknown) => void (over.tab!.ride = JSON.stringify(r)), load: () => JSON.parse(over.tab!.ride) } }),
      clipOf: over.clipOf ?? (async () => ({ wav: new Blob(["file"]), seconds: 2, spoke: true })),
    },
    "en-IN",
  );
  const until = (ok: (s: State) => boolean) => vi.waitFor(() => (expect(ok(game.get())).toBe(true), game.get()));
  await game.loadScenes();
  if (over.stay) return { game, until, turn, record, saved, did, buzzed };
  if (over.mishears) game.pick(game.get().scenes!.find(canMishear)!);
  game.board();
  await until((s) => s.mode === "yours");
  return { game, until, turn, record, saved, did, buzzed };
}

describe("a ride that a reload cut", () => {
  it("offers the ride again only when the player returns to its scene", async () => {
    const tab = { ride: "null" };
    const before = await ride("ok", { tab });
    before.game.talk();
    await before.until((s) => s.turn?.turn === 1 && s.mode === "yours");

    const { game } = await ride("ok", { tab, stay: true, kept: { scene: "chennai-auto" } });
    const pick = (id: string) => game.pick(game.get().scenes!.find((s) => s.id === id)!);
    expect(game.get().left).toBeNull();
    pick("bengaluru-auto");
    expect(game.get().left?.scene).toBe("bengaluru-auto");
    pick("chennai-auto");
    expect(game.get().left).toBeNull();
    await game.takeUp();
    expect(game.get().screen).toBe("start");
    pick("bengaluru-auto");
    await game.takeUp();
    expect(game.get().turn?.turn).toBe(1);
  });

  it("goes on at the same price, with the same ride on the server", async () => {
    const tab = { ride: "null" };
    const before = await ride("ok", { tab });
    before.game.talk();
    const { turn } = await before.until((s) => s.turn?.turn === 1 && s.mode === "yours");

    const after = await ride("ok", { tab, stay: true });
    expect(after.game.get().left).not.toBeNull();
    void after.game.takeUp();
    const back = await after.until((s) => s.mode === "yours");
    expect(back).toMatchObject({ screen: "street", turn: { turn: 1, money: turn!.money } });
    after.game.talk();
    await vi.waitFor(() => expect(after.turn.mock.calls[0]?.[0].session).toBe(turn!.session));
  });

  it("does not say that no word slipped, when one did before the reload", async () => {
    const tab = { ride: "null" };
    const before = await ride("slip,ok", { tab });
    before.game.talk();
    await before.until((s) => s.mode === "review");
    before.game.carryOn();

    const after = await ride("ok", { tab, stay: true });
    void after.game.takeUp();
    expect((await after.until((s) => s.mode === "yours")).slipLost).toBe(true);
  });
});

describe("the ride link of the front page", () => {
  const tab = (heard: boolean) => ({ save: () => void (heard = true), load: () => heard });

  it("goes straight to the driver when the microphone worked in this visit", async () => {
    const { game, until, record } = await ride("ok", { stay: true, mic: tab(true) });
    game.comeIn();
    expect(game.get().screen).toBe("street");
    await until((s) => s.mode === "yours");
    expect(record).not.toHaveBeenCalled();
  });

  it("tests a new microphone first, in a tap, and never again in this visit", async () => {
    const mic = tab(false);
    const { game, until, record } = await ride("ok", { stay: true, mic });
    game.comeIn();
    expect(game.get().screen).toBe("mic");
    expect(record).not.toHaveBeenCalled();
    game.talk();
    await until((s) => s.screen === "street" && s.mode === "yours");
    const next = await ride("ok", { stay: true, mic });
    next.game.go();
    expect(next.game.get().screen).toBe("street");
  });

  it("offers a ride that was left in the middle before it starts another one", async () => {
    const left = { ride: "null" };
    const before = await ride("ok", { tab: left });
    before.game.talk();
    await before.until((s) => s.turn?.turn === 1 && s.mode === "yours");
    const { game } = await ride("ok", { tab: left, stay: true, mic: tab(true) });
    game.comeIn();
    expect(game.get()).toMatchObject({ screen: "start", left: { scene: "bengaluru-auto" } });
  });
});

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

describe("a line that is sent at the first pause", () => {
  const half = clip(), whole = clip();
  const said = (goesOn: boolean) => async (o?: Parameters<Recorder["record"]>[0]) => {
    o?.onOpen?.();
    o?.onPause?.(Promise.resolve(half));
    await new Promise((r) => setTimeout(r, 5));
    if (goesOn) o?.onMore?.();
    return whole;
  };

  it("is answered from there when it was the whole line, and is sent only once", async () => {
    const { game, until, turn } = await ride("ok", { record: said(false) });
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(turn.mock.calls.map(([a]) => [a.audio === half.wav, a.at])).toEqual([[true, 0]]);
  });

  it("is taken back when the player goes on, and he answers the whole line as the same turn", async () => {
    const street = mockTransport(new URLSearchParams("ms=0&say=ok"));
    const slow: Transport["turn"] = (a, signal) =>
      a.audio === half.wav ? new Promise((_, no) => signal?.addEventListener("abort", () => no(signal.reason))) : street.turn(a, signal);
    const { game, until, turn } = await ride("ok", { record: said(true), net: { ...street, turn: slow } });
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(turn.mock.calls.map(([a, signal]) => [a.audio === whole.wav, a.at, signal?.aborted])).toEqual([[false, 0, true], [true, 0, false]]);
  });

  it("goes the normal way when the early one did not get through", async () => {
    const { game, until, turn } = await ride("offline,ok", { record: said(false) });
    game.talk();
    expect((await until((s) => s.turn?.turn === 1 && s.mode === "yours")).trouble).toBeNull();
    expect(turn.mock.calls[1]?.[0].audio).toBe(whole.wav);
  });
});

it("shows his words when his voice starts, and not before", async () => {
  const hello = vi.fn<Deps["speaker"]["play"]>(async () => "played");
  const { game, until } = await ride("ok", { play: hello, wait: (ms) => new Promise((r) => ms < 2000 && setTimeout(r, 0)) });
  let start = () => {};
  hello.mockImplementation((_, o) => new Promise(() => (start = () => o?.onStart?.())));
  game.talk();
  await until((s) => s.turn?.turn === 1 && s.playing === "npc");
  expect(game.get().saying).toBeNull();
  start();
  expect(game.get().saying?.id).toBe("npc-1");
});

it("says what he heard in the language of the app when it is there, and never waits for it", async () => {
  let tell = (_: { meaning?: string }) => {};
  const means = vi.fn<Transport["means"]>(() => new Promise((r) => (tell = r)));
  const { game, until } = await ride("odd,ok", { net: { means } });
  game.talk();
  const { turn } = await until((s) => s.turn?.turn === 1 && s.mode === "yours");
  expect(means.mock.calls).toEqual([[{ session: turn!.session, text: turn!.heard!.text }]]);
  expect(game.get().means).toBeNull();
  tell({ meaning: "I want 3 elephants" });
  expect((await until((s) => !!s.means)).means).toEqual({ text: turn!.heard!.text, meaning: "I want 3 elephants" });
  // A line of ours came with its meaning.
  game.talk();
  await until((s) => s.turn?.turn === 2 && s.mode === "yours");
  expect(means).toHaveBeenCalledTimes(1);
});

// Alone, a right word said fast can sound like its neighbour. So one more try decides, and a guess blames nobody.
describe("the word that the player tried on the front page", () => {
  const start = async (word: string, at?: string) => {
    const net = mockTransport(new URLSearchParams("ms=0"));
    const scene = at ?? (await net.scenes("en-IN"))[0]!.id;
    return ride("slip,ok", { kept: { lesson: { scene, word, roman: "" } } });
  };

  it("is in the line that the ride offers first, and once he heard it the easy line is back", async () => {
    const { game, until, saved } = await start("ಅಣ್ಣ");
    const { turn, hint } = game.get();
    expect(hint).toBeGreaterThan(0);
    expect(turn?.say[hint]?.text).toContain("ಅಣ್ಣ");
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    expect(game.get()).toMatchObject({ mode: "yours", hint: 0, lesson: null });
    expect(saved.lesson).toBeNull();
  });

  it("waits under \"Another\" when its line is long and the player has only said hello", async () => {
    const net = mockTransport(new URLSearchParams("ms=0&say=ok"));
    const line = (id: string, text: string) => ({ id, text, roman: id, meaning: id });
    const say = [line("short", "ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಬರ್ತೀರಾ?"), line("other", "ನಾನು ಹೋಗ್ಬೇಕು"), line("long", "ನಮ್ಮ ಹಳ್ಳಿ ಬಸ್ ಮೆಜೆಸ್ಟಿಕ್‌ನಲ್ಲಿ ಇದೆ, ಬೇಗ ಹೋಗೋಣ")];
    const scene = (await net.scenes("en-IN"))[0]!.id;
    const { game, until } = await ride("ok", {
      net: { turn: async (a) => ({ ...(await net.turn(a)), ear: undefined, say }) },
      kept: { lesson: { scene, word: "ಹಳ್ಳಿ", roman: "haLLi" } },
    });
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    const shown = () => game.get().turn!.say[game.get().hint]!.id;
    const seen = [shown()];
    for (let i = 0; i < 3; i++) seen.push((game.nextHint(), shown()));
    expect(seen).toEqual(["short", "long", "other", "short"]);
    expect(game.get().lesson?.word).toBe("ಹಳ್ಳಿ");
  });

  it("never puts the long bid at the end of the list first", async () => {
    const net = mockTransport(new URLSearchParams("ms=0&say=ok"));
    const line = (id: string, text: string) => ({ id, text, roman: id, meaning: id });
    const say = [line("offer", "ನೂರು ಕೊಡ್ತೀನಿ"), line("yes", "ಸರಿ"), line("no", "ಬೇಡ"), line("long", "ನೂರು ರೂಪಾಯಿ, ಹಾಲು ತರಕಾರಿಗೂ ದುಡ್ಡು ಬೇಕು ಅಣ್ಣ")];
    const scene = (await net.scenes("en-IN"))[0]!.id;
    const { game, until } = await ride("ok", {
      net: { turn: async (a) => ({ ...(await net.turn(a)), ear: undefined, say, turn: a.at! + 1 }) },
      kept: { lesson: { scene, word: "ತರಕಾರಿಗೂ", roman: "tarakaariguu" } },
    });
    for (const n of [1, 2, 3]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
      expect(game.get().hint).toBe(0);
    }
  });

  it("changes nothing on another street, or when no line has it", async () => {
    expect((await start("ಅಣ್ಣ", "another-street")).game.get()).toMatchObject({ hint: 0, lesson: null });
    expect((await start("ಎತ್ತು")).game.get().hint).toBe(0);
  });
});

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

  it("goes with its tiles when the player says something new, and he answers that", async () => {
    const street = mockTransport(new URLSearchParams("ms=0&say=ask,win&drill=unsure"));
    const heard = { text: "ಅಣ್ಣ, ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಹೋಗಬೇಕು", roman: "aNNa, mejesTikge hoogabeeku" };
    const drill: Transport["drill"] = async (...a) => {
      const out = await street.drill(...a);
      return { ...out, turn: { ...out.turn!, heard } };
    };
    const { game, until } = await asked({ net: { ...street, drill } });
    const tiles: boolean[] = [];
    game.watch(() => void (game.get().mode === "npc" && tiles.push(!!game.get().ear)));
    game.talk();
    const s = await until((s) => s.mode === "yours");
    expect(tiles).toContain(false);
    expect(tiles).not.toContain(true);
    expect(s).toMatchObject({ prop: null, slips: [], turn: { heard } });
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

describe("the word that slipped, in a new sentence after the ride", () => {
  /** A ride with one red word that the player passed by, up to the open step. */
  async function opened(fresh: string, over: Parameters<typeof ride>[1] = {}) {
    const on = await ride("slip,win", { ...over, query: `fresh=${fresh}` });
    on.game.talk();
    await on.until((s) => s.mode === "review");
    on.game.carryOn();
    on.game.talk();
    await on.until((s) => s.screen === "receipt");
    on.game.openFresh();
    expect(on.game.get().fresh).toMatchObject({ open: true, line: { meaning: "This village is very small" } });
    return on;
  }

  it("shows the near word again as a try, and a right word fixes the slip and is kept", async () => {
    const { game, until, saved } = await opened("slip,ok");
    void game.talkFresh();
    const near = await until((s) => s.fresh?.tries === 1 && s.mic === "off");
    expect(near.fresh).toMatchObject({ end: "near", near: { word: { heardRoman: "halli" } } });
    expect(near.slips[0]?.fixed).toBe(false);
    expect(saved.sounds).toBeUndefined();

    void game.talkFresh();
    const right = await until((s) => s.fresh?.end === "right" && s.mic === "off");
    expect(right.fresh).toMatchObject({ near: undefined, now: { span: [expect.any(Number), expect.any(Number)] } });
    expect(right.slips).toMatchObject([{ fixed: true, now: { clip: {} } }]);
    expect(saved.sounds).toMatchObject([{ roman: "haLLi", kind: "retroflex" }]);
    game.closeFresh();
    expect(freshOffer(game.get())).toBeNull();
    expect(game.get().screen).toBe("receipt");
  });

  it("hides the word until the player asks for it or has said something, and silence says nothing", async () => {
    const { game, until } = await opened("slip,ok", { clips: [clip(), clip(), clip(false), clip()] });
    expect(hidden(game.get().fresh!)).toBe(true);
    void game.talkFresh();
    await until((s) => s.quiet);
    expect(hidden(game.get().fresh!)).toBe(true);
    void game.talkFresh();
    await until((s) => s.fresh?.tries === 1 && s.mic === "off");
    expect(hidden(game.get().fresh!)).toBe(false);

    const asked = await opened("ok");
    asked.game.showFresh();
    expect(hidden(asked.game.get().fresh!)).toBe(false);
  });

  it("ends after the tries that one word has, also when the player goes back, and silence is no try", async () => {
    // Two lines in the ride, then silence in the new sentence.
    const { game, until } = await opened("slip,unsure,slip,ok", { clips: [clip(), clip(), clip(false)] });
    void game.talkFresh();
    await until((s) => s.quiet);
    expect(game.get().fresh?.tries).toBe(0);
    for (const [tries, end] of [[1, "near"], [2, "unsure"], [3, "near"]] as const) {
      void game.talkFresh();
      expect((await until((s) => s.fresh?.tries === tries && s.mic === "off")).fresh?.end).toBe(end);
      game.closeFresh();
      game.openFresh();
    }
    await game.talkFresh();
    expect(game.get()).toMatchObject({ mic: "off", fresh: { tries: 3 }, slips: [{ fixed: false }] });
    expect(freshOffer(game.get())).toBeNull();
  });

  it("does not pass the word alone: the sentence has to come too", async () => {
    const { ear } = mockTransport(new URLSearchParams("ms=0"));
    const net: Partial<Transport> = {
      ear: async (a) => {
        const all = await ear(a);
        // What the ear says of "haLLi" alone, for a sentence of three words: its sound stands at the first word too.
        const [first, word, last] = all.words as [EarWord, EarWord, EarWord];
        return { ...all, words: [{ ...first, verdict: "unsure", heard: word.heard }, word, { ...last, verdict: "missing", heard: "" }] };
      },
    };
    const { game, until } = await opened("ok", { net });
    void game.talkFresh();
    const { fresh, slips } = await until((s) => s.fresh?.tries === 1 && s.mic === "off");
    expect(fresh?.end).toBe("part");
    expect(slips[0]?.fixed).toBe(false);
  });

  it("blames nobody where the ear can be wrong, and still offers a word that was only wrong alone", async () => {
    const { game, until, buzzed } = await ride("ask,win", { mishears: true, query: "drill=ok&fresh=slip" });
    game.talk();
    await until((s) => s.mode === "review");
    game.talk();
    await until((s) => s.mode === "yours" && s.cleared.length === 1);
    game.talk();
    await until((s) => s.screen === "receipt");
    game.openFresh();
    buzzed.length = 0;
    void game.talkFresh();
    const { fresh, slips } = await until((s) => s.fresh?.tries === 1 && s.mic === "off");
    expect(fresh).toMatchObject({ end: "unsure", near: undefined });
    expect(slips).toEqual([]);
    expect(buzzed).not.toContain("slip");
  });

  it("offers nothing for a word that has no sentence", async () => {
    const { game, until } = await ride("ok,slip,win");
    game.talk();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    expect(end.slips).toHaveLength(1);
    expect(freshOffer(end)).toBeNull();
  });

  it("offers a word that nobody could tell in the line of the ride, and a clear try takes it off the end card with no slip", async () => {
    const { game, until, saved, buzzed } = await ride("unsure,win");
    game.talk();
    const after = await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(notSure(after).map((w) => w.roman)).toEqual(["haLLi"]);
    game.talk();
    await until((s) => s.screen === "receipt");
    game.openFresh();
    const { fresh } = game.get();
    expect(fresh?.line.meaning).toBe("My village is very far");
    expect(hidden(fresh!)).toBe(false);
    void game.talkFresh();
    const end = await until((s) => s.fresh?.end === "right" && s.mic === "off");
    expect(notSure(end)).toEqual([]);
    expect(end.slips).toEqual([]);
    expect(buzzed).not.toContain("slip");
    expect(saved.sounds).toBeUndefined();
    expect(freshOffer(end)).toBeNull();
  });

  it("goes on with a recording when the microphone is off, and the ride is still there", async () => {
    let lines = 0;
    const { game, until } = await opened("ok", {
      record: async () => {
        if (lines++ < 2) return clip();
        throw new MicError("denied");
      },
    });
    void game.talkFresh();
    await until((s) => s.trouble?.code === "denied");
    game.withoutMic();
    expect(game.get()).toMatchObject({ screen: "receipt", byFile: true, trouble: null, fresh: { open: true } });
    void game.useFile(new Blob(["file"]));
    await until((s) => s.fresh?.end === "right");
  });
});

it("brings back a slip and an uncertain word on the next ride in this scene", async () => {
  const net = mockTransport(new URLSearchParams("ms=0"));
  const start = vi.fn<Transport["start"]>(async (ask) => {
    const first = await net.start(ask);
    if (!ask.recentDays) return first;
    return { ...first, day: "rain", say: first.say.toReversed() };
  });
  const { game, until } = await ride("both,win", { net: { start } });
  expect(start.mock.calls[0]![0].recentDays).toBeUndefined();
  game.talk();
  await until((s) => s.mode === "review");
  game.carryOn();
  game.talk();
  await until((s) => s.screen === "receipt");
  game.board();
  const replay = await until((s) => s.mode === "yours");
  expect(start.mock.calls[1]![0]).toMatchObject({ recentDays: [], practice: ["ಹಳ್ಳಿ", "ನನ್ನ"] });
  expect(replay.lesson).toMatchObject({ roman: "haLLi", returning: true });
  expect(replay.turn!.say[replay.hint]!.text).toContain("ಹಳ್ಳಿ");
  game.pick(replay.scenes!.find((s) => s.id === "chennai-auto")!);
  game.board();
  await until((s) => s.mode === "yours");
  expect(start.mock.calls[2]![0].recentDays).toBeUndefined();
});

describe("what stays of a line", () => {
  it("is there in the player's next turn, with the word that slipped, and goes when he answered something else", async () => {
    const { game, until } = await ride("slip,polite", { query: "drill=slip" });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    expect(game.get().said?.report.words.find((w) => w.verdict === "slip")?.heardRoman).toBe("halli");
    game.talk();
    await until((s) => s.turn?.tone === "polite" && s.mode === "yours");
    expect(game.get().said).toBeNull();
  });

  it("has the new word in what he heard after the player fixed it, and the price that he named beside the new one", async () => {
    const { game, until } = await ride("ok,ok,slip");
    for (const n of [1, 2]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    game.talk();
    const old = await until((s) => s.mode === "review");
    const { wrong } = old.turn!.heard!;
    game.talk();
    const { turn, quoted } = await until((s) => s.ear?.fixed.length === 1 && s.mic === "off");
    expect(turn!.heard!.wrong).toBeUndefined();
    expect(turn!.heard!.roman).not.toContain(wrong!.roman);
    expect(turn!.heard!.roman).toContain(old.ear!.report.words[old.ear!.open]!.meantRoman);
    expect(quoted).toBe(old.turn!.money.asked);
    expect(turn!.money.asked).toBeLessThan(quoted);
  });
});

describe("a word that the player finds alone", () => {
  it("counts as remembered when it is right with the gap still there, and is not asked again in this ride", async () => {
    const { game, until } = await ride("ok", { query: "back" });
    const { turn, hint, seen } = game.get();
    expect(recalls(turn!.say[hint]!, seen)).toBe(true);
    game.talk();
    const after = await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(after.said?.remembered).toBe("haLLi");
    expect(recalls(turn!.say[hint]!, after.seen)).toBe(false);
  });

  it("is not remembered when the player looked at it first", async () => {
    const { game, until } = await ride("ok", { query: "back" });
    game.showRecall();
    game.talk();
    const { said } = await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    expect(said).not.toBeNull();
    expect(said?.remembered).toBeUndefined();
  });

  it("has no gap when the two scripts do not have the same words, because it would stand at the wrong one", () => {
    const line = { id: "x", text: "ನನ್ನ ಹಳ್ಳಿ ದೂರ", meaning: "", recall: "ಹಳ್ಳಿ" };
    expect(gapAt({ ...line, roman: "nanna haLLi doora" })).toBe(1);
    expect(gapAt({ ...line, roman: "nannahaLLi doora" })).toBe(-1);
  });
});

describe("a first ride that asks for its own words", () => {
  /** Talks until the line with a gap is on the screen. */
  const toGap = async (say: string, over: Parameters<typeof ride>[1] = {}) => {
    const street = await ride(say, { query: "remember", ...over });
    for (const n of [1, 2, 3]) {
      street.game.talk();
      await street.until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    const { turn, hint, seen } = street.game.get();
    expect(recalls(turn!.say[hint]!, seen)).toBe(true);
    return street;
  };
  const back = (s: State) => wordsBack(s).map((w) => [w.roman, w.right]);

  it("hides a word that was seen in this ride, and counts it when the player finds it", async () => {
    const { game, until } = await toGap("ok,ok,ok,win");
    game.nextSound();
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    expect(back(end)).toEqual([["koDteeni", true]]);
    expect(wordsBack(end).some((w) => w.missed)).toBe(false);
  });

  it.each([
    ["heard the line", (game: ReturnType<typeof createGame>) => game.listenTo("hint")],
    ["got all sounds but one", (game: ReturnType<typeof createGame>) => (game.nextSound(), game.nextSound())],
    ["got the word", (game: ReturnType<typeof createGame>) => (game.nextSound(), game.nextSound(), game.nextSound())],
  ])("counts nothing when the player %s first", async (_, help) => {
    const { game, until } = await toGap("ok,ok,ok,win");
    await help(game);
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    expect(back(end)).toEqual([]);
  });

  it("counts a hidden word that was not right as one still to win, and a word that slipped and was right later as won", async () => {
    const { game, until } = await ride("slip,ok,ok,missing,win", { query: "remember" });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    game.pickHint(1);
    for (const n of [2, 3]) {
      if (n === 3) game.pickHint(1); // The village line again, and right this time.
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    expect(back(game.get())).toEqual([["haLLi", true]]);
    expect(wordsBack(game.get())[0]!.missed).toBe(true);
    game.talk();
    await until((s) => s.mode === "review" || (s.turn?.turn === 4 && s.mode === "yours"));
    if (game.get().mode === "review") game.carryOn();
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    expect(back(end)).toContainEqual(["haLLi", true]);
  });

  it("keeps the count over a reload", async () => {
    const tab = { ride: "null" };
    const { game, until } = await ride("slip,ok", { tab, query: "remember" });
    game.talk();
    await until((s) => s.mode === "review");
    game.talk();
    await until((s) => s.ear?.fixed.length === 1 && s.mic === "off");
    game.carryOn();
    const later = await ride("ok", { tab, stay: true });
    await later.game.takeUp();
    expect(back(later.game.get())).toEqual([["haLLi", true]]);
  });

  it("gives one more sound for each tap, and never the whole word", () => {
    const cues = (roman: string) => cuesOf({ id: "x", text: "ಪದ", roman, meaning: "", recall: "ಪದ" });
    expect(cues("koDtiini")).toEqual(["k", "ko", "koDtii"]);
    expect(cues("bartiiraa?")).toEqual(["b", "ba", "bartii"]);
    expect(cues("aNNa")).toEqual(["a"]);
    expect(cues("aapish")).toEqual(["aa"]);
  });
});

describe("the best line of a ride", () => {
  it("is the longest one with every word right", async () => {
    const { game, until } = await ride("slip,ok,ok,win", { query: "drill=slip" });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    expect(game.get().best).toBeNull();
    for (const n of [2, 3]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    game.talk();
    const { best } = await until((s) => s.screen === "receipt");
    expect(best?.meaning).toBe("I will give 150 rupees");
  });

  it.each([
    ["one that came before it", "one fifty koDteeni", ""],
    ["one that comes after it", "", "one fifty koDteeni"],
  ])("has the price in the words of the street and not in English, over %s", async (_, first, second) => {
    const net = mockTransport(new URLSearchParams("ms=0&say=ok"));
    const { game, until } = await ride("", { net: { async turn(...args) {
      const out = await net.turn(...args);
      const roman = out.turn === 2 ? first : out.turn === 3 ? second : "";
      // The English one takes more off the price, so without the rule it would win.
      if (out.turn === (first ? 3 : 4)) out.money.asked = 100;
      return roman ? { ...out, say: out.say.map((l, i) => (i ? l : { ...l, roman })) } : out;
    } } });
    for (const n of [1, 2, 3, 4]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    expect(game.get().best?.meaning).toBe("I will give 150 rupees");
    expect(game.get().best?.roman).toMatch(/^noora/);
  });

  it("is never one that a computer voice said, or one with a word that nobody could tell", async () => {
    const { game, until } = await ride("ok,unsure", { play: async () => "played" });
    void game.voiceLine();
    await until((s) => s.turn?.turn === 1 && s.mode === "yours");
    game.talk();
    await until((s) => s.turn?.turn === 2 && s.mode === "yours");
    expect(game.get().best).toBeNull();
  });
});

describe("what the player can replay on the receipt", () => {
  it("plays the shorter line that cut the fare most, even after later offers", async () => {
    const net = mockTransport(new URLSearchParams("ms=0&say=ok,ok,ok,win"));
    const heard = vi.fn<Deps["speaker"]["play"]>(async () => "played");
    const winning = { ...clip(), live: true as const };
    const { game, until } = await ride("", {
      net: { async turn(...args) {
        const turn = await net.turn(...args);
        if (turn.turn === 1) turn.money.asked = 410;
        return turn;
      } },
      clips: [clip(), winning, clip(), clip()],
      play: heard,
    });
    for (const n of [1, 2, 3]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    game.pickHint(1);
    game.talk();
    const result = await until((s) => s.screen === "receipt");
    expect(result.best?.meaning).toBe("I need to go to Majestic from here");
    await game.playBest();
    expect(heard.mock.calls.at(-1)?.[0]).toBe(winning.wav);
  });
});

it("keeps one copy of each clear microphone line over rides, excluding uncertain and supplied voices", async () => {
  const spoken = { ...clip(), live: true as const };
  const first = await ride("ok,unsure,ok,win", { clips: [spoken, spoken, spoken, clip()] });
  for (const n of [1, 2, 3]) {
    if (n === 3) first.game.pickHint(1); // The village line again.
    first.game.talk();
    await first.until((s) => s.turn?.turn === n && s.mode === "yours");
  }
  first.game.talk();
  const receipt = await first.until((s) => s.screen === "receipt");
  expect(receipt.understood.map((l) => l.meaning)).toEqual(["My village is very far"]);
  const next = await ride("win", { clips: [spoken], kept: first.saved });
  next.game.pickHint(1);
  next.game.talk();
  const end = await next.until((s) => s.screen === "receipt");
  expect(end.understood.map((l) => l.meaning)).toEqual(["Hello, brother", "My village is very far"]);
});

it("offers the whole line after an unsure retry without bargaining again, then lets the player carry on", async () => {
  const net = mockTransport(new URLSearchParams("ms=0&say=ok"));
  const check = vi.fn<Transport["ear"]>(net.ear);
  const { game, until, turn } = await ride("slip", { query: "drill=unsure", net: { ear: check } });
  game.talk();
  const first = await until((s) => s.mode === "review");
  game.talk();
  await until((s) => s.ear?.tries === 1);
  await game.retryPhrase();
  expect(check.mock.calls[0]?.[0].text).toBe(first.ear?.report.meant);
  expect(game.get().ear?.phrase?.end).toBe("right");
  expect(game.get().turn?.money).toEqual(first.turn?.money);
  expect(turn).toHaveBeenCalledTimes(1);
  game.carryOn();
  expect(game.get().mode).toBe("yours");
});

describe("what the receipt says of the lines and of the word that changed", () => {
  const live = () => ({ ...clip(), live: true as const });

  it("lists every line that got \"he understood you\", the one that closed the deal first, and no file", async () => {
    const { game, until } = await ride("ok,unsure,ok,win", { clips: [live(), live(), clip(), live()] });
    for (const n of [1, 2, 3]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    game.pickHint(1);
    game.talk();
    const end = await until((s) => s.screen === "receipt");
    // The third line is a file: it can be anybody.
    expect(understoodLines(end).map((l) => l.meaning)).toEqual(["Okay, let us go", "I need to go to Majestic from here", "My village is very far"]);
  });

  it("gives no tick and no line when he still asks for the price", () => {
    const words = [{ meant: "ನೂರ", heard: "ನೂರ", verdict: "ok" }, { meant: "ಕೊಡ್ತೀನಿ", heard: "ಕೊಡ್ತೀನಿ", verdict: "unsure" }] as EarWord[];
    const report = { lang: "kn-IN", words } as EarReport, turn = { heard: { text: "", roman: "" }, mood: "idle" } as const;
    expect(heUnderstood(report, turn)).toBe("unsure");
    expect(heUnderstood(report, { ...turn, askPrice: true })).toBeNull();
  });

  it("puts the word that slipped next to the later line that had it right, also after it was fixed alone", async () => {
    const { game, until } = await ride("slip,ok,ok", { clips: [live(), live(), live(), live()] });
    game.talk();
    await until((s) => s.mode === "review");
    game.talk();
    const alone = await until((s) => s.ear?.fixed.length === 1 && s.mic === "off");
    expect(alone.slips[0]?.now?.line).toBeUndefined();
    game.carryOn();
    game.talk();
    await until((s) => s.turn?.turn === 2 && s.mode === "yours");
    game.pickHint(1); // The village line again.
    game.talk();
    const { slips } = await until((s) => s.turn?.turn === 3 && s.mode === "yours");
    expect(slips).toMatchObject([{ word: { heardRoman: "halli" }, fixed: true, now: { line: "nanna haLLi tumbaa doora" } }]);
  });

  it("wins no word back with a computer voice", async () => {
    const { game, until } = await ride("slip,ok,ok", { clips: [live(), live()] });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    game.talk();
    await until((s) => s.turn?.turn === 2 && s.mode === "yours");
    game.pickHint(1);
    void game.voiceLine();
    expect((await until((s) => s.turn?.turn === 3 && s.mode === "yours")).slips[0]).toMatchObject({ fixed: false });
  });
});

describe("the list of all lines on the receipt", () => {
  const live = () => ({ ...clip(), live: true as const });
  /** What the player reads of each line: its meaning, and why he did not understand it. */
  const list = (s: State) => spokenLines(s).map(({ line, understood, heard, unclear }) => [line.meaning, understood || (heard ?? unclear)]);

  it("has every line of the ride in the order of the ride, with what he heard in place of the ones he did not understand", async () => {
    const tab = { ride: "null" };
    const { game, until } = await ride("slip,unsure,odd", { clips: [live(), live(), live()], tab });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    for (const n of [2, 3]) {
      game.talk();
      await until((s) => s.turn?.turn === n && s.mode === "yours");
    }
    const three = [
      ["My village is very far", "nanna halli tumbaa doora"],
      ["I need to go to Majestic from here", true],
      ["I will give 150 rupees", "nanage 3 aane beeku, haaDu heeLu"],
    ];
    expect(list(game.get())).toEqual(three);

    // A reload keeps the lines, and the ride goes on with them.
    const later = await ride("win", { tab, stay: true, clips: [live()] });
    void later.game.takeUp();
    expect(list(await later.until((s) => s.mode === "yours"))).toEqual(three);
    later.game.talk();
    const end = await later.until((s) => s.screen === "receipt");
    expect(list(end).slice(0, 3)).toEqual(three);
    expect(list(end)).toHaveLength(4);
    expect(understoodLines(end)).toHaveLength(2);
  });

  it("names the word that was not clear when he asks about it, and has nothing that a file or a computer said", async () => {
    const { game, until } = await ride("ask,ok,ok", { clips: [live(), clip()] });
    game.talk();
    await until((s) => s.mode === "review");
    game.carryOn();
    await until((s) => s.mode === "yours");
    game.talk();
    await until((s) => s.turn?.turn === 2 && s.mode === "yours");
    void game.voiceLine();
    expect(list(await until((s) => s.turn?.turn === 3 && s.mode === "yours"))).toEqual([["My village is very far", ["haLLi"]]]);
  });

  it("shows the clear lines of earlier rides only when he understood all of this one", async () => {
    const first = await ride("win", { clips: [live()] });
    first.game.talk();
    await first.until((s) => s.screen === "receipt");
    const kept = first.saved;
    const clear = await ride("win", { clips: [live()], kept });
    clear.game.pickHint(1);
    clear.game.talk();
    expect(list(await clear.until((s) => s.screen === "receipt"))).toEqual([["Hello, brother", true], ["My village is very far", true]]);
    const missed = await ride("slip,win", { clips: [live(), live()], kept });
    missed.game.pickHint(1);
    missed.game.talk();
    await missed.until((s) => s.mode === "review");
    missed.game.carryOn();
    missed.game.talk();
    expect(list(await missed.until((s) => s.screen === "receipt")).map(([meaning]) => meaning)).toEqual(["Hello, brother", "I need to go to Majestic from here"]);
  });
});

describe("which word is still open at the end", () => {
  /** "Hello, brother" for each of `tries`, and a last line without that word. In the line at `gap` the player finds "brother" alone. */
  const hello = async (tries: string, gap = -1) => {
    const net = mockTransport(new URLSearchParams(`ms=0&say=${tries},win`)), n = tries.split(",").length;
    const at = { city: "bengaluru", ui: "en-IN" } as const;
    const greet = (await net.start(at)).say.find((l) => l.id === "greet-1")!, deal = { ...greet, id: "yes-1", text: "ಸರಿ ಹೋಗೋಣ", roman: "sari hoogooNa" };
    const only = (out: TurnOut) => ({ ...out, say: [out.turn === n ? deal : { ...greet, ...(gap === out.turn && { recall: "ಅಣ್ಣ" }) }] });
    const street = await ride("", {
      net: { ...net, start: async (a) => only(await net.start(a)), turn: async (...a) => only(await net.turn(...a)) },
      record: async (o) => (o?.onOpen?.(), { ...clip(), live: true }),
    });
    const greeted: (string | undefined)[] = [];
    for (let turn = 1; turn <= n; turn++) {
      street.game.talk();
      const s = await street.until((s) => s.turn?.turn === turn && s.mic === "off" && (s.mode === "yours" || s.mode === "review"));
      greeted.push(s.said?.remembered);
      if (s.mode === "review") street.game.carryOn();
    }
    street.game.talk();
    return { ...street, greeted, end: await street.until((s) => s.screen === "receipt") };
  };
  const says = (s: State) => ({ next: openWords(s).map((w) => w.roman), link: nextBack(s), back: wordsBack(s).map((w) => [w.roman, w.right]) });
  const none = { next: [], link: null, back: [["aNNa", true]] };
  const open = { next: ["aNNa"], link: "aNNa", back: [["aNNa", false]] };

  it("is not the word that was greeted as remembered, when a later line only has it unclear again", async () => {
    const { end, greeted, saved } = await hello("unsure,ok,unsure", 1);
    expect(greeted[1]).toBe("aNNa");
    expect(says(end)).toEqual(none);
    expect(notSure(end)).toEqual([]);
    expect(freshOffer(end)).toBeNull();
    expect(saved["days.bengaluru-auto"]).toMatchObject({ words: [] });
  });

  it.each([
    ["unclear, and right later", "unsure,ok", none],
    ["unclear, and never right", "unsure,unsure", open],
    ["a slip, and right later", "slip,ok", none],
    ["right later, and then a slip again", "slip,ok,slip", open],
    ["right after it was unclear, and then a slip", "unsure,ok,slip", open],
  ])("goes by the last try that was heard: %s", async (_, tries, expected) => {
    expect(says((await hello(tries)).end)).toEqual(expected);
  });

  it("is not a word that was unclear after a slip, once it is right on the receipt", async () => {
    const { game, end, saved } = await hello("slip,unsure");
    expect(says(end)).toEqual(open);
    await game.talkAgain("ಅಣ್ಣ");
    expect(says(game.get())).toEqual(none);
    expect(saved["days.bengaluru-auto"]).toMatchObject({ words: [] });
  });
});
