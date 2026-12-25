import { useEffect, useRef } from "react";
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

/** The same place on the sheet for a person with no microphone: choose a recording. */
export function FileTalk({ mic, onFile, label, slow = false, disabled = false }: Pick<Props, "mic" | "label" | "slow" | "disabled"> & { onFile: (f: File) => void }) {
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
        <span className="sr">{t("file.pick")}</span>
      </FilePick>
      <p className="talk-says" aria-live="polite">
        {mic === "sending" ? t(slow ? "talk.slow" : "talk.sending") : (label ?? t("file.pick"))}
      </p>
    </div>
  );
}

interface Props {
  mic: Mic;
  onTap: () => void;
  /** What a tap does now. Shown under the button when the microphone is off. */
  label?: string;
  /** The longest line, in ms. The ring empties as it runs out. */
  max: number;
  slow?: boolean;
  disabled?: boolean;
}

/** Tap to talk, and it stops by itself. Not "hold": a held thumb covers the words you read, iOS opens its own
 *  menu on a long press, and a person who cannot hold still can use a tap. */
export function TalkButton({ mic, onTap, label, max, slow = false, disabled = false }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(
    () =>
      onLevel((level, ms) => {
        button.current?.style.setProperty("--level", level.toFixed(3));
        button.current?.style.setProperty("--spent", Math.min(1, ms / max).toFixed(3));
      }),
    [max],
  );
  const says = mic === "off" && label ? label : mic === "sending" && slow ? t("talk.slow") : t(SAYS[mic]);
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
          <Icon name={mic === "listening" ? "stop" : "mic"} size={34} />
        </span>
      </button>
      <p className="talk-says" aria-live="polite">
        {says}
      </p>
    </div>
  );
}
