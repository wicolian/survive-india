import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A microphone whose start hangs where the test wants it to. */
function phone() {
  const tracks: { live: boolean; stop(): void; addEventListener(): void }[] = [];
  const stream = () => {
    const track = { live: true, stop() { this.live = false; }, addEventListener() {} };
    tracks.push(track);
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  };
  let give: (s: unknown) => void = () => {};
  const node = { connect: () => node, disconnect() {}, gain: { value: 1 } };
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => new Promise((yes) => (give = yes)) } });
  vi.stubGlobal("fetch", async () => new Response());
  vi.stubGlobal("AudioContext", class {
    sampleRate = 16_000;
    destination = node;
    resume = () => new Promise(() => {}); // iOS after a call: it never comes back
    createMediaStreamSource = () => node;
    createGain = () => node;
    close = async () => {};
  });
  return { tracks, give: () => give(stream()), live: () => tracks.filter((t) => t.live).length };
}

let createRecorder: typeof import("./recorder").createRecorder;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  ({ createRecorder } = await import("./recorder"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
/** What came of it, or "still waiting". */
const after = (ms: number, line: Promise<unknown>) => {
  let how = "still waiting";
  line.then(() => (how = "clip"), (e: Error & { problem?: string }) => (how = e.problem ?? e.name));
  return vi.advanceTimersByTimeAsync(ms).then(() => how);
};

describe("a microphone that does not start", () => {
  it("is off as soon as the player leaves, also in the middle of the start", async () => {
    const { give, live } = phone(), mic = createRecorder();
    const line = mic.record();
    give();
    await vi.advanceTimersByTimeAsync(1);
    expect(live()).toBe(1);
    mic.cancel();
    expect(live()).toBe(0);
    expect(await after(1, line)).toBe("AbortError");
  });

  it("is closed when it opens after the player left", async () => {
    const { give, tracks, live } = phone(), mic = createRecorder();
    const line = mic.record();
    mic.cancel();
    expect(await after(1, line)).toBe("AbortError");
    give();
    await vi.advanceTimersByTimeAsync(1);
    expect([tracks.length, live()]).toEqual([1, 0]);
  });

  it("gives up after some time, and says so", async () => {
    const { give, live } = phone();
    const line = createRecorder().record();
    give();
    expect(await after(30_000, line)).toBe("micbusy");
    expect(live()).toBe(0);
    // And when the browser never answers the question at all.
    expect(await after(90_000, createRecorder().record())).toBe("micbusy");
  });
});

/** A microphone that works. Every question of the browser is answered by the test. */
function goodPhone() {
  phone();
  const asked: { give(): void; refuse(): void }[] = [];
  const tracks: { live: boolean }[] = [];
  const mics: { connect(): unknown; onaudioprocess(e: unknown): void }[] = [];
  const node = { connect: () => node, disconnect() {}, gain: { value: 1 } };
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => new Promise((yes, no) => asked.push({
    give() {
      const track = { live: true, stop() { this.live = false; }, addEventListener() {} };
      tracks.push(track);
      yes({ getTracks: () => [track], getAudioTracks: () => [track] });
    },
    refuse: () => no(new DOMException("no", "NotAllowedError")),
  })) } });
  vi.stubGlobal("AudioContext", class {
    sampleRate = 16_000;
    destination = node;
    resume = async () => {};
    createMediaStreamSource = () => node;
    createGain = () => node;
    createScriptProcessor = () => mics[mics.push({ connect: () => node, onaudioprocess() {} }) - 1];
    close = async () => {};
  });
  /** One second of a voice. */
  const talk = async () => {
    await vi.advanceTimersByTimeAsync(1);
    for (let i = 0; i < 8; i++) mics.at(-1)?.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(2048).map((_, n) => (n % 40 < 20 ? 0.3 : -0.3)) } });
  };
  return { asked, talk, live: () => tracks.filter((t) => t.live).length };
}

describe("the question of the browser", () => {
  it("can come again, and a slow second answer still gives the line", async () => {
    const { asked, talk, live } = goodPhone(), mic = createRecorder();
    for (const slow of [1700, 11_500]) {
      const line = mic.record();
      expect(await after(slow, line)).toBe("still waiting");
      asked.at(-1)!.give();
      await talk();
      mic.finish();
      expect((await line).seconds).toBeGreaterThan(0.9);
      expect(live()).toBe(0);
    }
  });

  it("is never open twice for a page that joins it", async () => {
    const { askMic } = await import("./recorder");
    const { asked, talk, live } = goodPhone(), mic = createRecorder({ join: true });
    // The player leaves while it is open, and comes back.
    void askMic(true);
    const back = askMic(true);
    expect(asked.length).toBe(1);
    asked[0]!.give();
    await back;
    expect(live()).toBe(0);
    // The same in the middle of a line. The new line has its own microphone, and the old one is closed.
    const left = mic.record(), line = mic.record();
    expect(await after(1, left)).toBe("AbortError");
    expect(asked.length).toBe(2);
    asked[1]!.give();
    await vi.advanceTimersByTimeAsync(1);
    expect([asked.length, live()]).toEqual([3, 0]);
    asked[2]!.give();
    await talk();
    mic.finish();
    expect((await line).spoke).toBe(true);
    // A no counts for everybody who waits.
    void mic.record().catch(() => {});
    const again = askMic(true);
    asked[3]!.refuse();
    expect(await after(1, again)).toBe("denied");
    expect(asked.length).toBe(4);
  });
});
