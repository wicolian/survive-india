import { afterEach, describe, expect, it, vi } from "vitest";
import { LINE } from "../audio/endpoint";
import type { Clip, RecordOptions } from "../audio/recorder";
import type { EarReport } from "../contract";
import { createListener, type Hooks, type Used } from "./listen";

const line = { lang: "ta-IN", text: "நூறு ரூபாய் தரேன்", endpoint: LINE };
const clip = (more: Partial<Clip> = {}): Clip => ({ wav: new Blob(["x"]), seconds: 2, spoke: true, voiced: 900, ...more });
const answer = { words: [] } as unknown as EarReport;
const budget = new Error("budget");
const soon = () => new Promise((r) => setTimeout(r, 0));

/** A microphone and an ear that do what the test says, and nothing by themselves. */
function street() {
  const rec = { open: 0, o: {} as RecordOptions, end: (_: Clip) => {}, finished: 0 };
  const mic = {
    record: (o: RecordOptions = {}) => new Promise<Clip>((yes, no) => {
      rec.open++;
      rec.o = o;
      rec.end = yes;
      mic.cancel = () => no(new DOMException("cancelled", "AbortError"));
    }),
    finish: () => void rec.finished++,
    cancel: () => {},
  };
  const posts: { yes: (r: EarReport) => void; no: (e: unknown) => void }[] = [];
  const ear = createListener({ record: (o) => mic.record(o), finish: () => mic.finish(), cancel: () => mic.cancel() },
    () => new Promise((yes, no) => posts.push({ yes, no })), (e) => e === budget);
  const listen = (used: Used = { sent: 0 }, more: Partial<Hooks> = {}) => {
    const out = ear.listen(line, used, { onOpen() {}, onLevel() {}, onChecking() {}, enough: () => true, ...more });
    out.catch(() => {});
    return out;
  };
  const pause = async (more: Partial<Clip> = {}) => { rec.o.onPause!(Promise.resolve(clip(more))); await soon(); };
  const end = async (more: Partial<Clip> = {}) => { rec.end(clip(more)); await soon(); };
  return { ear, rec, posts, listen, pause, end };
}

afterEach(() => vi.useRealTimers());

describe("Who leaves the street is not heard any more", () => {
  it("does not send a line again when the first try fails after the player closed the lesson", async () => {
    const { ear, posts, listen, pause, end } = street();
    const out = listen();
    await pause();
    await end();
    expect(posts).toHaveLength(1);
    ear.stop();
    posts[0]!.no(new Error("the net is gone"));
    await soon();
    expect(posts).toHaveLength(1);
    await expect(out).rejects.toMatchObject({ name: "AbortError" });
  });

  it("does not send what was said up to a pause when the player left before the clip was ready", async () => {
    const { ear, rec, posts, listen } = street();
    listen();
    rec.o.onPause!(new Promise((r) => setTimeout(() => r(clip()), 5)));
    ear.stop();
    await new Promise((r) => setTimeout(r, 15));
    expect(posts).toHaveLength(0);
  });

  it("lets a late answer of an old try not end the next one", async () => {
    const { rec, posts, listen, pause } = street();
    listen();
    await pause();
    listen();
    expect(rec.open).toBe(2);
    posts[0]!.yes(answer);
    await soon();
    expect(rec.finished).toBe(0);
  });
});

describe("What the ear may cost", () => {
  /** The microphone hears the noise of the street, stops for a moment, and hears it again, as often as the page lets it. */
  async function noise(used: Used, { ear, posts, listen, pause, end, rec }: ReturnType<typeof street>, more: Partial<Clip> = {}) {
    for (let tries = 0; ear.may(used) && tries < 20; tries++) {
      listen(used);
      await pause(more);
      rec.o.onMore!();
      await pause(more);
      await end(more);
      posts.at(-1)?.yes(answer);
      await soon();
    }
  }

  it("pays for three listens of one line and fourteen of one street, whatever the noise does", async () => {
    const it = street();
    await noise({ sent: 0 }, it);
    expect(it.posts).toHaveLength(3);
    for (let i = 0; i < 8; i++) await noise({ sent: 0 }, it);
    expect(it.posts).toHaveLength(14);
    await expect(it.listen()).rejects.toThrow();
    expect(it.posts).toHaveLength(14);
  });

  it("pays nothing for silence, a knock, or a line that began before the microphone", async () => {
    for (const [more, says] of [[{ spoke: false }, "silent"], [{ voiced: 120 }, "silent"], [{ early: true, headstrong: true }, "early"]] as const) {
      const { posts, listen, pause, end } = street();
      const out = listen();
      // At the pause nobody knows yet that it began too early. It is only loud from the first moment.
      await pause("headstrong" in more ? { headstrong: true } : more);
      await end(more);
      expect(await out).toBe(says);
      expect(posts).toHaveLength(0);
    }
  });

  it("lets a line that began too early count when the ear hears it whole, and never holds it against the player", async () => {
    for (const [good, says] of [[true, answer], [false, "early"]] as const) {
      const { posts, listen, end } = street();
      const out = listen({ sent: 0 }, { tryEarly: true, enough: () => good });
      await end({ early: true });
      await soon();
      expect(posts).toHaveLength(1);
      posts[0]!.yes(answer);
      expect(await out).toBe(says);
    }
  });

  it("closes the microphone at once when the budget is used up, and does not ask again", async () => {
    const { posts, listen, pause } = street();
    const out = listen();
    await pause();
    posts[0]!.no(budget);
    // The recording did not end by itself. The answer about the budget ends it.
    await expect(out).rejects.toBe(budget);
    expect(posts).toHaveLength(1);
  });

  it("tries a line that got lost once more, and only once", async () => {
    const { posts, listen, pause, end } = street();
    const out = listen();
    await pause();
    await end();
    posts[0]!.no(new Error("lost"));
    await soon();
    expect(posts).toHaveLength(2);
    posts[1]!.no(new Error("lost"));
    await expect(out).rejects.toThrow("lost");
    expect(posts).toHaveLength(2);
  });
});
