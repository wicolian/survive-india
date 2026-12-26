import { useEffect, useRef } from "react";
import type { State } from "../game/store";
import { t } from "../i18n";
import { onLevel } from "../stage/level";
import { FilePick } from "./FilePick";
import { Icon } from "./Icon";

interface Props {
  /** The word, in Roman letters. A person without a microphone must know that one word is enough. */
  word: string;
  /** On a screen that has its big button already. */
  quiet?: boolean;
  byFile: boolean;
  mic: State["mic"];
  onTap: () => void;
  onFile: (file: File) => void;
}

/** One word once more, as a quiet button next to something bigger. */
export function SayAgain({ word, quiet = false, byFile, mic, onTap, onFile }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => onLevel((level) => button.current?.style.setProperty("--level", level.toFixed(3))), []);
  if (byFile)
    return (
      <FilePick className={quiet ? "link" : "btn wide"} disabled={mic !== "off"} onFile={onFile}>
        <Icon name="file" size={20} />
        {t(mic === "sending" ? "talk.sending" : "file.word", { word })}
      </FilePick>
    );
  return (
    <button
      ref={button}
      type="button"
      className={`${quiet ? "link" : "btn wide"} say-again`}
      data-mic={mic}
      disabled={mic === "opening" || mic === "sending"}
      onClick={onTap}
    >
      <Icon name={mic === "listening" ? "stop" : "mic"} size={20} />
      {t(mic === "off" ? "slip.again" : mic === "opening" ? "talk.opening" : mic === "listening" ? "talk.listening" : "talk.sending")}
    </button>
  );
}
