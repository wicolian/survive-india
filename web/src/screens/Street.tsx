import { use, useCallback, useEffect, useState } from "react";
import type { EarReport, HeardLine } from "../contract";
import { useGame } from "../game/live";
import { firstRed, gapAt, goalDone, goalOf, holds, justReached, LATER_TRIES, LONG_LINE, recalls, showsScript, takeOrBid } from "../game/store";
import { owesSorry } from "../game/tone";
import { whenHeld } from "../one-player";
import { htmlLang, languageName, t } from "../i18n";
import { CapitalHint } from "../parts/CapitalHint";
import { EarStrip } from "../parts/EarStrip";
import { Icon } from "../parts/Icon";
import { RideMeter } from "../parts/Made";
import { Meter } from "../parts/Meter";
import { useDrop } from "../parts/FilePick";
import { SayAgain } from "../parts/SayAgain";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { TroubleCard } from "../parts/TroubleCard";
import { Playback, RoadMeter } from "../watch/WatchParts";
import { WatchContext } from "../watch/context";
import { LINE_WORD } from "../watch/lines";
import { PickMeter, useNamed, YourPick, type Pick } from "../watch/YourPick";
import { gotUnsure, notHeard } from "./EarSays";
import { Choices, cueOf, meansWithGap, withGap } from "./RideLine";
import { Said } from "./Said";
import { WordCard } from "./WordCard";

/** The tiles of the whole line say what he heard. Of a line in the player's own words there are none, or only one word. */
const inTiles = (heard: HeardLine, report: EarReport | undefined) => !!report && report.words.length >= heard.text.trim().split(/\s+/).length;

/** One quiet line: the words that he acted on, so nobody has to guess who was wrong. */
function HeHeard({ heard, meaning, who, short, quiet }: { heard: HeardLine; meaning?: string; who: string; short: boolean; quiet: boolean }) {
  const { wrong } = heard;
  // English in the letters of the street reads like a mistake ("vil yu"), so there only what it says stands.
  const roman = (heard.english && meaning) || heard.roman;
  if (short && wrong && !quiet)
    return (
      <span className="caption-heard">
        {t("call.heard", { who })}: <mark>{wrong.roman}</mark>
        {wrong.meaning && ` (${wrong.meaning})`}
      </span>
    );
  // The meaning of the wrong word stands right after it, so nobody reads it as the meaning of the whole line.
  const [before, ...after] = wrong ? roman.split(wrong.roman) : [roman];
  return (
    <span className={quiet ? "sr" : "caption-heard"}>
      {t("call.heard", { who })}: {before}
      {wrong && after.length > 0 && (
        <>
          <mark>{wrong.roman}</mark>
          {wrong.meaning && ` (${wrong.meaning})`}
          {after.join(wrong.roman)}
        </>
      )}
      {!wrong && !heard.english && meaning && ` (${meaning})`}
    </span>
  );
}

