import assert from "node:assert/strict";
import { test } from "node:test";
import { readAudio } from "strict-ear";

/** A tone as a WAV file, the same in each channel. */
function wav(hz: number, { rate = 16_000, channels = 1, bits = 16, float = false, seconds = 0.5 } = {}): Uint8Array {
  const [frames, bytes] = [rate * seconds, bits / 8];
  const out = new Uint8Array(44 + frames * channels * bytes);
  const v = new DataView(out.buffer);
  out.set(new TextEncoder().encode("RIFF....WAVEfmt "));
  v.setUint32(16, 16, true);
  v.setUint16(20, float ? 3 : 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, rate, true);
  v.setUint16(34, bits, true);
  out.set(new TextEncoder().encode("data"), 36);
  // A stream does not know its size when it writes the header.
  v.setUint32(40, 0xffffffff, true);
  for (let i = 0; i < frames * channels; i++) {
    const s = 0.5 * Math.sin((2 * Math.PI * hz * Math.floor(i / channels)) / rate);
    const at = 44 + i * bytes;
    if (float) v.setFloat32(at, s, true);
    else if (bits === 8) v.setUint8(at, Math.round(s * 127) + 128);
    else if (bits === 16) v.setInt16(at, Math.round(s * 32_767), true);
    else if (bits === 24) {
      const n = Math.round(s * 8_388_607);
      v.setUint16(at, n & 0xffff, true);
      v.setInt8(at + 2, n >> 16);
    } else v.setInt32(at, Math.round(s * 2_147_483_647), true);
  }
  return out;
}

/** How much of a tone is in a 16 kHz clip, 0 to 1. */
function level(clip: Float32Array, hz: number): number {
  let [a, b] = [0, 0];
  clip.forEach((s, i) => {
    a += s * Math.sin((2 * Math.PI * hz * i) / 16_000);
    b += s * Math.cos((2 * Math.PI * hz * i) / 16_000);
  });
  return (2 * Math.hypot(a, b)) / clip.length;
}

test("every kind of WAV gives the same 16 kHz mono sound", async () => {
  const kinds = [{}, { bits: 8 }, { bits: 24, channels: 2, rate: 48_000 }, { bits: 32, rate: 44_100 }, { bits: 32, float: true, rate: 48_000 }, { rate: 8_000 }];
  for (const kind of kinds) {
    const clip = await readAudio(wav(1_000, kind));
    assert.ok(Math.abs(clip.length - 8_000) <= 1, `${JSON.stringify(kind)}: ${clip.length} samples`);
    assert.ok(Math.abs(level(clip, 1_000) - 0.5) < 0.02, `${JSON.stringify(kind)}: level ${level(clip, 1_000)}`);
  }
});

test("a tone that 16 kHz cannot hold does not come back as another tone", async () => {
  // Without a filter, 11 kHz folds down to 5 kHz, right in the hiss of a sibilant.
  const clip = await readAudio(wav(11_000, { rate: 48_000 }));
  assert.ok(level(clip, 5_000) < 0.005, `level ${level(clip, 5_000)}`);
});
