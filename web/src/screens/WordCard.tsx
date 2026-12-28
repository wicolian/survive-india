import { useGame } from "../game/live";
import { change, columns, markMeant, newsOf, nextAim } from "../ear/aim";
import { inDoubt, canMishear } from "../ear/doubt";
import { evidence } from "../ear/listens";
import { canRetryPhrase, LATER_TRIES, showsScript, type Ear, type Heard as Sound } from "../game/store";
import { htmlLang, languageName, rich, t } from "../i18n";
import { CorrectionCard, MarkedWord } from "../parts/Correction";
import { FilePick } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { EarStrip } from "../parts/EarStrip";
import { Heard } from "../parts/HowHeard";
import { Proof, wordChoice } from "../parts/WordLines";

/** One word of the ride, in the look of every correction. `onCompare` and `onHow`: only in a recorded ride, which waits when
 *  the viewer looks closer. */
export function WordCard({ ear, onCompare, onHow }: { ear: Ear; onCompare?: ((right: boolean) => void) | undefined; onHow?: (() => void) | undefined }) {
  const { game, state } = useGame();
  const { report } = ear;
  const word = report.words[ear.open];
  if (!word) return null;
  const fixed = ear.fixed.includes(ear.open);
  const asks = inDoubt(word);
  const other = wordChoice(report, word);
  const slip = !other && word.verdict === "slip";
  // One try did not pass, and the ear may be the reason. Then the player compares.
  const tried = canMishear(report) && word.verdict === "unsure" && ear.tries > 0;
  const own = !!state.sample;
  const sound = (what: Sound, label: string, tone: "wrong" | "right" | "unsure") => ({
    label, tone, on: state.playing === what,
    onTap: () => (onCompare ? onCompare(what === "right") : void game.listenTo(what)),
  });
  const yours = word.verdict === "ok" ? "right" : other || asks || word.verdict === "unsure" ? "unsure" : "wrong";
  // A try of this one word did not pass.
  const missed = !fixed && !!ear.takes[ear.open] && !asks;
  const sounds = fixed
    ? [sound("before", t("ear.playBefore"), "wrong"), sound("yours", t("ear.playNow"), "right")]
    : [
        sound("yours", t(onCompare ? "sound.learner" : "ear.playYours"), yours),
        ...(own ? [sound("own", t("ear.playOwn"), "right")] : word.audio ? [sound("right", t(missed && !onCompare ? "say.slow" : "sound.need"), "right")] : []),
      ];
  // First how it is right, then the own try.
  if (tried) sounds.reverse();

  const meant = word.meantRoman;
  const whole = !onCompare && canRetryPhrase(ear);
  const attempt = ear.phrase?.at === ear.open ? ear.phrase : null;
  // The part to change, the same one over all tries until it is right.
  const aim = fixed || other || word.verdict === "ok" ? undefined : ear.aims?.[ear.open] ?? nextAim(undefined, word);
  const mark = aim && markMeant(word, aim);
  const onMark = sounds.find((s) => s.tone === "right")?.onTap;
  const label = state.mic === "off" ? t("ear.whole")
    : t(state.mic === "opening" ? "talk.opening" : state.mic === "listening" ? "talk.listening" : "talk.sending");
  const sayWhole = !whole ? null
    : state.byFile ? <FilePick className="link" disabled={state.mic !== "off"} onFile={(file) => void game.retryPhrase(file)}>{t("how.whole")}</FilePick>
    : (
      <button type="button" className="link" disabled={state.mic !== "off" && !(attempt && state.mic === "listening")} onClick={() => void game.retryPhrase()}>
        <Icon name={attempt && state.mic === "listening" ? "stop" : "mic"} size={18} />
        {state.mic === "off" ? t("listen.unsure") + ". " : ""}{label}
      </button>
    );
  // With no part to work on the line itself is the next step. With one, the line comes when the player says it.
  const line = whole && (attempt || !aim);
  const phrase = line ? (
    <p className="phrase-line">
      {report.words.map((w, i) => <span key={i}>{i ? " " : ""}{i !== ear.open ? w.meantRoman : mark ? <b><MarkedWord parts={mark} onTap={onMark} /></b> : <mark>{w.meantRoman}</mark>}</span>)}
    </p>
  ) : null;

  // What the last try was. Only what the ear reported.
  const came = aim && missed && slip ? { roman: word.heardRoman, columns: columns(word, aim) } : null;
  const thisTry = !aim || !missed || came ? null
    : sayWhole ? sayWhole
    : word.verdict === "missing" ? t("ear.missing", { meant })
    : t("ear.unsure");
  // Before the tip: what is new next to the try before.
  const said = came && aim ? newsOf(aim) : null;
  const next = said?.what === "next" && aim ? change(word, aim) : null;
  const news = !said || !mark ? null
    : said.what === "two" ? rich("ear.twoSounds", { part: <b>{mark[1]}</b> })
    : said.what === "unsure" ? rich("ear.unsureOf", { sound: <b>{said.sound}</b> })
    : next && rich("ear.oneMore", { done: <b>{aim!.done}</b>, right: <b>{next.right}</b>, wrong: next.wrong });
  const wayOut = ear.tries > 1 && ear.tries < LATER_TRIES && !ear.dropped && <> <span className="tip-line">{t("ear.orLater")}</span></>;

  const tip = fixed ? t("ear.fixed", { meant })
    : whole && attempt?.end ? t(attempt.end === "right" ? "ear.clear" : "fresh.open", { meant })
    : line ? sayWhole
    : other ? other
    : tried && ear.dropped && !whole ? t("try.open", { language: languageName(report.lang, state.ui) })
    : aim?.tip && (slip || missed) ? <>{news && <><span className="tip-line">{news}</span> </>}{aim.tip}{wayOut}</>
    : tried ? t("try.compare")
    : ear.dropped ? t("ask.dropped")
    : slip ? t("ask.line", { meant })
    : word.verdict === "missing" ? `${t("ear.missing", { meant })} ${t("ear.missingTip")}`
    : word.verdict === "unsure" ? `${t("ear.unsure")} ${t("ear.unsureTip", { meant })}`
    : t("ear.clear", { meant });
  const listens = (slip || word.verdict === "unsure") && !!(onHow || evidence(report, word));
  const several = report.words.length > 1;
  const lends = state.voice === "unasked" && !state.byFile && !fixed && slip && !asks;

  return (
    <div className="word-card" role="status">
      <CorrectionCard
        prompt={phrase} mark={mark} onMark={onMark} tried={thisTry} came={came} lang={report.lang} roman={meant} text={word.meant} script={showsScript(state, report.lang)} capital={!aim?.tip} meaning={word.slip?.meantMeaning}
        sounds={sounds} busy={state.mic !== "off"} tip={tip} fold={t("start.more")} onOpen={onHow}
        proof={(slip || listens || several) && (() => (
          <>
            {lends && (
              <button type="button" className="link" disabled={state.mic !== "off"} onClick={game.askVoice}>
                {t("ear.lend")}
              </button>
            )}
            {asks && <p>{t("ask.because")}</p>}
            {slip && <Proof word={word} report={report} />}
            {tried && word.heard && word.heard !== word.meant && (
              <p>{t("try.heard")} <b>{word.heardRoman}</b> <span lang={htmlLang(report.lang)}>{word.heard}</span></p>
            )}
            {listens && <Heard word={word} report={report} sarvam={state.turn?.sarvam} />}
            {several && <EarStrip report={report} open={ear.open} fixed={ear.fixed} onOpen={onCompare ? undefined : game.openWord} ready />}
          </>
        ))}
      />
    </div>
  );
}
