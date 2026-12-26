import { useEffect, useRef, useState } from "react";
import { onLevel } from "../stage/level";
import type { Mic } from "../game/store";
import { t, type Key } from "../i18n";
import { FilePick } from "./FilePick";
import { Icon } from "./Icon";

const SAYS: Record<Mic, Key> = {
  off: "talk.tap",
  opening: "talk.opening",
  listening: "talk.listening",
  sending: "talk.sending",
};

/** What the server does with the line. The ear hears it as a whole first, and then word by word. */
function useSending(mic: Mic, slow: boolean, own?: string): string {
  const [words, setWords] = useState(false);
  useEffect(() => {
    if (mic !== "sending") return;
    const timer = setTimeout(() => setWords(true), 1300);
    return () => (clearTimeout(timer), setWords(false));
  }, [mic]);
  if (own && !slow) return own;
  return t(slow ? "talk.slow" : words ? "talk.words" : "talk.sending");
}

/** The same place on the sheet for a person with no microphone: choose a recording. */
export function FileTalk({ mic, onFile, label, sending: own, slow = false, disabled = false }: Pick<Props, "mic" | "label" | "sending" | "slow" | "disabled"> & { onFile: (f: File) => void }) {
  const sending = useSending(mic, slow, own);
  return (
    <div className="talk" data-mic={mic}>
      <FilePick className="talk-button" onFile={onFile} disabled={disabled || mic !== "off"}>
        <span className="talk-halo" />
        <svg className="talk-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" pathLength="1" />
        </svg>
        <span className="talk-face">
          <Icon name="file" size={34} />
        </span>
        <span className="sr">{label ?? t("file.pick")}</span>
      </FilePick>
      <p className="talk-says" aria-live="polite">
        {mic === "sending" ? sending : (label ?? t("file.pick"))}
      </p>
    </div>
  );
}

interface Props {
  mic: Mic;
  onTap: () => void;
  /** What a tap does now. Shown under the button when the microphone is off. */
  label?: string;
  /** What it says while a saved voice speaks. Then the button plays, and the microphone of the visitor stays off. */
  listening?: string | undefined;
  /** What it says while the server works, where there is no street. */
  sending?: string;
  /** The longest line, in ms. The ring empties as it runs out. */
  max: number;
  slow?: boolean;
  disabled?: boolean;
}

/** Tap to talk, and it stops by itself. Not "hold": a held thumb covers the words you read, iOS opens its own
 *  menu on a long press, and a person who cannot hold still can use a tap. */
export function TalkButton({ mic, onTap, label, listening, sending: own, max, slow = false, disabled = false }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(
    () =>
      onLevel((level, ms) => {
        button.current?.style.setProperty("--level", level.toFixed(3));
        button.current?.style.setProperty("--spent", Math.min(1, ms / max).toFixed(3));
      }),
    [max],
  );
  const sending = useSending(mic, slow, own);
  const says = mic === "off" && label ? label : mic === "listening" && listening ? listening : mic === "sending" ? sending : t(SAYS[mic]);
  return (
    <div className="talk" data-mic={mic}>
      <button
        ref={button}
        type="button"
        className="talk-button"
        onClick={onTap}
        disabled={disabled}
        aria-label={says}
        aria-busy={mic === "sending"}
      >
        <span className="talk-halo" />
        <svg className="talk-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="47" pathLength="1" />
        </svg>
        <span className="talk-face">
          <Icon name={mic === "listening" ? "stop" : listening ? "play" : "mic"} size={34} />
        </span>
      </button>
      {/* The words are under the button and not in it, and people tap them too. */}
      <p className="talk-says" aria-live="polite" onClick={() => button.current?.click()}>
        {says}
      </p>
    </div>
  );
}