export function Street() {
  const { game, state } = useGame();
  const { scene, turn, mode, mic, ear, trouble } = state;
  const watch = use(WatchContext);
  const watching = !!watch;
  const [paused, setPaused] = useState(false);
  const pause = (value: boolean) => {
    watch?.pause(value);
    setPaused(value);
  };
  // Another film started on the page around the ride, and the ride stopped.
  useEffect(() => (watching ? whenHeld(() => setPaused(true)) : undefined), [watching]);
  /** The viewer of a recorded ride says this line. */
  const [pick, setPick] = useState<Pick | null>(null);
  const named = useNamed(pick);
  const [picked, setPicked] = useState(false);
  const saying = named?.npc ?? state.saying;
  const [opened, setOpened] = useState<string | null>(null);
  /** The turn in which the player looks at all the answers. */
  const [choosing, setChoosing] = useState(-1);
  /** The turn in which the player picked one of the two answers to a price below the goal. */
  const [chose, setChose] = useState(-1);
  const onFile = useCallback((f: File) => void game.useFile(f), [game]);
  useDrop(state.byFile ? onFile : null);
  if (!scene) return null;

  const lang = htmlLang(scene.lang);
  const who = scene.npc.name;
  const script = showsScript(state, scene.lang);
  // In the language of the street a meaning would say the same thing twice.
  const native = state.ui === scene.lang;
  const line = turn?.say[state.hint];
  /** The word that the player finds alone stands as a gap, until they ask for it. */
  const riddle = !!line && recalls(line, state.seen);
  const known = riddle && state.lesson?.word === line.recall ? state.lesson?.meaning : undefined;
  const lesson = line && !riddle && holds(line.text, state.lesson) ? state.lesson : null;
  const choices = mode === "yours" && mic === "off" && choosing === turn?.turn;
  const sorry = owesSorry(turn);
  const below = goalOf(state), done = goalDone(state);
  /** He is below the goal: take the price, or bid once more? */
  const deal = mode === "yours" && mic === "off" && !choices && justReached(state) && chose !== turn?.turn ? takeOrBid(turn!.say) : null;
  // While the character answers, the cue says what the way of speaking did.
  const moved = mode === "npc" && turn?.tone === "polite" ? "tone.liked" : mode === "npc" && turn?.tone === "sorry" ? "tone.calm" : null;
  // He did not answer the line yet, so the player says it again. And the first line of a ride says how to talk at all.
  const priceOnly = mode === "yours" && !!turn?.askPrice;
  const puzzled = priceOnly || (mode === "yours" && !!turn?.misheard && !turn.misheard.answered);
  const first = mode === "yours" && turn?.turn === 0 && !state.byFile;
  const reviewing = mode === "review" && ear !== null;
  // Over the line stands only what the player has to know now. A plain turn has no cue: the button says what to do.
  const cue = watching ? "The learner says"
    : sorry ? t("tone.saySorry", { who })
    : moved ? t(moved, { who })
    : priceOnly ? t("street.priceOnly", { who })
    : riddle ? (known ? t("fresh.recall", { meaning: known }) : t("back.missing"))
    : lesson && !priceOnly ? t("street.lesson", { word: lesson.roman })
    : puzzled ? t("street.wholeLine", { who })
    : first ? t("street.yourTurn")
    : null;
  const word = ear?.report.words[ear.open];
  // Nothing is left to say again. A word that the ear could not tell can be tried again, but a question comes only once.
  const allDone = reviewing && (!!ear.dropped || (firstRed(ear.report.words) < 0 && word?.verdict !== "unsure"));
  // Many tries, and the word is still red: the way on is the main button.
  const later = reviewing && ear.tries >= LATER_TRIES && (word?.verdict === "slip" || word?.verdict === "missing");

  const canPick = watching && !watch.passed() && !trouble && (mode === "npc" || reviewing) && mic === "off" && word?.meant === LINE_WORD && word.verdict === "slip";

  // A red word is enough to look at. The grey ones wait until it is done.
  const unsure = ear && firstRed(ear.report.words) < 0 ? notHeard(ear.report) : null;
  // He understood the line with a word that we are not sure of: that is what counts, and it stands over the words.
  const calm = !!ear && !!turn && gotUnsure(ear.report, turn);
  const back = state.said?.remembered;

  const sheet = () => {
    if (trouble) return <TroubleCard key={trouble.code} trouble={trouble} />;
    if (mode === "boarding")
      return (
        <div className="boarding" role="status">
          <h1 className="small">{scene.goal}</h1>
          <p className="lead">{t(state.slow ? "street.slow" : "street.boarding", { who, role: scene.npc.role })}</p>
          <span className="progress" />
        </div>
      );
    if (ear)
      return (
        <>
          {reviewing ? (
            <WordCard key={ear.open} ear={ear} onCompare={watch ? (right) => { pause(true); watch.compare(right); } : undefined} onHow={watch ? () => pause(true) : undefined} />
          ) : (
            <>
              {calm && <p className="note got-it"><Icon name="check" size={18} /> {t("ear.gotYou", { who })}</p>}
              <EarStrip key={turn?.turn} report={ear.report} fixed={ear.fixed} calm={calm} />
            </>
          )}
          {/* First the red words. When they are done, the word that nobody could tell. */}
          {reviewing ? allDone && word?.verdict !== "unsure" && <p className="note unheard">{notHeard(ear.report)}</p> : (mode === "npc" || ear.dropped) && <p className="note unheard">{ear.dropped ? t("ask.dropped") : back ? t("back.right", { word: back }) : calm ? null : unsure}</p>}
        </>
      );
    if (line && choices)
      return (
        <Choices say={turn!.say} at={state.hint} lang={scene.lang} native={native} gapped={(l) => recalls(l, state.seen)}
          onPick={(i) => { game.pickHint(i); setChoosing(-1); }} />
      );
    if (line && deal)
      return (
        <>
          <p className="cue" data-tone="do" role="status">{t("goal.reached", { n: turn!.money.asked })}</p>
          <Choices say={deal.map((i) => turn!.say[i]!)} at={deal.indexOf(state.hint)} lang={scene.lang} native={native} gapped={(l) => recalls(l, state.seen)}
            onPick={(i) => { game.pickHint(deal[i]!); setChose(turn!.turn); }} />
        </>
      );
    if (line && mode !== "over")
      return (
        <div className="hint" key={line.id}>
          {cue ? <p className="cue" data-tone={sorry ? "sorry" : puzzled || first ? "do" : undefined}>{cue}</p> : <p className="sr">{t("street.youCanSay")}</p>}
          <p className="say">{riddle ? withGap(line, line.roman, known && !state.cue.taps ? "?" : cueOf(line, state.cue.taps), mode === "yours" && mic === "off" ? game.nextSound : undefined) : lesson ? line.roman.split(lesson.roman).flatMap((part, i) => (i ? [<mark key={i}>{lesson.roman}</mark>, part] : [part])) : line.roman}</p>
          <CapitalHint text={riddle ? line.roman.split(" ").toSpliced(gapAt(line), 1).join(" ") : line.roman} />
          {script && <p className="say-own" lang={lang}>{riddle ? withGap(line, line.text) : line.text}</p>}
          {!native && <p className="say-means">{riddle ? meansWithGap(line, known) : line.meaning}</p>}
          <button
            type="button"
            className="script"
            aria-pressed={script}
            aria-label={t("street.script", { language: languageName(scene.lang, state.ui) })}
            onClick={() => game.setScript(!script)}
          >
            <span>{languageName(scene.lang, state.ui)}</span>
          </button>
        </div>
      );
    return null;
  };

  const caption = !!saying && !trouble && !puzzled && (pick ? pick !== "right" || !!named : !reviewing);
  const heard = !trouble && mode !== "boarding" && turn?.heard;
  // What he heard is about the last line. It stands there until he answers, the tiles show it too, and in the player's turn it is gone. A tap on his words brings it back.
  const again = !!saying && opened === saying.id;
  const quiet = !!heard && !again && !puzzled && (mode === "yours" || (mode === "npc" && inTiles(heard, ear?.report)) || (reviewing && !heard.wrong && !ear.fixed.includes(ear.open)));
  const meaning = heard ? (heard.meaning ?? (state.means?.text === heard.text ? state.means.meaning : undefined)) : undefined;
  const heHeard = heard && (!heard.english || !!meaning) && <HeHeard heard={heard} meaning={meaning} who={who} short={!again} quiet={quiet} />;

  // The last line of a ride wants no answer.
  const talking = mode === "yours" || (mode === "npc" && !ear && turn?.stage === "talk");

  return (
    <>
      <header className="top on-street">
        <button type="button" className="round" aria-label={t("street.leave")} onClick={() => history.back()}>
          <Icon name="close" />
        </button>
        <RideMeter />
        {pick ? <PickMeter pick={pick} who={who} /> : watching ? <RoadMeter /> : <Meter asked={turn?.money.asked ?? 0} was={state.quoted} who={who} saved={state.saved}
          goal={below !== null && (done || turn?.stage === "talk") ? { below, done } : undefined} />}
      </header>

      <div className="caption on-street" aria-live="polite">
        {turn?.day && <span className="day-sign">{t(`day.${turn.day}`)}</span>}
        {!caption && heHeard && <div className="caption-box">{heHeard}</div>}
        {caption && saying && (
          <button
            type="button"
            key={named ? "he names it" : pick === "wrong" ? "he heard it" : saying.id}
            data-long={saying.text.length > LONG_LINE || undefined}
            onClick={() => {
              if (watch) { pause(true); watch.caption(saying); return; }
              setOpened(saying.id);
              void game.listenTo("npc");
            }}
          >
            {heHeard}
            {(script || native) && <span className="caption-line" lang={lang}>{saying.text}</span>}
            {!native && <span className="caption-means">{saying.meaning}</span>}
            {state.tapToHear && (
              <span className="caption-more">
                <Icon name="sound" size={18} /> {t("street.tapToHear")}
              </span>
            )}
          </button>
        )}
        {state.said && turn && mode === "yours" && !trouble && !watching && !(puzzled && heHeard) && !state.quiet && !state.early && !state.badFile && (
          <Said said={state.said} turn={turn} who={who} gone={mic !== "off"} />
        )}
      </div>

      <section className="sheet street" data-mode={mode} data-review={reviewing || undefined} data-letters={script || undefined}>
        {/* It stays there under the choice, so the tiles do not turn again when the ride goes on. */}
        <div className="sheet-body" inert={pick !== null}>{sheet()}</div>
        {pick && <YourPick who={who} word={word} pick={pick} onPick={setPick} onClose={() => { setPick(null); setPicked(true); pause(false); }} />}
        {watching && !pick && mode !== "boarding" && (
          <Playback focus={picked} paused={paused} onPause={pause} onTry={canPick ? () => { watch.hold(); setPick("open"); } : undefined} />
        )}
        {!watching && !trouble && mode !== "boarding" && (
          // At the end it stays, so the words and the picture do not jump while he drives off.
          <div className="dock" data-over={(mode === "over" && turn?.stage === "won") || undefined}>
            {state.early && mode === "yours" && mic === "off" && (
              <p className="note" role="status">{t("street.early")}</p>
            )}
            {(state.quiet || state.badFile) && (
              <p className="note" role="status">
                {t(state.badFile ? "file.bad" : "street.quiet")}
              </p>
            )}
            {state.byFile && mode === "yours" && turn?.turn === 0 && !state.badFile && !state.quiet && (
              <p className="note">{t("file.how")}</p>
            )}
            {reviewing && ear.takes[ear.open]?.computer && <p className="note" role="status">{t("file.notCounted")}</p>}
            {allDone ? (
              <button type="button" className="btn main wide" onClick={game.carryOn} autoFocus>
                {t("street.carryOn")}
              </button>
            ) : later ? (
              <div className="stack two">
                <button type="button" className="btn main wide" onClick={game.carryOn}>
                  {t("try.later")}
                </button>
                <SayAgain word={word!.meantRoman} byFile={state.byFile} mic={mic} onTap={game.talk} onFile={onFile} />
              </div>
            ) : (
              <div className="controls">
                <span>
                  {state.byFile && (reviewing ? word?.audio : (line?.audio ?? line?.slow)) ? (
                    <button
                      type="button"
                      className="side"
                      disabled={mic !== "off" || (mode !== "yours" && !reviewing)}
                      onClick={() => void (reviewing ? game.voiceWord() : game.voiceLine())}
                    >
                      <Icon name="voice" />
                      {t("file.voice")}
                    </button>
                  ) : talking && line && (line.slow ?? line.audio) && (
                    <button
                      type="button"
                      className="side"
                      disabled={mic !== "off" || mode !== "yours"}
                      onClick={() => void game.listenTo("hint")}
                    >
                      <Icon name={state.playing === "hint" ? "stop" : "sound"} />
                      {t("street.hearIt")}
                    </button>
                  )}
                </span>
                {state.byFile ? (
                  <FileTalk
                    mic={mic}
                    slow={state.slow}
                    onFile={onFile}
                    disabled={mode !== "yours" && !reviewing}
                    label={state.playing === "voice" ? t(reviewing ? "file.voice" : "file.voiceSays") : reviewing && word ? t("file.word", { word: word.meantRoman }) : mode === "over" ? t("lost.title", { who }) : mode === "npc" ? t("street.listen", { who }) : undefined}
                  />
                ) : (
                <TalkButton
                  key={reviewing ? "word" : "line"}
                  mic={mic}
                  slow={state.slow}
                  max={reviewing ? 5000 : 10_000}
                  onTap={game.talk}
                  disabled={!talking && !reviewing}
                  label={
                    reviewing && word
                      ? t("street.sayAgain", { word: word.meantRoman })
                      : talking
                        ? t("lab.tap")
                        : t(mode === "over" ? "lost.title" : "street.listen", { who })
                  }
                />
                )}
                <span>
                  {mic === "listening" || mic === "opening" ? (
                    <button type="button" className="side" onClick={game.cancelTalk}>
                      <Icon name="close" />
                      {t("street.cancel")}
                    </button>
                  ) : reviewing ? (
                    <button type="button" className="side" onClick={game.carryOn}>
                      <Icon name="on" />
                      {t("street.carryOn")}
                    </button>
                  ) : talking && !deal && (turn?.say.length ?? 0) > 1 ? (
                    <button type="button" className="side" disabled={mic !== "off" || mode !== "yours"} aria-expanded={choices} onClick={() => setChoosing(choices ? -1 : turn!.turn)}>
                      <Icon name="next" />
                      {t("street.choose")}
                    </button>
                  ) : null}
                </span>
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
