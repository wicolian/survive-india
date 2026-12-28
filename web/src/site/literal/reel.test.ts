import { expect, it } from "vitest";
import { mendFilm } from "./reel";

const u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (name: string, ...body: number[]) => [...u32(body.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...body];
/** One piece of a film: each picture has a length and a size. */
const piece = (...lengths: number[]) => box("moof", ...box("mfhd", ...u32(0), ...u32(1)), ...box("traf", ...box("trun", ...u32(0x305), ...u32(lengths.length), ...u32(99), ...u32(0), ...lengths.flatMap((l) => [...u32(l), ...u32(4000000000)]))));
const film = (...lengths: number[]) => new Uint8Array([...box("ftyp", 1, 2, 3, 4), ...piece(24, 25), ...box("mdat", ...u32(0xfffffff8)), ...piece(...lengths)]);

it("the last picture of a film from an iPhone does not last for days", () => {
  expect([...new Uint8Array(mendFilm(film(8, 1, -8).buffer))]).toEqual([...film(8, 1, 1)]);
});

it("a good film stays as it is", () => {
  expect([...new Uint8Array(mendFilm(film(24, 26, 1).buffer))]).toEqual([...film(24, 26, 1)]);
});
