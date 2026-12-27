import { use, useState, useSyncExternalStore } from "react";
import { WatchContext } from "../watch/context";
import { canMishear } from "../ear/doubt";
import { saves } from "../game/saves";
import { pieceName, type RideSlip } from "../game/store";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";
import { CorrectionCard, type Sound } from "../parts/Correction";
import { SayAgain } from "../parts/SayAgain";
import { Compared, Proof } from "../parts/WordLines";
import { KeepTry } from "../takes/KeepTry";

/** The end of the ride: one slip in the look of every correction, and one more try. A word that is not fixed yet comes first. */
export function SlipCard({ watching = false }: { watching?: boolean }) {
  const { game, state } = useGame();
  const play = useSounds();
  // The choice stays when the word gets fixed here.
  const [first] = useState(() => state.slips.find((s) => !s.fixed) ?? state.slips.at(-1));
  if (!first) return null;
  const { meant } = first.word;
  const slip = state.slips.find((s) => s.word.meant === meant);
  if (!slip)
    // It went to the list of words that nobody could tell.
    return (
      <div className="end-card">
        <CorrectionCard lang={first.lang} roman={first.word.meantRoman} text={meant} sounds={[]} busy={false}
          tip={<span role="status">{t("try.open", { language: languageName(first.lang, state.ui) })}</span>} />
      </div>
    );
  const { word, fixed, miss } = slip;
  const soft = canMishear(slip.report);
  const who = state.scene?.npc.name;
  const heard = word.verdict === "slip" && word.proof === "together" && !slip.open && word.slip?.meantMeaning && word.slip.heardMeaning;
  const heading = fixed ? t("slip.fixed") : who && heard ? t("slip.heard", { who, meaning: heard }) : t("slip.takeHome");
  const compare = soft && !fixed && miss;
  const says = state.trouble ? t(`trouble.${state.trouble.code}.title`)
    : state.badFile ? t("file.bad")
    : state.quiet ? t("street.quiet")
    : fixed ? t("ear.fixed", { meant: word.meantRoman })
    : state.again === "not yet" ? t(compare ? "try.compare" : "slip.notYet")
    : state.again === "later" ? t("ear.takesTime")
    : compare ? t("try.compare")
    : (word.slip?.tip ?? t("ask.line", { meant: word.meantRoman }));
  const good = slip.now ? play(slip, "now", t("ear.playNow"), "right") : word.audio ? play(slip, "right", t("sound.need"), "right") : null;
  const bad = compare
    ? play(slip, "miss", t("try.yours"), "unsure")
    : play(slip, "before", t(slip.now ? "ear.playBefore" : soft ? "try.yours" : "ear.playYours"), soft ? "unsure" : "wrong");
  // To compare: first how it is right, then the own try.
  const sounds = (compare ? [good, bad] : [bad, good]).filter((s) => s !== null);

  return (
    <div className="end-card">
      <h2 className="cue">{watching && fixed ? "The slip, and the fix" : heading}</h2>
      <CorrectionCard
        lang={slip.lang} roman={word.meantRoman} text={word.meant} meaning={word.slip?.meantMeaning}
        sounds={sounds} busy={state.mic !== "off"} tip={<span role="status">{says}</span>}
        proof={compare ? !!miss.word.heard && miss.word.heard !== meant && (() => <Compared word={miss.word} report={slip.report} />) : () => <Proof word={word} report={slip.report} />}
      />
      {!fixed && !watching && (
        <SayAgain quiet word={word.meantRoman} byFile={state.byFile} mic={state.mic} onTap={() => void game.talkAgain(meant)} onFile={(f) => void game.useFile(f, meant)} />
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
 *  bill. But the player learned it on this ride, so the end shows it. One word is enough for this screen: a slip goes first. */
export function OnceCard() {
  const { state } = useGame();
  const play = useSounds();
  const watching = use(WatchContext);
  const once = state.cleared.at(-1);
  if (!once || state.slips.length) return null;
  return (
    <div className="end-card">
      <h2 className="cue">{watching ? "haLLi was clear on the second try" : t("once.title")}</h2>
      <CorrectionCard
        lang={once.lang} roman={once.word.meantRoman} text={once.word.meant} meaning={once.word.slip?.meantMeaning}
        sounds={[play(once, "before", t("ear.playBefore"), "unsure"), play(once, "now", t("ear.playNow"), "right")]}
        busy={state.mic !== "off"} tip={t("once.right")} proof={() => <Proof word={once.word} report={once.report} />}
      />
    </div>
  );
}

/** The sounds of a slip that this device still has. */
function useSounds() {
  const { game, state } = useGame();
  return (slip: RideSlip, what: "before" | "now" | "right" | "miss", label: string, tone: Sound["tone"]): Sound => ({
    label, tone, on: state.playing === pieceName(slip, what), onTap: () => void game.playSlip(slip, what),
  });
}
