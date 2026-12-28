import { Fragment, useEffect, useState, type CSSProperties } from "react";
import type { SceneInfo } from "../contract";
import { useGame } from "../game/live";
import { savedText, songWords } from "../game/show";
import { hitAt, type Song } from "../game/song";
import { t } from "../i18n";

/** He sings and dances. The words come in time, each one turns yellow when he sings it, and a tap anywhere brings the bill. */
export function SongWords({ song, scene, was, paid }: { song: Song; scene: SceneInfo; was: number; paid: number }) {
  const { game, state } = useGame();
  // Which line, and how many of its words he has sung. The line after the last one is what the player saved.
  const [[line, sung], setNow] = useState<[number, number]>([-1, 0]);
  const { lines } = song.sheet;
  useEffect(() => {
    let frame = 0;
    const look = () => {
      const at = song.at(), n = at >= hitAt(song.sheet) ? lines.length : lines.findLastIndex((l) => at >= l.at[0]! - 0.06);
      const words = lines[n]?.at.filter((s) => at >= s - 0.04).length ?? 0;
      setNow((old) => (old[0] === n && old[1] === words ? old : [n, words]));
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [song, lines]);
  const now = songWords(song.sheet, state, scene.lang)[line], kept = was - paid;
  return (
    <button type="button" className="song" onClick={game.speaker.stop}>
      <span className="song-skip">{t("first.skip")}</span>
      <span className="song-words" aria-hidden="true" key={line}>
        {now && <b lang={now.lang || undefined}>{now.words.map((w, i) => <Fragment key={i}><span data-sung={i < sung || undefined} style={{ "--grow": 1 + Math.min(0.12, 0.5 / w.length) } as CSSProperties}>{w}</span>{" "}</Fragment>)}</b>}
        {now?.means && <span className="song-means">{now.means}</span>}
        {line === lines.length && <b className="song-price">{kept > 0 && <s>₹{was}</s>}<span data-sung>₹{paid}</span></b>}
        {line === lines.length && <span className="song-means">{savedText(kept)}</span>}
      </span>
    </button>
  );
}
