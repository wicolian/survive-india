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
