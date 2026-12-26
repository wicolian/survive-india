import { use, useState, useSyncExternalStore } from "react";
import { WatchContext } from "../watch/context";
import { canMishear } from "../ear/doubt";
import { saves } from "../game/saves";
import { pieceName, type RideSlip } from "../game/store";
import { useGame } from "../game/live";
import { htmlLang, languageName, t } from "../i18n";
import { Icon } from "../parts/Icon";
import { SayAgain } from "../parts/SayAgain";
import { Compare, Proof } from "../parts/WordLines";
import { KeepTry } from "../takes/KeepTry";

/** The end of the ride: one slip, how it sounded, and one more try. A word that is not fixed yet comes first. */
export function SlipCard({ watching = false }: { watching?: boolean }) {
  const { game, state } = useGame();
  // The choice stays when the word gets fixed here.
  const [first] = useState(() => state.slips.find((s) => !s.fixed) ?? state.slips.at(-1));
  if (!first) return null;
  const { meant, meantRoman } = first.word;
  const slip = state.slips.find((s) => s.word.meant === meant);
  const name = (
    <h2>
      {meantRoman} <span lang={htmlLang(first.lang)}>{meant}</span>
    </h2>
  );
  if (!slip)
    // It went to the list of words that nobody could tell.
    return (
      <div className="slip-card" role="status">
        {name}
        <p>{t("try.open", { language: languageName(first.lang, state.ui) })}</p>
      </div>
    );
  const { word, fixed, miss } = slip;
  const soft = canMishear(slip.report);
  const compare = soft && !fixed && miss;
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
            : state.again === "later"
              ? t("ear.takesTime")
              : null;

  return (
    <div className="slip-card">
      {compare ? name : <h2>{watching && fixed ? "The slip, and the fix" : t(fixed ? "slip.fixed" : "slip.takeHome")}</h2>}
      {compare ? <Compare word={miss.word} report={slip.report} /> : <Proof word={word} report={slip.report} />}
      <div className="ab">
        {/* To compare: first how it is right, then the own try. */}
        {!compare && (
          <Play slip={slip} what="before" label={t(slip.now ? "ear.playBefore" : soft ? "try.yours" : "ear.playYours")} tone={soft ? "unsure" : "wrong"} />
        )}
        {slip.now ? (
          <Play slip={slip} what="now" label={t("ear.playNow")} tone="right" />
        ) : (
          word.audio && <Play slip={slip} what="right" label={t("slip.right")} tone="right" />
        )}
        {compare && <Play slip={slip} what="miss" label={t("try.yours")} tone="unsure" />}
      </div>
      {says && (
        <p className="note" role="status">
          {says}
        </p>
      )}
      {!fixed && !watching && (
        <SayAgain word={word.meantRoman} byFile={state.byFile} mic={state.mic} onTap={() => void game.talkAgain(meant)} onFile={(f) => void game.useFile(f, meant)} />
      )}
      {compare && (
        <button type="button" className="link" disabled={state.mic !== "off"} onClick={() => game.sameToMe(meant)}>
          {t("try.same")}
        </button>
      )}
      {!watching && <Tomorrow slip={slip} />}
      {!watching && <KeepTry />}
    </div>
  );
}

/** Does this word come back tomorrow? Only what the account said is on the screen. */
function Tomorrow({ slip: { word, lang } }: { slip: RideSlip }) {
  const { state } = useGame();
  useSyncExternalStore(saves.watch, saves.get);
  const how = saves.how({ lang, meant: word.meant });
  if (!how) return null;
  return (
    <div className="tomorrow" data-how={how} role="status">
      <p>{t(how === "kept" ? "saved.kept" : "saved.failed", { word: word.meantRoman })}</p>
      {how === "failed" && (
        <button type="button" className="link" disabled={state.mic !== "off"} onClick={() => void saves.retry()}>
          {t("trouble.again")}
        </button>
      )}
    </div>
  );
}

/** A word that only sounded wrong alone, and was right when it was said once more. It was never a slip, and it is not on the
 *  bill. But the player learned it on this ride, so the end shows it. */
export function OnceCard() {
  const { state } = useGame();
  const watching = use(WatchContext);
  const once = state.cleared.at(-1);
  if (!once) return null;
  return (
    <div className="slip-card">
      <div>
        {watching ? <h2>haLLi was clear on the second try</h2> : (
          <>
            <h2>{t("once.title")}</h2>
            <p>{t("once.right")}</p>
          </>
        )}
      </div>
      <Proof word={once.word} report={once.report} />
      <div className="ab">
        <Play slip={once} what="before" label={t("ear.playBefore")} tone="unsure" />
        <Play slip={once} what="now" label={t("ear.playNow")} tone="right" />
      </div>
    </div>
  );
}

function Play({ slip, what, label, tone }: { slip: RideSlip; what: "before" | "now" | "right" | "miss"; label: string; tone: string }) {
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
