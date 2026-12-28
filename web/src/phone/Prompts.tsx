import { useState } from "react";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import type { Tongue } from "./tongues";
import type { Trip } from "./trip";

// Only the two hints to fold, never the transcript or the voice. A new tab can start afresh.
const folded = new Map<string, Set<number>>();
export function remember(tongue: Tongue, route: Trip) {
  const known = new Set<number>();
  for (const example of route.understood) {
    if (example.kind === "left") known.add(1);
    if (example.kind === "place") known.add(0);
  }
  if (known.size) folded.set(tongue.lang, known);
}

export function Prompts({ tongue, next, roman, recorded }: {
  recorded: boolean;
  tongue: Tongue;
  next: 0 | 1 | null;
  roman: (text: string) => string;
}) {
  const [hidden, setHidden] = useState(() => recorded ? undefined : folded.get(tongue.lang));
  return (
    <ul className="line-crib" data-next={next !== null || undefined} aria-label={t("street.youCanSay")}>
      {(next === null ? [0, 1, 2] : [next, 2]).map((i) => {
        const { own, means } = tongue.lines[i]!;
        const words = roman(own) || own;
        const cue = i === 1 ? tongue.ways.left : tongue.boards.bakery;
        return (
          <li key={i}>
            {hidden?.has(i) ? (
              <button type="button" className="link" aria-label={`${t("back.show")} ${t(means)}`} onClick={() => setHidden(new Set([...hidden].filter((x) => x !== i)))}>
                <b>{(roman(cue) || cue)[0]}…</b> {t("back.show")}
              </button>
            ) : <b>{words}</b>}
            <span>{t(means)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function OneTurn({ tongue, roman, playing, play }: {
  tongue: Tongue;
  roman: (text: string) => string;
  playing: boolean;
  play: () => void;
}) {
  const word = roman(tongue.ways.left) || tongue.ways.left;
  return (
    <div className="line-one">
      <button type="button" className="link" aria-pressed={playing} onClick={play}>
        <Icon name={playing ? "stop" : "sound"} />
        <b>{word}</b>
        {t("say.slow")}
      </button>
      <p>{tongue.lang === "kn-IN" ? t("sound.capital", { letter: "D" }) : t("manju.left")}</p>
    </div>
  );
}
