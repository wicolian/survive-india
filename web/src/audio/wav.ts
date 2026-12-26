/** The ear wants 16 kHz, one channel, 16 bits. */
export const EAR_RATE = 16_000;
/** Seconds kept on each side of a word that is cut from a line. */
export const PAD = 0.08;

/** Floats in -1..1 to a WAV file (PCM, 16 bits, one channel). */
export function encodeWav(samples: Float32Array, rate = EAR_RATE): Blob {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const tag = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** The browser's own resampler: it filters before it drops samples, so no new noise lands on the consonants. */
export async function toEarRate(samples: Float32Array<ArrayBuffer>, from: number): Promise<Float32Array> {
  if (from === EAR_RATE || samples.length === 0) return samples;
  const length = Math.max(1, Math.round((samples.length * EAR_RATE) / from));
  const ctx = new OfflineAudioContext(1, length, EAR_RATE);
  const buffer = ctx.createBuffer(1, samples.length, from);
  buffer.copyToChannel(samples, 0);
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  node.start();
  return (await ctx.startRendering()).getChannelData(0);
}

/** A part of a sound that `encodeWav` made, as a sound of its own. Null when nothing is in that part, or it is another kind
 *  of file. */
export async function cutWav(wav: Blob, from = 0, to = Infinity): Promise<ArrayBuffer | null> {
  const all = await wav.arrayBuffer();
  if (all.byteLength <= 44) return null;
  const head = new DataView(all);
  if (head.getUint32(0) !== 0x52494646 || head.getUint16(22, true) !== 1 || head.getUint16(34, true) !== 16) return null;
  const rate = head.getUint32(24, true);
  const at = (seconds: number) => Math.min(44 + Math.max(0, Math.round(seconds * rate)) * 2, all.byteLength);
  const [start, end] = [at(from), at(to)];
  if (end <= start) return null;
  const out = new Uint8Array(44 + end - start);
  out.set(new Uint8Array(all, 0, 44));
  out.set(new Uint8Array(all, start, end - start), 44);
  const view = new DataView(out.buffer);
  view.setUint32(4, 36 + end - start, true);
  view.setUint32(40, end - start, true);
  return out.buffer;
}
