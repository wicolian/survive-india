/** The ear wants 16 kHz, one channel, 16 bits. */
export const EAR_RATE = 16_000;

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
