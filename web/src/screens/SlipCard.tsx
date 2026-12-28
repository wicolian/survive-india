import { use, useState, useSyncExternalStore } from "react";
import { WatchContext } from "../watch/context";
import { canMishear, inDoubt } from "../ear/doubt";
import { saves } from "../game/saves";
import { pieceName, type RideSlip } from "../game/store";
import { useGame } from "../game/live";
import { htmlLang, languageName, t } from "../i18n";
import { CorrectionCard, CorrectionFrame, type Sound } from "../parts/Correction";
import { Icon } from "../parts/Icon";
import { SayAgain } from "../parts/SayAgain";
import { Compared, Proof } from "../parts/WordLines";
import { KeepTry } from "../takes/KeepTry";
import { TwoTakes } from "../takes/TwoTakes";
import { anyBack, WonBack } from "./WonBack";

/** The end of the ride: one slip in the look of every correction, and one more try. A word that is not fixed yet comes first. */
export function SlipCard({ watching = false }: { watching?: boolean }) {
  const { game, state } = useGame();
  const play = useSounds();
  // The choice stays when the word gets fixed here.
  const [first] = useState(() => state.slips.find((s) => !s.fixed) ?? state.slips.at(-1));
  if (!first) return null;
  const { meant } = first.word;
  const slip = state.slips.find((s) => s.word.meant === meant);
  if (!slip) {
    // A retry can leave the word open. Its clips are still on this tab.
    const open = state.doubts.find((s) => s.word.meant === meant);
    const tip = <span role="status">{t("try.open", { language: languageName(first.lang, state.ui) })}</span>;
    return (
      <div className="end-card">
        {open?.miss ? (
          <CorrectionFrame text={meant} tip={tip}><Attempts slip={open} /></CorrectionFrame>
        ) : (
          <CorrectionCard lang={first.lang} roman={first.word.meantRoman} text={meant} sounds={[]} busy={false} tip={tip} />
        )}
      </div>
    );
  }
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
    : compare ? t("try.compare")
    : miss && !certainMiss(slip) ? t("ear.unsure")
    : state.again === "not yet" ? t("slip.notYet")
    : state.again === "later" ? t("ear.takesTime")
    : (word.slip?.tip ?? t("ask.line", { meant: word.meantRoman }));
  const good = slip.now ? play(slip, "now", t("ear.playNow"), "right") : word.audio ? play(slip, "right", t("sound.need"), "right") : null;
  const before = play(slip, "before", t(slip.now ? "ear.playBefore" : soft ? "try.yours" : "ear.playYours"), soft ? "unsure" : "wrong");
  const busy = state.mic !== "off";
  const tip = <span role="status">{says}</span>;
  const proof = compare
    ? !!miss.word.heard && miss.word.heard !== meant && (() => <Compared word={miss.word} report={slip.report} />)
    : () => <Proof word={word} report={slip.report} />;
  const attempts = !watching && !!(slip.now || miss);
  const target = <><b>{word.meantRoman}</b> <span lang={htmlLang(slip.lang)}>{meant}</span> {word.slip?.meantMeaning}</>;

  return (
    <div className="end-card">
      {attempts && !fixed ? (
        <h2 className="cue">
          {good ? (
            <button type="button" className="retry-target" aria-pressed={good.on} disabled={busy} onClick={good.onTap}>
              <Icon name={good.on ? "stop" : "sound"} size={18} />
              {target}
            </button>
          ) : target}
        </h2>
      ) : fixed && !watching && state.slips.every((s) => s.fixed) && anyBack(state) ? <WonBack />
        : <h2 className="cue">{watching && fixed ? "The slip, and the fix" : heading}</h2>}
      {attempts ? (
        <CorrectionFrame text={meant} tip={tip} proof={proof}>
          <Attempts slip={slip} />
        </CorrectionFrame>
      ) : (
        <CorrectionCard
          lang={slip.lang} roman={word.meantRoman} text={meant} meaning={word.slip?.meantMeaning}
          sounds={good ? [before, good] : [before]} busy={busy} tip={tip} proof={proof}
        />
      )}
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

function certainMiss(slip: RideSlip) {
  const w = slip.miss?.word;
  return w?.verdict === "slip" && !!w.heard && w.heard !== slip.word.meant && !inDoubt(w) && !canMishear(slip.report) && !slip.open;
}

/** Play only the player's clips here. The example is a separate action above them. */
function Attempts({ slip }: { slip: RideSlip }) {
  const { game, state } = useGame();
  const { word, now, miss } = slip;
  const last = now ? "now" : "miss";
  const uncertain = !now && !certainMiss(slip);
  const heard = miss?.word;
  const known = heard?.heard && heard.heard !== word.meant && heard.verdict !== "missing";
  const meaning = heard?.slip?.heardMeaning ?? (heard?.heard === word.heard ? word.slip?.heardMeaning : undefined);
  return (
    <TwoTakes
      lang={slip.lang}
      busy={state.mic !== "off"}
      first={{
        label: t("ear.playBefore"), roman: word.heardRoman, text: word.heard, meaning: word.slip?.heardMeaning,
        tone: slip.open || inDoubt(word) || canMishear(slip.report) ? "unsure" : "wrong",
      }}
      last={{
        label: t("ear.playNow"),
        roman: now ? word.meantRoman : known ? heard.heardRoman : t("listen.unsure"),
        text: now ? word.meant : known ? heard.heard : "",
        meaning: now ? word.slip?.meantMeaning : known ? meaning : undefined,
        tone: now ? "right" : uncertain ? "unsure" : "wrong",
      }}
      playing={state.playing === pieceName(slip, "before") ? "first" : state.playing === pieceName(slip, last) ? "last" : null}
      onPlay={(which) => void game.playSlip(slip, which === "first" ? "before" : last)}
    />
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
      {!watching && anyBack(state) ? <WonBack /> : <h2 className="cue">{watching ? "haLLi was clear on the second try" : t("once.title")}</h2>}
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
