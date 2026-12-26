import { use, useEffect, useRef, useState } from "react";
import type { EarWord } from "../contract";
import { HowSaved } from "../parts/HowHeard";
import { Icon } from "../parts/Icon";
import { WatchContext } from "./context";
import { LINE_MEANS, mixed, type SavedLine } from "./lines";

/** Where the choice is: nothing said yet, the near word was said, or the right one was. */
export type Pick = "open" | "wrong" | "right";

interface Props {
  who: string;
  /** The word that slipped. */
  word: EarWord | undefined;
  pick: Pick;
  /** The way back, when the ride is over. */
  back?: string;
  onPick: (pick: Pick) => void;
  onClose: () => void;
}

/** The viewer says the line of the slip. Two recordings, and only the sound tells them apart. */
export function YourPick({ who, word, pick, back, onPick, onClose }: Props) {
  const watch = use(WatchContext)!;
  const [lines, setLines] = useState(mixed);
  const [chosen, setChosen] = useState<SavedLine | null>(null);
  const [said, setSaid] = useState<SavedLine | null>(null);
  const [playing, setPlaying] = useState<SavedLine | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const on = useRef<HTMLButtonElement>(null);
  useEffect(() => (pick === "right" ? on.current : head.current)?.focus({ preventScroll: true }), [pick]);

  async function hear(line: SavedLine) {
    setChosen(line);
    setPlaying(line);
    const how = await watch.hear(line);
    if (how !== "stopped") setPlaying(null);
  }
  function say() {
    if (!chosen) return;
    void watch.say(chosen);
    onPick(chosen.right ? "right" : "wrong");
    setSaid(chosen);
    setChosen(null);
    setPlaying(null);
    setLines(mixed());
  }

  return (
    <>
      <div className="sheet-body your-pick">
        <div role="status">
          {pick === "right" && (
            <p className="pick-heard" data-tone="right">
              {who} heard <b>{word?.meantRoman}</b>, {word?.slip?.meantMeaning}. The lizard goes.
            </p>
          )}
          {pick === "wrong" && (
            <>
              <p className="pick-heard" data-tone="wrong">
                {who} heard <b>{word?.heardRoman}</b>, {word?.slip?.heardMeaning}. That is another word.
              </p>
              <p className="tip">{word?.slip?.tip}</p>
            </>
          )}
        </div>
        {said && <HowSaved key={said.clip} clip={said.clip} />}
        {pick !== "right" && (
          <>
            <h2 ref={head} tabIndex={-1} className="say">
              {pick === "open" ? `Which one says ${word?.slip?.meantMeaning}?` : "Mixed again. Which one now?"}
            </h2>
            <p className="say-means">{LINE_MEANS}</p>
            <div className="pick-two">
              {lines.map((line, i) => (
                <button key={i} type="button" aria-pressed={chosen === line} data-playing={playing === line || undefined} onClick={() => void hear(line)}>
                  <Icon name={playing === line ? "sound" : "play"} />
                  Recording {i + 1}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="note">Saved recordings and answers. Computer voice. Nothing is sent.</p>
      </div>
      <div className="dock stack">
        {pick === "right" ? (
          <button ref={on} type="button" className="btn main wide" onClick={onClose}>
            {back ?? "Go on with the ride"}
          </button>
        ) : (
          <>
            <button type="button" className="btn main wide" disabled={!chosen} onClick={say}>
              Say it to {who}
            </button>
            <button type="button" className="link" onClick={onClose}>
              {back ?? "Back to the ride"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
