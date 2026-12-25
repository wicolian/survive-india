import type { ReactNode } from "react";
import { useGame } from "../game/live";
import type { Ear, Heard } from "../game/store";
import { htmlLang, rich, t } from "../i18n";
import { Icon } from "../parts/Icon";

/** One word: what the street heard, what you meant, how to fix it, and both sounds side by side. */
export function WordCard({ ear, who }: { ear: Ear; who: string }) {
  const { game, state } = useGame();
  const word = ear.report.words[ear.open];
  if (!word) return null;
  const lang = htmlLang(ear.report.lang);
  const say = (roman: string, text: string, tone: "wrong" | "right" | "unsure"): ReactNode => (
    <strong className={tone}>
      {roman} <span lang={lang}>{text}</span>
    </strong>
  );
  const meant = say(word.meantRoman, word.meant, word.verdict === "unsure" ? "unsure" : "right");
  const fixed = ear.fixed.includes(ear.open);

  let lines: ReactNode;
  if (word.verdict === "slip") {
    const heard = say(word.heardRoman, word.heard, "wrong");
    const { heardMeaning, meantMeaning, tip } = word.slip ?? {};
    lines = (
      <>
        <p>{heardMeaning ? rich("ear.heardMeaning", { who, heard, meaning: heardMeaning }) : rich("ear.heard", { who, heard })}</p>
        <p>{meantMeaning ? rich("ear.meantMeaning", { meant, meaning: meantMeaning }) : rich("ear.meant", { meant })}</p>
        {ear.tries >= 2 ? <p className="tip">{t("ear.takesTime")}</p> : tip && <p className="tip">{tip}</p>}
      </>
    );
  } else if (word.verdict === "missing") {
    lines = (
      <>
        <p>{rich("ear.missing", { who, meant })}</p>
        <p className="tip">{t("ear.missingTip")}</p>
      </>
    );
  } else if (word.verdict === "unsure") {
    lines = (
      <>
        <p>{rich("ear.unsure", { meant })}</p>
        <p className="tip">{t("ear.unsureTip")}</p>
      </>
    );
  } else {
    lines = <p>{rich(fixed ? "ear.fixed" : "ear.clear", { meant })}</p>;
  }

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
          tone: word.verdict === "slip" || word.verdict === "missing" ? "wrong" : word.verdict === "ok" ? "right" : "unsure",
        },
        ...(word.audio || right === "own"
          ? [{ what: right, label: t(right === "own" ? "ear.playOwn" : "ear.playRight", { who }), tone: "right" } as const]
          : []),
      ];

  return (
    <div className="word-card" role="status">
      <div className="word-lines">{lines}</div>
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
    </div>
  );
}
