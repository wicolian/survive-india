import { useEffect, useRef, useState } from "react";
import { pieceName, type RideSlip } from "../game/store";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { FilePick } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { Proof } from "../parts/WordLines";
import { onLevel } from "../stage/level";

/** The end of the ride: one slip, how it sounded, and one more try. A word that is not fixed yet comes first. */
export function SlipCard({ watching = false }: { watching?: boolean }) {
  const { game, state } = useGame();
  // The choice stays when the word gets fixed here.
  const [meant] = useState(() => (state.slips.find((s) => !s.fixed) ?? state.slips.at(-1))?.word.meant);
  const slip = state.slips.find((s) => s.word.meant === meant);
  if (!slip || !meant) return null;
  const { word, fixed } = slip;
  const says = state.trouble
    ? t(`trouble.${state.trouble.code}.title`)
    : state.badFile
      ? t("file.bad")
      : state.quiet
        ? t("street.quiet")
        : fixed
          ? t("ear.fixed", { meant: word.meantRoman })
          : state.again === "not yet"
            ? t("slip.notYet")
            : null;

  return (
    <div className="slip-card">
      <h2>{t(fixed ? "slip.fixed" : "slip.takeHome")}</h2>
      <Proof word={word} report={slip.report} />
      <div className="ab">
        <Play slip={slip} what="before" label={t(slip.now ? "ear.playBefore" : "ear.playYours")} tone="wrong" />
        {slip.now ? (
          <Play slip={slip} what="now" label={t("ear.playNow")} tone="right" />
        ) : (
          word.audio && <Play slip={slip} what="right" label={t("slip.right")} tone="right" />
        )}
      </div>
      {says && (
        <p className="note" role="status">
          {says}
        </p>
      )}
      {!fixed &&
        !watching &&
        (state.byFile ? (
          <FilePick className="btn wide" disabled={state.mic !== "off"} onFile={(f) => void game.useFile(f, meant)}>
            <Icon name="file" size={20} />
            {t(state.mic === "sending" ? "talk.sending" : "file.pick")}
          </FilePick>
        ) : (
          <SayAgain meant={meant} />
        ))}
    </div>
  );
}

/** A word that only sounded wrong alone, and was right when it was said once more. It was never a slip, and it is not on the
 *  bill. But the player learned it on this ride, so the end shows it. */
export function OnceCard() {
  const { state } = useGame();
  const once = state.cleared.at(-1);
  if (!once) return null;
  return (
    <div className="slip-card">
      <div>
        <h2>{t("once.title")}</h2>
        <p>{t("once.right")}</p>
      </div>
      <Proof word={once.word} report={once.report} />
      <div className="ab">
        <Play slip={once} what="before" label={t("ear.playBefore")} tone="unsure" />
        <Play slip={once} what="now" label={t("ear.playNow")} tone="right" />
      </div>
    </div>
  );
}

function Play({ slip, what, label, tone }: { slip: RideSlip; what: "before" | "now" | "right"; label: string; tone: string }) {
  const { game, state } = useGame();
  const on = state.playing === pieceName(slip, what);
  return (
    <button
      type="button"
      className="ab-button"
      data-tone={tone}
      aria-pressed={on}
      disabled={state.mic !== "off"}
      onClick={() => void game.playSlip(slip, what)}
    >
      <Icon name={on ? "stop" : "play"} size={20} />
      {label}
    </button>
  );
}

function SayAgain({ meant }: { meant: string }) {
  const { game, state } = useGame();
  const { mic } = state;
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => onLevel((level) => button.current?.style.setProperty("--level", level.toFixed(3))), []);
  return (
    <button
      ref={button}
      type="button"
      className="btn wide say-again"
      data-mic={mic}
      disabled={mic === "opening" || mic === "sending"}
      onClick={() => void game.talkAgain(meant)}
    >
      <Icon name={mic === "listening" ? "stop" : "mic"} size={20} />
      {t(mic === "off" ? "slip.again" : mic === "opening" ? "talk.opening" : mic === "listening" ? "talk.listening" : "talk.sending")}
    </button>
  );
}
