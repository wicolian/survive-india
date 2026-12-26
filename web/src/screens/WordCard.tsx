import { useGame } from "../game/live";
import { inDoubt, canMishear } from "../ear/doubt";
import { evidence } from "../ear/listens";
import type { Ear, Heard } from "../game/store";
import { languageName, t } from "../i18n";
import { Icon } from "../parts/Icon";
import { HowHeard } from "../parts/HowHeard";
import { Compare, Why, WordLines } from "../parts/WordLines";

/** One word: what the street heard, what you meant, how to fix it, and both sounds side by side. `onCompare` and `onHow`: only
 *  in a recorded ride, which waits when the viewer looks closer. */
export function WordCard({ ear, who, onCompare, onHow }: { ear: Ear; who: string; onCompare?: (right: boolean) => void; onHow?: () => void }) {
  const { game, state } = useGame();
  const word = ear.report.words[ear.open];
  if (!word) return null;
  const fixed = ear.fixed.includes(ear.open);
  const soft = canMishear(ear.report);
  // One try did not pass, and the ear may be the reason. Then the player compares.
  const tried = soft && word.verdict === "unsure" && ear.tries > 0;
  const right = state.sample ? "own" : "right";
  const buttons: { what: Heard; label: string; tone: "wrong" | "right" | "unsure" }[] = fixed
    ? [
        { what: "before", label: t("ear.playBefore"), tone: "wrong" },
        { what: "yours", label: t("ear.playNow"), tone: "right" },
      ]
    : [
        {
          what: "yours",
          label: onCompare ? "Learner" : t(soft ? "try.yours" : "ear.playYours"),
          tone: inDoubt(word) ? "unsure" : word.verdict === "slip" || word.verdict === "missing" ? "wrong" : word.verdict === "ok" ? "right" : "unsure",
        },
        ...(word.audio || right === "own"
          ? [{ what: right, label: t(right === "own" ? "ear.playOwn" : "ear.playRight", { who }), tone: "right" } as const]
          : []),
      ];
  const unlike = word.verdict === "slip" || word.verdict === "unsure";
  // First how it is right, then the own try.
  if (tried) buttons.reverse();

  return (
    <div className="word-card" role="status">
      <div className="word-lines">
        {!tried ? (
          <WordLines word={word} report={ear.report} fixed={fixed} tries={ear.tries} dropped={ear.dropped ?? false} />
        ) : ear.dropped ? (
          <p>{t("try.open", { language: languageName(ear.report.lang, state.ui) })}</p>
        ) : (
          <Compare word={word} report={ear.report} />
        )}
      </div>
      <div className="ab">
        {buttons.map(({ what, label, tone }) => (
          <button
            key={what}
            type="button"
            className="ab-button"
            data-tone={tone}
            aria-pressed={state.playing === what}
            disabled={state.mic !== "off"}
            onClick={() => onCompare ? onCompare(what === "right") : void game.listenTo(what)}
          >
            <Icon name={state.playing === what ? "stop" : "play"} size={20} />
            {label}
          </button>
        ))}
      </div>
      {tried && !ear.dropped && (
        <button type="button" className="link" disabled={state.mic !== "off"} onClick={() => game.sameToMe()}>
          {t("try.same")}
        </button>
      )}
      {onHow || (unlike && evidence(ear.report, word)) ? (
        <div className="whys">
          {inDoubt(word) && <Why />}
          {unlike && <HowHeard word={word} report={ear.report} sarvam={state.turn?.sarvam} onOpen={onHow} />}
        </div>
      ) : (
        inDoubt(word) && <Why />
      )}
      {state.voice === "unasked" && !state.byFile && !fixed && word.verdict === "slip" && !inDoubt(word) && (
        <button type="button" className="link" disabled={state.mic !== "off"} onClick={game.askVoice}>
          {t("ear.lend")}
        </button>
      )}
    </div>
  );
}
