import { use, useEffect, useRef } from "react";
import type { Line } from "../contract";
import { inDoubt } from "../ear/doubt";
import { useGame } from "../game/live";
import { freshOver, hidden, pieceName, recallOf, type Fresh, type RideSlip } from "../game/store";
import { htmlLang, rich, t } from "../i18n";
import { openPage } from "../pages";
import { FilePick } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { TroubleCard } from "../parts/TroubleCard";
import { Proof } from "../parts/WordLines";
import type { Kept } from "../takes/box";
import { rowsOf, TwoTakes } from "../takes/TwoTakes";
import { TomorrowContext } from "../watch/context";
import { TomorrowEnd } from "../watch/TomorrowParts";

/** After the ride: the word that slipped, in a sentence that was not in the ride. To say the same word again is an echo. To
 *  say it right in a new sentence shows that the player has it. */
export function NewSentence({ fresh }: { fresh: Fresh }) {
  const { state } = useGame();
  const { trouble } = state;
  const { slip, end } = fresh;
  // The button that opened this step is gone, so the focus comes here.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [end === "right"]);
  const word = slip.word.meantRoman;
  const gap = hidden(fresh) ? recallOf(fresh)! : undefined;
  const practice = !("before" in slip);
  const demo = use(TomorrowContext) !== null;
  const open = "before" in slip && slip.open;
  const right = () => {
    if (demo) return `${word}: right today. Day ${fresh.days}!`;
    if ("before" in slip) return open || inDoubt(slip.word) ? t("ear.fixed", { meant: word }) : t("fresh.right");
    if (fresh.unsaved || !fresh.days) return t("ear.fixed", { meant: word });
    return fresh.days === 1 ? t("practice.first", { word }) : t("practice.days", { n: fresh.days, word });
  };
  return (
    <>
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("back")} onClick={() => history.back()}>
          <Icon name="back" />
        </button>
      </header>
      <section className="sheet fresh">
        {trouble ? (
          <div className="sheet-body">
            <TroubleCard trouble={trouble} />
          </div>
        ) : end === "right" ? (
          <>
            <div className="sheet-body centre">
              <h1 className="small" ref={title} tabIndex={-1}>
                {right()}
              </h1>
              {practice ? (
                <>
                  <Sentence line={fresh.line} meant={slip.word.meant} lang={htmlLang(slip.lang)} />
                  {fresh.then && (demo || fresh.now?.clip.live) && <ThenNow then={fresh.then} />}
                  {demo && <p className="note">One computer voice says both. Right three times in a row, and the word stops coming back.</p>}
                  {!demo && !fresh.shown && !fresh.tries && recallOf(fresh) && <p className="note">{t("fresh.memory")}</p>}
                  {fresh.unsaved && <p className="note">{t("practice.unsaved")}</p>}
                </>
              ) : open ? (
                // It was no slip, so there is no "before" to show. In the line of the ride it was not a new sentence either.
                slip.word.again && <p className="lead">{t("fresh.rightBody", { word })}</p>
              ) : (
                <>
                  <p className="lead">{t("fresh.rightBody", { word })}</p>
                  <Moment slip={slip} />
                  <p className="note">{t("fresh.kept", { word })}</p>
                </>
              )}
            </div>
            {demo ? (
              <TomorrowEnd />
            ) : (
              <div className="dock stack">
                <button type="button" className="btn main wide" onClick={() => history.back()}>
                  {t("fresh.done")}
                </button>
                <button type="button" className="link" onClick={() => openPage("sounds")}>
                  {t("won.sounds")}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="sheet-body centre">
              <h1 className="cue" ref={title} tabIndex={-1}>
                {gap ? rich("fresh.recall", { meaning: <strong>{gap}</strong> }) : t(open && !slip.word.again ? "fresh.again" : "fresh.title", { word })}
              </h1>
              <Sentence line={fresh.line} meant={slip.word.meant} lang={htmlLang(slip.lang)} gap={gap} />
              {demo && <p className="note">The game has three other sentences for this word. This one has a saved recording.</p>}
              <Says fresh={fresh} />
            </div>
            <Speak over={freshOver(fresh)} />
          </>
        )}
      </section>
    </>
  );
}

/** The sentence, with the one word that counts marked in both scripts. `gap`: only the meaning stands in its place. */
function Sentence({ line, meant, lang, gap }: { line: Line; meant: string; lang: string; gap?: string | undefined }) {
  const at = line.text.split(" ").findIndex((w) => w.replace(/[,.?!।]+$/, "") === meant);
  const marked = (text: string, inGap: string) =>
    text.split(" ").flatMap((w, i) => [i ? " " : "", i !== at ? w : gap ? <mark key="gap" className="gap">{inGap}</mark> : <mark key={i}>{w}</mark>]);
  return (
    <div className="hint">
      <p className="say">{marked(line.roman, `${gap}?`)}</p>
      <p className="say-own" lang={lang}>
        {marked(line.text, "?")}
      </p>
      {/* A player who reads this language has read it already. */}
      {line.meaning !== line.text && <p className="say-means">{line.meaning}</p>}
    </div>
  );
}

/** What the last try said. Only the near word is shown as wrong. */
function Says({ fresh }: { fresh: Fresh }) {
  const { state } = useGame();
  const { end, near, slip } = fresh;
  const over = freshOver(fresh);
  const word = <strong>{slip.word.meantRoman}</strong>;
  const fault = state.badFile ? "file.bad" : state.quiet ? "street.quiet" : null;
  return (
    <div className="fresh-says" role="status">
      {fresh.unsaved && <p className="note">{t("practice.unsaved")}</p>}
      {!fault && near && <Proof word={near.word} report={near.report} />}
      {fault ? (
        <p className="note">{t(fault)}</p>
      ) : (
        end && (
          <p className="note">
            {end === "near" && !("before" in slip) && near?.word.heard === slip.word.heard ? t("practice.near", { word: near.word.heardRoman }) :
             end === "near" ? t(over ? "ear.takesTime" : "slip.notYet") : over ? t("fresh.open") : end === "part" ? rich("fresh.part", { word }) : t("fresh.unsure")}
          </p>
        )
      )}
    </div>
  );
}

function Speak({ over }: { over: boolean }) {
  const { game, state } = useGame();
  const { mic, playing, fresh, slow } = state;
  const demo = use(TomorrowContext) !== null;
  const on = playing === "fresh line";
  const hear = fresh && hidden(fresh) ? (
    <button type="button" className="side" disabled={mic !== "off"} onClick={game.showFresh}>
      <Icon name="show" />
      {t("fresh.show")}
    </button>
  ) : (
    <button type="button" className="side" disabled={mic !== "off"} aria-pressed={on} onClick={() => void game.playFresh("line")}>
      <Icon name={on ? "stop" : "sound"} />
      {t("street.hearIt")}
    </button>
  );
  if (over)
    return (
      <div className="dock stack">
        <button type="button" className="btn main wide" onClick={() => history.back()}>
          {t("fresh.done")}
        </button>
      </div>
    );
  return (
    <div className="dock">
      <div className="controls">
        <span>{fresh && (hidden(fresh) || (fresh.line.audio ?? fresh.line.slow)) && hear}</span>
        {state.byFile ? (
          <FileTalk mic={mic} slow={slow} onFile={(f) => void game.useFile(f)} />
        ) : (
          <TalkButton mic={mic} slow={slow} onTap={() => void game.talkFresh()} max={10_000} label={demo ? "Let the learner say it" : t("hello.tap")} listening={demo ? "The learner speaks" : undefined} />
        )}
        <span>
          {state.screen === "practice" && !demo && !state.byFile && mic === "off" && (
            <FilePick className="side" onFile={(file) => void game.useFile(file)}>
              <Icon name="file" size={20} />
              {t("file.pick")}
            </FilePick>
          )}
          {(mic === "listening" || mic === "opening") && (
            <button type="button" className="side" onClick={game.cancelTalk}>
              <Icon name="close" />
              {t("street.cancel")}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/** Before and now, from the same ride. */
function Moment({ slip }: { slip: RideSlip }) {
  const { game, state } = useGame();
  const { word, lang } = slip;
  const before = pieceName(slip, "before");
  return (
    <TwoTakes
      lang={lang}
      first={{ label: t("fresh.before"), roman: word.heardRoman, text: word.heard, meaning: word.slip?.heardMeaning, tone: inDoubt(word) ? "unsure" : "wrong" }}
      last={{ label: t("fresh.now"), roman: word.meantRoman, text: word.meant, meaning: word.slip?.meantMeaning }}
      playing={state.playing === before ? "first" : state.playing === "fresh now" ? "last" : null}
      onPlay={(which) => void game.playFresh(which === "first" ? "before" : "now")}
    />
  );
}

/** The voice of an earlier day and the voice of today. */
function ThenNow({ then }: { then: Kept }) {
  const { game, state } = useGame();
  const demo = use(TomorrowContext) !== null;
  const rows = rowsOf(then, state.ui, t("then.today"), (day) => t("then.sounded", { day }));
  return (
    <TwoTakes
      title={demo ? "The learner, then and now" : t("then.title")}
      {...rows}
      {...(demo && { first: { ...rows.first, label: "Yesterday" } })}
      playing={state.playing === "fresh then" ? "first" : state.playing === "fresh now" ? "last" : null}
      onPlay={(which) => void game.playFresh(which === "first" ? "before" : "now")}
    />
  );
}
