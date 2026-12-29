import { describe, expect, it } from "vitest";
import { createEndpoint, LINE, PAUSE_MS } from "./endpoint";
import { encodeWav } from "./wav";

describe("the clip that goes to the ear", () => {
  it("is a 16 kHz, 16 bit, one channel WAV of the right length, and loud parts do not wrap", async () => {
    const blob = encodeWav(Float32Array.of(0, 1, -1, 2, -2));
    const v = new DataView(await blob.arrayBuffer());
    const tag = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)));
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(16_000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(10);
    expect(v.byteLength).toBe(54);
    expect([0, 1, 2, 3, 4].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767, -32768]);
  });
});

describe("when the microphone stops by itself", () => {
  const STEP = 20;
  /** Feeds parts of [level, ms] and gives the time at which the line ended, and how. */
  const run = (parts: [level: number, ms: number][]) => {
    const e = createEndpoint(LINE);
    let clock = 0;
    for (const [level, ms] of parts)
      for (let i = 0; i < ms; i += STEP) {
        clock += STEP;
        const state = e.push(level, STEP);
        if (state === "done" || state === "nothing") return { state, clock };
      }
    return { state: e.state, clock };
  };

  it("lets a learner stop for a second between two words", () => {
    expect(run([[0.004, 400], [0.1, 600], [0.004, 1000], [0.1, 500]]).state).toBe("talking");
  });

  it("knows a short rest before it knows the end, and forgets it when the player goes on", () => {
    const e = createEndpoint(LINE);
    const hear = (level: number, ms: number) => { for (let i = 0; i < ms; i += STEP) e.push(level, STEP); return e.resting; };
    expect(hear(0.004, 900)).toBe(0);
    expect(hear(0.1, 600)).toBe(0);
    expect(hear(0.004, 500)).toBeGreaterThanOrEqual(PAUSE_MS);
    expect(e.state).toBe("talking");
    expect(hear(0.1, 200)).toBe(0);
  });

  it("ends soon after the last word", () => {
    const { state, clock } = run([[0.004, 400], [0.1, 600], [0.004, 4000]]);
    expect(state).toBe("done");
    expect(clock).toBeLessThan(2600);
  });

  it("still ends when the street behind the player is loud", () => {
    const { state, clock } = run([[0.03, 1500], [0.2, 800], [0.03, 4000]]);
    expect(state).toBe("done");
    expect(clock).toBeLessThan(4200);
  });

  it("ends when the browser turns the microphone up after the last word, and a click is not a new word", () => {
    // Seen on a Mac on 29 Dec 2026: the room came up to a tenth of the voice, and the page listened for ten seconds after a right line.
    const room: [number, number][] = Array.from({ length: 80 }, (_, i) => [i % 5 ? 0.02 : 0.05, i % 5 ? 80 : 40]);
    const { state, clock } = run([[0.004, 300], [0.3, 1500], ...room]);
    expect(state).toBe("done");
    expect(clock).toBeLessThan(3800);
  });

  it("gives up on silence, and one knock on the phone is not a word", () => {
    expect(run([[0.004, 1000], [0.3, 60], [0.004, 9000]]).state).toBe("nothing");
  });

  it("knows a line that began before the microphone was open, and not a loud street or a good start", () => {
    const early = (parts: [level: number, ms: number][]) => {
      const e = createEndpoint(LINE);
      for (const [level, ms] of parts) for (let i = 0; i < ms; i += STEP) e.push(level, STEP);
      return [e.state, e.early];
    };
    expect(early([[0, 60], [0.1, 700], [0.004, 1400]])).toEqual(["done", true]);
    expect(early([[0.004, 300], [0.1, 700], [0.004, 1400]])).toEqual(["done", false]);
    expect(early([[0.03, 1500], [0.2, 800], [0.03, 2000]])).toEqual(["done", false]);
  });

  it("hears a normal voice on a tablet that stands on a table, where every level is low", () => {
    // Seen on an iPad on 27 Dec 2026: a clear voice, and the page said "Nothing heard" five times.
    expect(run([[0.0008, 700], [0.007, 900], [0.0008, 1500]]).state).toBe("done");
    // Somebody who talks the moment the microphone opens.
    expect(run([[0.007, 900], [0.0008, 6000]]).state).toBe("done");
    // The room alone, a fan that starts, and a knock are still nobody.
    expect(run([[0.0008, 7000]]).state).toBe("nothing");
    expect(run([[0.003, 7000]]).state).toBe("nothing");
    expect(run([[0.0008, 700], [0.007, 60], [0.0008, 6000]]).state).toBe("nothing");
  });

  it("never records past the limit of the server", () => {
    const { state, clock } = run([[0.004, 200], [0.1, 60_000]]);
    expect(state).toBe("done");
    expect(clock).toBeLessThanOrEqual(LINE.maxMs + STEP);
  });
});
