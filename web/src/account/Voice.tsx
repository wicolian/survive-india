import { useEffect, useMemo, useRef, useState } from "react";
import { createSpeaker } from "../audio/speaker";
import { takes } from "../takes";
import type { Kept } from "../takes/box";
import { KEEP_DAYS, type Mine } from "../takes/takes";
import { rowsOf, TwoTakes } from "../takes/TwoTakes";
import { many, onDay, when } from "./words";

/** One for the page, so that a new sound stops the last one. */
let speaker: ReturnType<typeof createSpeaker> | undefined;

/** The day that the word slipped, and the last day that it was right. Nothing when there are not two takes. */
export function VoicePair({ kept }: { kept: Kept | undefined }) {
  const [playing, setPlaying] = useState<"first" | "last" | null>(null);
  const turn = useRef(0);
  const sounds = useMemo(
    () => kept?.right && { first: new Blob([kept.missed.wav], { type: "audio/wav" }), last: new Blob([kept.right.wav], { type: "audio/wav" }) },
    [kept],
  );
  useEffect(() => () => speaker?.stop(), []);
  if (!kept?.right || !sounds) return null;
  const today = when(kept.right.at);
  return (
    <TwoTakes
      title="Your voice, then and now"
      {...rowsOf(kept, "en-IN", today.charAt(0).toUpperCase() + today.slice(1), (day) => `${day}, it sounded like`)}
      playing={playing}
      onPlay={async (which) => {
        const mine = ++turn.current;
        speaker ??= createSpeaker();
        if (playing === which) return speaker.stop();
        speaker.unlock();
        setPlaying(which);
        await speaker.play(sounds[which]);
        if (mine === turn.current) setPlaying(null);
      }}
    />
  );
}

/** What is kept in this browser, the switch, and the way to remove all of it. */
export function VoiceHere({ voice, look }: { voice: Mine; look: () => Promise<void> }) {
  const [said, setSaid] = useState<string | null>(null);
  const { keep, words } = voice;
  const first = words.length ? Math.min(...words.map((w) => w.missed.at)) : 0;
  return (
    <section className="mine-part">
      <h2>Your voice on this device</h2>
      <p>
        Keep how you said a word that slipped, and hear it next to the day that you get it right. These recordings are only in this browser. Each word goes after {KEEP_DAYS} days, and all of them go when you
        sign out or delete your progress.
      </p>
      <label className="mine-switch">
        <input
          type="checkbox"
          checked={keep}
          onChange={async (e) => {
            setSaid(null);
            await takes.keep(e.target.checked);
            await look();
          }}
        />
        Keep my tries
      </label>
      {words.length > 0 && (
        <div className="keep-acts">
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const ok = await takes.remove();
              await look();
              setSaid(ok ? "All recordings are removed." : "We could not remove them. Load the page again.");
            }}
          >
            Remove all recordings
          </button>
        </div>
      )}
      <p className="keep-note" role="status">
        {said ?? (words.length > 0 ? `${many(words.length, "word")} kept. The oldest is from ${onDay(first).replace(/^on /, "")}.` : null)}
      </p>
    </section>
  );
}
