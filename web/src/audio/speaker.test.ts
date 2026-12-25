import { expect, it, vi } from "vitest";
import { createSpeaker } from "./speaker";

it("plays a slow hint at the requested speed, a reply at normal speed, and the kept hint slowly again", async () => {
  const heard: number[] = [];
  class Audio {
    playbackRate = 1;
    paused = true;
    onended?: () => void;
    setAttribute() {}
    pause() {}
    async play() {
      heard.push(this.playbackRate);
      this.onended?.();
    }
  }
  vi.stubGlobal("Audio", Audio);
  vi.stubGlobal("fetch", async (src: string) =>
    new Response("clip", { headers: src.endsWith("/hint") ? { "x-playback-rate": "0.7" } : {} }),
  );
  try {
    const speaker = createSpeaker();
    for (const line of ["hint", "reply", "hint"]) {
      expect(await speaker.play(`/api/audio/${line}`)).toBe("played");
    }
    expect(heard).toEqual([0.7, 1, 0.7]);
  } finally {
    vi.unstubAllGlobals();
  }
});
