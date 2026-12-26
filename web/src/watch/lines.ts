/** One sentence, said twice by the same computer voice: once right, and once with the near word. Made by scripts/literal.py,
 *  with what the ear wrote for each. Nothing here is asked again. */
export const LINES = [
  { right: true, clip: "/literal/village-right.mp3" },
  { right: false, clip: "/literal/village-slip.mp3" },
] as const;
export type SavedLine = (typeof LINES)[number];

/** The word that both are about, as it is written on the tape. */
export const LINE_WORD = "ಹಳ್ಳಿ";
export const LINE_MEANS = "Our village is very far away.";

/** Any order, so the place says nothing. */
export const mixed = (): readonly SavedLine[] => (Math.random() < 0.5 ? LINES : [...LINES].reverse());
