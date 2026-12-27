import { expect, it } from "vitest";
import { cleanRate } from "./clean";

const FROM = 22_050;
const TO = 48_000;
const tone = (hz: number) => Float32Array.from({ length: FROM }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / FROM));
/** How strong one tone is, in decibels under full sound. */
const level = (x: Float32Array, hz: number) => {
  let a = 0;
  let b = 0;
  let all = 0;
  x.forEach((v, i) => {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length);
    a += w * v * Math.cos((2 * Math.PI * hz * i) / TO);
    b += w * v * Math.sin((2 * Math.PI * hz * i) / TO);
    all += w;
  });
  return 20 * Math.log10((2 * Math.hypot(a, b)) / all);
};

it("keeps the voice of a live call and adds no mirror of it, however the call cuts it in pieces", () => {
  const whole = tone(8000);
  const one = cleanRate().change(whole, FROM, TO);
  expect(level(one, 8000)).toBeCloseTo(-6, 0);
  // Straight lines between the samples leave about -22 dB here.
  expect(level(one, FROM - 8000)).toBeLessThan(-60);

  const rate = cleanRate();
  const pieces: number[] = [];
  for (let i = 0; i < whole.length; i += 441) pieces.push(...rate.change(whole.slice(i, i + 441), FROM, TO));
  expect(pieces.length).toBe(one.length);
  expect(Math.max(...pieces.map((v, i) => Math.abs(v - one[i]!)))).toBeLessThan(1e-6);
});
