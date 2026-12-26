import type { Lang } from "../contract";
import { htmlLang, languageName } from "../i18n";
import { useGame } from "../game/live";
import { LETTERS } from "./Board";

/** Ten languages, each by the first letter of its own name. */
export function Letters({ lang, label, onPick }: { lang: Lang; label: string; onPick: (l: Lang) => void }) {
  const { state } = useGame();
  return (
    <div className="letters" role="radiogroup" aria-label={label}>
      {(Object.entries(LETTERS) as [Lang, string][]).map(([l, letter]) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={l === lang}
          aria-label={languageName(l, state.ui)}
          onClick={(e) => {
            e.currentTarget.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "center" });
            if (l !== lang) onPick(l);
          }}
        >
          <b lang={htmlLang(l)} aria-hidden="true">{letter}</b>
          <span aria-hidden="true">{languageName(l, state.ui)}</span>
        </button>
      ))}
    </div>
  );
}
