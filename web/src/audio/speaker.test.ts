import { afterEach, describe, expect, it, vi } from "vitest";
import { createSpeaker } from "./speaker";

afterEach(() => vi.unstubAllGlobals());

/** A speaker on a fake sound element. `ready` lets a file arrive, and `now` is the file that sounds. */
function phone() {
  const files = new Map<string, () => void>();
  let made = 0;
  vi.stubGlobal("fetch", (src: string) => new Promise((ok) => files.set(src, () => ok({ ok: true, blob: async () => Object.assign(new Blob(["x"]), { src }) }))));
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (b as Blob & { src?: string }).src ?? `blob ${++made}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const el = {
    src: "", paused: true, currentTime: 0, onended: null as (() => void) | null,
    setAttribute() {}, removeAttribute() {},
    async play() { this.paused = false; },
    pause() { this.paused = true; },
  };
  const speaker = createSpeaker(() => undefined, el as unknown as HTMLAudioElement);
  const ready = async (src: string) => {
    await vi.waitFor(() => expect(files.has(src)).toBe(true));
    files.get(src)!();
    await new Promise((r) => setTimeout(r, 5));
  };
  return { speaker, el, ready, now: () => (el.paused ? null : el.src) };
}

describe("the hum under the wait for his voice", () => {
  it("sounds until the voice is there, and then the voice starts at once", async () => {
    const { speaker, ready, now, el } = phone();
    void speaker.hum!("/hmm");
    await ready("/hmm");
    const said = speaker.play("/voice");
    expect(now()).toBe("/hmm");
    await ready("/voice");
    expect(now()).toBe("/voice");
    el.onended!();
    expect(await said).toBe("played");
  });

  it("stays silent when it comes later than the voice, and the next wait has one again", async () => {
    const { speaker, ready, now, el } = phone();
    void speaker.hum!("/hmm");
    const said = speaker.play("/voice");
    await ready("/voice");
    await ready("/hmm");
    void speaker.hum!("/hmm");
    await new Promise((r) => setTimeout(r, 5));
    expect(now()).toBe("/voice");
    el.onended!();
    await said;
    await speaker.hum!("/hmm");
    expect(now()).toBe("/hmm");
  });

  it("stops with a hush, and a hush does not stop his voice", async () => {
    const { speaker, ready, now } = phone();
    void speaker.hum!("/hmm");
    await ready("/hmm");
    speaker.hush!();
    expect(now()).toBeNull();
    void speaker.play("/voice");
    await ready("/voice");
    speaker.hush!();
    expect(now()).toBe("/voice");
    speaker.stop();
    await vi.waitFor(() => expect(now()).toBeNull());
  });
});
