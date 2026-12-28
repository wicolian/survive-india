import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Speaker } from "../audio/speaker";
import { mockTransport } from "../net/mock";
import { End } from "../screens/End";
import { openGame } from "./live";
import type { Game } from "./store";

// A phone with a 3D street, a microphone and a camera. The game, the song and the bill are the real ones.
const phone = vi.hoisted(() => ({ calm: false, filming: false, film: Promise.resolve<File | null>(null), long: 10, taken: [] as string[], street: null as (() => void) | null }));
let game: Game;
vi.mock("./live", async (real) => ({ ...(await real<typeof import("./live")>()), useGame: () => ({ game, state: game.get() }) }));
vi.mock("../stage/street", () => ({ street: new Proxy({}, { get: (_, part) => (paint: () => void) => (part === "after" ? void (phone.street = paint) : part === "dances" ? !phone.calm : part === "camera" ? {} : undefined) }) }));
vi.mock("../stage/film", () => ({ filmOf: () => {
  phone.filming = true;
  return { paint: () => phone.taken.push("street"), hold: () => phone.taken.push("last picture"), tape: { stop: () => phone.film.finally(() => { phone.filming = false; }), drop() { phone.filming = false; } } };
} }));
vi.mock("../audio/chime", () => ({ chime() {}, openContext: () => ({}) }));
vi.mock("../audio/recorder", () => ({ MicError: class extends Error {}, createRecorder: () => ({ record: async () => ({ wav: new Blob(["line"]), seconds: 1, spoke: true }), finish() {}, cancel() {} }) }));

const SHEET = { long: 10, bpm: 125, first: 1, hit: 16, level: "", lines: [] };
afterEach(() => vi.unstubAllGlobals());

/** Wins one ride after another. `song`: what the sound element does with the song. */
function rides(song: Speaker["play"], at?: Speaker["at"]) {
  Object.assign(phone, { calm: false, filming: false, long: 10 });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("Audio", class { setAttribute() {} });
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ ...SHEET, long: phone.long }), blob: async () => new Blob(["song"]) }));
  const speaker: Speaker = { unlock() {}, stop() {}, ...(at && { at }), play: async (src, o) => (src instanceof Blob ? song(src, o) : "played") };
  game = openGame(mockTransport(new URLSearchParams("ms=0&say=win")), "en-IN", { speaker, wait: () => new Promise((r) => setTimeout(r, 5)), load: () => null, save() {} });
  const screen = () => renderToStaticMarkup(<End />);
  const win = async () => {
    game.board();
    await vi.waitFor(() => expect(game.get()).toMatchObject({ screen: "street", mode: "yours", mic: "off" }));
    game.talk();
    await vi.waitFor(() => expect(game.get().screen).toBe("receipt"));
  };
  return { screen, win };
}

it.each<[string, Speaker["play"]]>([
  ["is paused by a phone call", (_, o) => { o?.onStart?.(); o?.onTime?.(0.1); return new Promise(() => {}); }],
  ["never begins", () => new Promise(() => {})],
])("the bill comes and the camera is off when the song %s", async (_, song) => {
  const { screen, win } = rides(song);
  await game.loadScenes();
  await win();
  expect(screen()).toContain('class="song"');
  await vi.waitFor(() => expect(screen()).toContain('class="receipt"'), { timeout: 4000 });
  expect(phone.filming).toBe(false);
}, 8000);

it("a film that is ready late is not offered on the bill of the next ride", async () => {
  const { screen, win } = rides(async (_, o) => { o?.onStart?.(); return "played"; });
  let ready: (film: File) => void = () => {};
  phone.film = new Promise((r) => { ready = r; });
  await game.loadScenes();
  await win();
  await vi.waitFor(() => expect(screen()).toContain("Share the video"));
  phone.calm = true;
  await win();
  ready(new File(["the ride before"], "survive-india.mp4", { type: "video/mp4" }));
  await new Promise((r) => setTimeout(r, 450));
  expect(screen()).toContain('class="receipt"');
  expect(screen()).not.toContain("Share the video");
});

it("a slow phone hears the whole song and gets its film: the sound begins late, and no picture is painted for a second", async () => {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let began = 0;
  const { screen, win } = rides(async (_, o) => {
    await wait(1500);
    began = performance.now();
    o?.onStart?.();
    await wait(1300);
    return "played";
  }, () => (performance.now() - began) / 1000);
  phone.long = 1.3;
  phone.film = Promise.resolve(new File(["this ride"], "survive-india.mp4", { type: "video/mp4" }));
  await game.loadScenes();
  await win();
  await vi.waitFor(() => expect(screen()).toContain('class="receipt"'), { timeout: 5000 });
  await wait(450);
  expect(screen()).toContain("Share the video");
}, 9000);

it("the film ends on his last picture, and not on the street that makes room for the bill", async () => {
  const { screen, win } = rides(async (_, o) => { o?.onStart?.(); await new Promise((r) => setTimeout(r, 100)); return "played"; });
  phone.film = Promise.resolve(new File(["this ride"], "survive-india.mp4", { type: "video/mp4" }));
  const frames = setInterval(() => phone.street?.(), 16);
  await game.loadScenes();
  await win();
  await vi.waitFor(() => expect(screen()).toContain('class="receipt"'));
  expect(phone.taken).toContain("street");
  phone.taken.length = 0;
  await vi.waitFor(() => expect(phone.filming).toBe(false));
  clearInterval(frames);
  expect(new Set(phone.taken)).toEqual(new Set(["last picture"]));
});
