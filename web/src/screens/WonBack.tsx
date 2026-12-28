import { useGame } from "../game/live";
import { wordsBack, type State } from "../game/store";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { Attempts, changed } from "./Attempts";

/** Is there a word to count? Nothing of a ride with a computer voice counts as the player's own. */
export const anyBack = (state: State) => !state.computer && wordsBack(state).some((w) => w.right);

/** Words that did not land, or that the player had to find alone, and how many of them were right later in this ride. It opens to each
 *  of them: as it was, and as it is now. `below`: the word that has these two right under this title already. */
export function WonBack({ below }: { below?: string | undefined }) {
  const { state } = useGame();
  const words = wordsBack(state).toSorted((a, b) => Number(b.right) - Number(a.right));
  const n = words.filter((w) => w.right).length;
  // Nothing was lost in this ride: the words from memory were right at once.
  const remembered = words.every((w) => w.right && !w.missed);
  if (remembered) return <p className="won-back">{t("back.right", { word: words.map((w) => w.roman).join(", ") })}</p>;
  const title = words.length === 1 ? t("won.back1") : t("won.back", { n, of: words.length });
  const pair = (word: string) => state.slips.find((s) => s.word.meant === word && changed(s));
  // What changed is there to see. Only a list of words waits for a tap.
  const open = words.some((w) => w.word !== below && w.right && (pair(w.word) || w.was));
  // The first word that is still wrong has the card below, so it does not stand here too.
  const card = below ?? (open ? state.slips.find((s) => !s.fixed)?.word.meant : undefined);
  const rest = words.filter((w) => w.word !== card);
  if (!rest.length) return <h2 className="cue">{title}</h2>;
  return (
    <details className="won-back" open={open}>
      <summary>{title}<Icon name="down" size={16} /></summary>
      <ul>
        {rest.map((w) => {
          const slip = w.right && pair(w.word);
          if (slip) return <li key={w.word} className="won-pair"><Attempts slip={slip} />{slip.now?.line && <p>{t("slip.nowIn", { meant: w.roman, line: slip.now.line })}</p>}</li>;
          return (
            <li key={w.word} data-right={w.right || undefined}>
              {w.right ? <Icon name="check" size={16} /> : <span className="sr">{t("slip.takeHome")}: </span>}{" "}
              {/* The sounds went with a reload. The words did not. */}
              {w.right && w.was ? `${t("ear.playBefore")}: ${w.was}. ${w.line ? t("slip.nowIn", { meant: w.roman, line: w.line }) : `${t("ear.playNow")}: ${w.roman}.`}` : w.roman}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
