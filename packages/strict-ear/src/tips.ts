import type { SlipKind } from "./types.js";

const TIPS: Record<SlipKind, string> = {
  retroflex: "Curl the tip of your tongue back and touch the roof of your mouth.",
  length: "Hold the long vowel for two beats, and keep the short one quick.",
  double: "Stop for a moment on the double sound before you let it go.",
  aspiration: "Push out a puff of air with the sound.",
  voicing: "Feel your throat: it hums for g, d and b, and it is still for k, t and p.",
  vowel: "Listen to the vowel again and copy the shape of the mouth.",
  nasal: "Let the sound go through your nose.",
  sibilant: "Move your tongue back a little for sh, and forward for s.",
  other: "Listen once more, then say {word} slowly.",
};

export const tip = (kind: SlipKind, word: string): string => TIPS[kind].replace("{word}", word);
