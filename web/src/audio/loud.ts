/** How loud the speech in a clip is: the RMS of its loud half, 0 to 1. The sound is measured here and only this one number is
 *  sent, as a hint for the tone. 0: nothing to measure. */
export async function loudness(wav: Blob): Promise<number> {
  const bytes = await wav.arrayBuffer();
  if (bytes.byteLength < 44 + 640) return 0;
  const samples = new Int16Array(bytes, 44, (bytes.byteLength - 44) >> 1);
  const size = 320; // 20 ms at 16 kHz
  const frames: number[] = [];
  for (let at = 0; at + size <= samples.length; at += size) {
    let sum = 0;
    for (let i = at; i < at + size; i++) sum += (samples[i]! / 0x8000) ** 2;
    frames.push(sum / size);
  }
  // The pauses between words say nothing about the voice.
  const loud = frames.sort((a, b) => b - a).slice(0, Math.ceil(frames.length / 2));
  return Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length);
}
