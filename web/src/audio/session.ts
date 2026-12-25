/** iOS: say what the sound is for. Without it, lines are silent when the ring switch is off. */
export function audioRole(type: "playback" | "play-and-record") {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (!session) return;
  try {
    session.type = type;
  } catch {
    // Older versions do not let the page choose.
  }
}
