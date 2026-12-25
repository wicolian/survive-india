import { useEffect, type ReactNode } from "react";

interface Props {
  onFile: (file: File) => void;
  className: string;
  disabled?: boolean;
  children: ReactNode;
}

/** A button that opens the files of the phone. The input itself is there for the keyboard and the screen reader. */
export function FilePick({ onFile, className, disabled = false, children }: Props) {
  return (
    <label className={`pick ${className}`} data-off={disabled || undefined}>
      <input
        type="file"
        className="sr"
        accept="audio/*,video/mp4,video/webm,.m4a,.opus,.ogg,.wav,.mp3"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // The same file again must count as a new choice.
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      {children}
    </label>
  );
}

/** A file that is dropped anywhere on the page. `stayOnPage` keeps the ride open when nobody wants the file. */
export function useDrop(onFile: ((file: File) => void) | null) {
  useEffect(() => {
    if (!onFile) return;
    const over = (e: DragEvent) => {
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      const file = e.dataTransfer?.files[0];
      if (file) onFile(file);
    };
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    return () => {
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
    };
  }, [onFile]);
}

/** Without this the browser leaves the ride and opens the file. */
export function stayOnPage() {
  addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
  });
  addEventListener("drop", (e) => e.preventDefault());
}
