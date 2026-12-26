import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

/** WebKit, MediaDevices.cpp: a page that said "playback" gets no microphone, and the error looks like a busy one. */
function iphone() {
  const audioSession = { type: "auto" };
  const track = { stop: vi.fn() };
  vi.stubGlobal("navigator", {
    audioSession,
    mediaDevices: {
      getUserMedia: async () => {
        if (audioSession.type !== "auto" && audioSession.type !== "play-and-record") throw new DOMException("AudioSession category is not compatible with audio capture.", "InvalidStateError");
        return { getTracks: () => [track] };
      },
    },
  });
  vi.stubGlobal("Audio", class { setAttribute() {} play() { return Promise.resolve(); } });
  return { audioSession, track };
}

it("an iPhone opens the microphone for a friend after the first tap, and then plays the lines aloud", async () => {
  const { audioSession, track } = iphone();
  const { speaker, tryMic } = await import("./sounds");
  speaker.unlock();
  await tryMic();
  expect(track.stop).toHaveBeenCalled();
  expect(audioSession.type).toBe("playback");
});
