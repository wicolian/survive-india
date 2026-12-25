import { useEffect, useRef, type ReactNode } from "react";

/** A sheet from the bottom on a phone, a card in the middle on a wide screen. The browser holds the focus in it and Escape closes it. */
export function Dialog({ title, children, onClose, locked = false }: { title: string; children: ReactNode; onClose: () => void; locked?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const before = useRef(document.activeElement as HTMLElement | null);

  useEffect(() => {
    const dialog = box.current!;
    const back = before.current;
    if (!dialog.open) dialog.showModal();
    head.current?.focus();
    return () => {
      dialog.close();
      back?.focus?.();
    };
  }, []);

  // A new title is a new step, so a screen reader hears it.
  useEffect(() => head.current?.focus(), [title]);

  return (
    <dialog
      ref={box}
      className="keep"
      aria-labelledby="keep-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
      onClick={(e) => e.target === box.current && !locked && onClose()}
    >
      <div className="keep-in">
        <h2 id="keep-title" ref={head} tabIndex={-1}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
