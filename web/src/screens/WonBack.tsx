import { useGame } from "../game/live";
import { wordsBack, type State } from "../game/store";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";

/** Is there a word to count? Nothing of a ride with a computer voice counts as the player's own. */
export const anyBack = (state: State) => !state.computer && wordsBack(state).some((w) => w.right);

/** Words that did not land, or that the player had to find alone, and how many of them were right later in this ride. */
export function WonBack() {
  const { state } = useGame();
  const words = wordsBack(state).toSorted((a, b) => Number(b.right) - Number(a.right));
  const n = words.filter((w) => w.right).length;
  // Nothing was lost in this ride: the words from memory were right at once.
  const remembered = words.every((w) => w.right && !w.missed);
  if (remembered) return <p className="won-back">{t("back.right", { word: words.map((w) => w.roman).join(", ") })}</p>;
  return (
    <details className="won-back">
      <summary>{words.length === 1 ? t("won.back1") : t("won.back", { n, of: words.length })}<Icon name="down" size={16} /></summary>
      <ul>
        {words.map((w) => (
          <li key={w.word} data-right={w.right || undefined}>
            {w.right ? <Icon name="check" size={16} /> : <span className="sr">{t("slip.takeHome")}: </span>}{" "}
            {w.roman}
          </li>
        ))}
      </ul>
    </details>
  );
}
