import { useGame } from "../game/live";
import { inDoubt } from "../ear/doubt";
import type { Ear, Heard } from "../game/store";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { Why, WordLines } from "../parts/WordLines";

/** One word: what the street heard, what you meant, how to fix it, and both sounds side by side. */
export function WordCard({ ear, who }: { ear: Ear; who: string }) {
  const { game, state } = useGame();
  const word = ear.report.words[ear.open];
  if (!word) return null;
  const fixed = ear.fixed.includes(ear.open);
  const right = state.sample ? "own" : "right";
  const buttons: { what: Heard; label: string; tone: "wrong" | "right" | "unsure" }[] = fixed
    ? [
        { what: "before", label: t("ear.playBefore"), tone: "wrong" },
        { what: "yours", label: t("ear.playNow"), tone: "right" },
      ]
    : [
        {
          what: "yours",
          label: t("ear.playYours"),
          tone: inDoubt(word) ? "unsure" : word.verdict === "slip" || word.verdict === "missing" ? "wrong" : word.verdict === "ok" ? "right" : "unsure",
        },
        ...(word.audio || right === "own"
          ? [{ what: right, label: t(right === "own" ? "ear.playOwn" : "ear.playRight", { who }), tone: "right" } as const]
          : []),
      ];

  return (
    <div className="word-card" role="status">
      <div className="word-lines">
        <WordLines word={word} report={ear.report} fixed={fixed} tries={ear.tries} dropped={ear.dropped ?? false} />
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
            onClick={() => void game.listenTo(what)}
          >
            <Icon name={state.playing === what ? "stop" : "play"} size={20} />
            {label}
          </button>
        ))}
      </div>
      {inDoubt(word) && <Why />}
      {state.voice === "unasked" && !state.byFile && !fixed && word.verdict === "slip" && !inDoubt(word) && (
        <button type="button" className="link" disabled={state.mic !== "off"} onClick={game.askVoice}>
          {t("ear.lend")}
        </button>
      )}
    </div>
  );
}
