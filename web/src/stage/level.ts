/** The level of the microphone, many times a second. It goes past React, straight to the element that shows it. */
type Listener = (level: number, ms: number) => void;
const listeners = new Set<Listener>();

export const pushLevel: Listener = (level, ms) => {
  for (const l of listeners) l(level, ms);
};

export function onLevel(l: Listener): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
