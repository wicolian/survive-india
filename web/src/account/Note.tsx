import type { Trouble } from "./words";

/** The place where a screen says how an action went. It is always there, so a screen reader hears a change. */
export function Note({ wrong, children }: { wrong?: Trouble | null; children?: string | null }) {
  return (
    <p className="keep-note" role="status" data-tone={wrong?.tone}>
      {wrong?.text ?? children}
    </p>
  );
}
