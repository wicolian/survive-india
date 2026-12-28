import { expect, it } from "vitest";
import { mendFilm } from "./reel";

const u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (name: string, ...body: number[]) => [...u32(body.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...body];
const none = (n: number) => Array.from({ length: n }, () => 0);
/** A track: its number, how many ticks a second has, and what it holds. */
const track = (id: number, ticks: number, kind: string) =>
  box("trak", ...box("tkhd", ...none(12), ...u32(id), ...none(8)), ...box("mdia", ...box("mdhd", ...none(12), ...u32(ticks), ...none(8)), ...box("hdlr", ...none(8), ...[...kind].map((c) => c.charCodeAt(0)), ...none(4))));
const piece = (id: number, ...lengths: number[]) =>
  box("moof", ...box("traf", ...box("tfhd", ...u32(0x20000), ...u32(id)), ...box("trun", ...u32(0x305), ...u32(lengths.length), ...u32(99), ...u32(0), ...lengths.flatMap((l) => [...u32(l), ...u32(4000000000)]))));
/** Pictures with 600 ticks a second. The sound is one long piece, which is no mistake. */
const film = (...lengths: number[]) =>
  new Uint8Array([...box("ftyp", 1, 2, 3, 4), ...box("moov", ...track(1, 48000, "soun"), ...track(2, 600, "vide")), ...piece(1, 480000), ...box("mdat", ...u32(0xfffffff8)), ...piece(2, ...lengths)]);

it("the last picture of a film from an iPhone does not last for days", () => {
  const made = film(20, 1, -8);
  expect(mendFilm(made.buffer)).toBeCloseTo(20 / 600);
  expect([...made]).toEqual([...film(20, 1, 1)]);
});

it("a good film stays as it is", () => {
  const made = film(24, 26, 1);
  mendFilm(made.buffer);
  expect([...made]).toEqual([...film(24, 26, 1)]);
});

it("a film that stood still for three seconds is found", () => expect(mendFilm(film(20, 1800, 20).buffer)).toBe(3));
