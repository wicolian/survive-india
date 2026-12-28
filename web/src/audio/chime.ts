/** Small sounds, made on the spot. No files. Quiet, short, and never while the microphone listens for words. */
type Note = [hz: number, at: number, length: number, gain: number];

const TUNES: Record<"start" | "stop" | "good" | "slip" | "ring" | "hang", Note[]> = {
  start: [],
  stop: [[620, 0, 0.07, 0.05]],
  // An auto horn is two notes. This is a kind one.
  good: [
    [587, 0, 0.12, 0.07],
    [880, 0.09, 0.22, 0.07],
  ],
  slip: [
    [392, 0, 0.1, 0.05],
    [349, 0.1, 0.16, 0.05],
  ],
  // The Indian ring tone: two short rings of 400 Hz.
  ring: [
    [400, 0, 0.4, 0.05],
    [425, 0, 0.4, 0.03],
    [400, 0.6, 0.4, 0.05],
    [425, 0.6, 0.4, 0.03],
  ],
  hang: [
    [480, 0, 0.12, 0.04],
    [480, 0.22, 0.12, 0.04],
  ],
};

let ctx: AudioContext | null = null;
/** The sound context that a tap has opened, for a film with sound. Null while the browser holds it back. */
export const openContext = (): AudioContext | null => (ctx?.state === "running" ? ctx : null);

export function chime(kind: keyof typeof TUNES) {
  const notes = TUNES[kind];
  if (!notes.length || typeof AudioContext === "undefined") return;
  ctx ??= new AudioContext();
  if (ctx.state !== "running") void ctx.resume();
  const now = ctx.currentTime + 0.01;
  for (const [hz, at, length, gain] of notes) {
    const wave = ctx.createOscillator();
    const volume = ctx.createGain();
    wave.type = "triangle";
    wave.frequency.value = hz;
    volume.gain.setValueAtTime(0, now + at);
    volume.gain.linearRampToValueAtTime(gain, now + at + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0005, now + at + length);
    wave.connect(volume).connect(ctx.destination);
    wave.start(now + at);
    wave.stop(now + at + length + 0.02);
  }
}
