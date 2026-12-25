import type { Lang } from "../contract";
import { htmlLang, UI_LANGS } from "../i18n";
import { LETTERS } from "./Board";

/** Ten languages, each by the first letter of its own name. */
export function Letters({ lang, label, onPick }: { lang: Lang; label: string; onPick: (l: Lang) => void }) {
  return (
    <div className="letters" role="radiogroup" aria-label={label}>
      {(Object.entries(LETTERS) as [Lang, string][]).map(([l, letter]) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={l === lang}
          aria-label={UI_LANGS[l]}
          lang={htmlLang(l)}
          onClick={(e) => {
            e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
            if (l !== lang) onPick(l);
          }}
        >
          <b aria-hidden="true">{letter}</b>
          <span aria-hidden="true">{UI_LANGS[l]}</span>
        </button>
      ))}
    </div>
  );
}
