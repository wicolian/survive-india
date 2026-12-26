import { useEffect, useRef, useState } from "react";
import type { Played, PlayOptions } from "../audio/speaker";
import { Icon } from "../parts/Icon";
import { onLevel, pushLevel } from "../stage/level";
import { speaker } from "./sounds";

/** Plays one sound at a time. `now` is the name of the one that plays. Call `play` inside a tap: iOS wants that. */
export function usePlay() {
  const [now, setNow] = useState("");
  useEffect(() => () => speaker.stop(), []);
  const play = async (name: string, src: string | (() => Promise<Blob>), o: Pick<PlayOptions, "from" | "to"> = {}): Promise<Played> => {
    speaker.unlock();
    speaker.stop();
    setNow(name);
    let how: Played = "failed";
    try {
      how = await speaker.play(typeof src === "string" ? src : await src(), { ...o, onLevel: (l) => pushLevel(l, 0) });
    } catch {
      // The sound did not come.
    }
    // A newer sound can play by now.
    setNow((n) => (n === name && how !== "stopped" ? "" : n));
    return how;
  };
  return { now, play };
}

/** The big button that plays. It has the size and the place of the microphone. */
export function Hear({ on, label, onTap }: { on: boolean; label: string; onTap: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => onLevel((level) => button.current?.style.setProperty("--level", level.toFixed(3))), []);
  return (
    <div className="talk" data-mic={on ? "listening" : "off"}>
      <button ref={button} type="button" className="talk-button" onClick={onTap} aria-label={label}>
        <span className="talk-halo" />
        <span className="talk-face"><Icon name="sound" size={34} /></span>
      </button>
      <p className="talk-says">{label}</p>
    </div>
  );
}
