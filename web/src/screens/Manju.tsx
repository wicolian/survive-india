import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { chime } from "../audio/chime";
import { MicError } from "../audio/recorder";
import { keep } from "../game/first";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";
import { NetError } from "../net/transport";
import { closePage, openPage, swapPage, usePart } from "../pages";
import { Icon } from "../parts/Icon";
import { dial, replay, type HangUp, type Hears, type Said } from "../phone/line";
import { Map } from "../phone/Map";
import { answerTo, clock, found, gist, moves, type Spot } from "../phone/read";
import { CALLS } from "../phone/recorded";
import { useRoman } from "../phone/roman";
import { Check } from "../phone/Check";
import { CallTurns, type Take } from "../phone/turns";
import { KANNADA, TONGUES, tongueOf, type Tongue, type Way } from "../phone/tongues";

type Stage = "rings" | "opening" | "talk" | "after";

/** His last words are longer than the line about them. Then the call ends. */
const LAST_WORDS_MS = 4200;

/** Manju phones you, live, on Sarvam Voice Agents. He listens all the time and can be interrupted, like on a real phone. */
export function Manju() {
  /** The address says the language, so a link can open the call in Hindi. */
  const { scene } = useGame().state;
  const tongue = tongueOf(usePart()) ?? tongueOf(scene?.lang ?? "") ?? KANNADA;
  return <Phone key={tongue.lang} tongue={tongue} />;
}

export function Phone({ tongue, pickUp, close = closePage }: {
  tongue: Tongue;
  pickUp?: Ref<() => void>;
  close?: () => void;
}) {
  const { game, state } = useGame();
  const [turns] = useState(() => new CallTurns());
  const [take, setTake] = useState<Take | null>(null);
  const { lang, lines: help } = tongue;
  const own = lang.slice(0, 2);
  const spell = useRoman();
  const roman = (text: string) => spell(text, lang);
  const [stage, setStage] = useState<Stage>("rings");
  const [recorded, setRecorded] = useState(false);
  const [lines, setLines] = useState<Said[]>([]);
  const [spot, setSpot] = useState<Spot>("gate");
  const [turn, setTurn] = useState<Said["who"] | null>(null);
  const [seconds, setSeconds] = useState(0);
  /** The recorded call waits at the temple or at the pump until the player says which way. */
  const [asks, setAsks] = useState(false);
  /** After a wrong turn in the recorded call the same corner comes once more, with his words only. `first` is the way the player went. */
  const [blind, setBlind] = useState(false);
  const [first, setFirst] = useState<Way | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const map = useRef<HTMLDivElement>(null);
  const hangUp = useRef<HangUp | null>(null);
  const ears = useRef<Hears | null>(null);
  /** A call that is over, or that we left, must not touch the next one. */
  const calls = useRef(0);

  useEffect(() => {
    const release = () => {
      calls.current++;
      hangUp.current?.();
      hangUp.current = null;
      turns.clear();
      game.speaker.stop();
    };
    // A page in the back/forward cache may never unmount.
    const hide = () => {
      release();
      setTake(null);
      setStage("rings");
      setLines([]);
    };
    addEventListener("pagehide", hide);
    return () => {
      removeEventListener("pagehide", hide);
      release();
    };
  }, [game, turns]);
  useEffect(() => {
    if (stage !== "talk" || asks) return;
    const from = Date.now() - seconds * 1000;
    const timer = setInterval(() => setSeconds((Date.now() - from) / 1000), 250);
    return () => clearInterval(timer);
  }, [stage, asks]);

  useImperativeHandle(pickUp, () => () => void answer(true));

  const answer = async (live: boolean, recall = false, reason: string | null = null): Promise<void> => {
    const mine = ++calls.current;
    const here = () => mine === calls.current;
    hangUp.current?.();
    hangUp.current = null;
    game.speaker.stop();
    game.speaker.unlock();
    turns.clear();
    setTake(null);
    setWrong(reason);
    setLines([]);
    setSpot("gate");
    setTurn(null);
    setSeconds(0);
    setAsks(false);
    setBlind(recall);
    setFirst(null);
    setRecorded(!live);
    setStage(live ? "opening" : "talk");
    let answered = false;
    let greeted = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const fallback = (why = t("trouble.server.title")) => {
      if (here()) void answer(false, false, why);
    };
    const hears: Hears = {
      said: (line) => {
        if (!here()) return;
        if (line.who === "manju") {
          greeted = true;
          clearTimeout(waiting);
        }
        setStage("talk");
        setLines((all) => [...all, line]);
        if (line.who === "you") {
          if (live && !answered && line.text.trim()) {
            keep("answeredCall", true);
            answered = true;
          }
          if (live) turns.said(line.text, tongue);
          return;
        }
        setSpot((from) => moves(line.text, from, tongue));
        if (!found(line.text, tongue)) return;
        chime("good");
        if (live) setTimeout(() => here() && hangUp.current?.(), LAST_WORDS_MS);
      },
      turn: (who) => here() && setTurn(who),
      hearing: (who) => here() && turns.turn(who),
      level: (who, level) => here() && map.current?.style.setProperty(who === "you" ? "--you" : "--manju", level.toFixed(2)),
      asks: () => {
        if (!here()) return;
        setTurn(null);
        setAsks(true);
      },
      over: () => {
        if (!here()) return;
        clearTimeout(waiting);
        if (live && !greeted) return fallback();
        calls.current++;
        hangUp.current = null;
        game.speaker.stop();
        setTake(turns.best());
        turns.clear();
        chime("hang");
        setStage("after");
      },
    };
    ears.current = hears;
    if (recall) {
      setSpot("temple");
      hangUp.current = hears.over;
      return hears.asks();
    }
    if (!live) return void (hangUp.current = replay(CALLS[lang], hears, game.speaker));
    const controller = new AbortController();
    waiting = setTimeout(() => fallback(t("trouble.late.title")), 12_000);
    hangUp.current = () => {
      clearTimeout(waiting);
      controller.abort();
    };
    try {
      const stop = await dial(tongue, hears, (pcm) => here() && turns.input(pcm), controller.signal);
      if (!here()) return stop();
      hangUp.current = () => {
        clearTimeout(waiting);
        stop();
      };
    } catch (e) {
      if (e instanceof MicError) fallback(t(`trouble.${e.problem}.title`));
      else if (e instanceof NetError && e.failure === "budget") fallback(t("trouble.budget.title"));
      else fallback(t(e instanceof NetError && e.failure === "offline" ? "trouble.offline.title" : "trouble.server.title"));
    }
  };

  const go = (way: Way) => {
    setFirst((was) => was ?? way);
    setAsks(false);
    hangUp.current = replay(CALLS[lang], ears.current!, game.speaker, way);
  };

  const leave = () => {
    if (stage === "opening") {
      calls.current++;
      hangUp.current?.();
      hangUp.current = null;
      if (pickUp) return close();
      return setStage("rings");
    }
    hangUp.current?.();
  };

  const header = (
    <header className="top on-street">
      <button type="button" className="round" aria-label={t("back")} onClick={close}>
        <Icon name="close" />
      </button>
      {recorded && stage === "talk" && <span className="chip">{t("manju.recorded")}</span>}
      {(stage === "talk" || stage === "after") && (
        <span className="chip line-clock" role="timer">
          {clock(seconds)}
        </span>
      )}
    </header>
  );

  // A player who reads the screen in the language of the call knows these words.
  const recall =
    recorded && lang !== state.ui && (blind || first === "right")
      ? { right: blind && first ? first === "left" : null, word: roman(tongue.ways.left) || tongue.ways.left, go: () => void answer(false, true) }
      : null;
  if (stage === "after")
    return (
      <main className="play line" data-stage="after">
        <Map at={map} spot={spot} talks={null} tongue={tongue} />
        {header}
        <After lines={lines} won={lines.some((l) => l.who === "manju" && found(l.text, tongue))} tongue={tongue} take={take} seconds={seconds} recorded={recorded} roman={roman} again={() => void answer(true)} recall={recall} />
      </main>
    );

  if (stage === "opening") return (
    <main className="play line" data-stage={stage}>
      <Map at={map} spot="gate" talks={null} tongue={tongue} />
      {header}
      <section className="sheet">
        <div className="sheet-body centre">
          <h1 className="small" role="status">{t("manju.opening")}</h1>
          <p className="lead">{t("manju.job")}</p>
        </div>
        <div className="dock stack"><button type="button" className="link" onClick={leave}>{t("street.cancel")}</button></div>
      </section>
    </main>
  );
  if (stage !== "talk")
    return (
      <main className="play line" data-stage={stage}>
        <Map at={map} spot="gate" talks={null} tongue={tongue} />
        {header}
        <section className="sheet">
          <div className="sheet-body">
            <h1 className="small">{t("manju.title")}</h1>
            <div className="seg line-tongues" role="group" aria-label={t("manju.tongue")}>
              {TONGUES.map((x) => (
                <button type="button" key={x.lang} aria-pressed={x === tongue} onClick={() => swapPage("manju", x.lang)}>
                  {languageName(x.lang, state.ui)}
                </button>
              ))}
            </div>
            <p className="lead">{t("manju.job")}</p>
            <ul className="line-help">
              {help.map(({ own, means, sound }) => (
                <li key={sound}>
                  <button type="button" onClick={() => (game.speaker.unlock(), void game.speaker.play(sound))}>
                    <Icon name="sound" />
                    <span>
                      <b>{roman(own) || own}</b>
                      <small>{t(means)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="dock stack two">
            <p className="line-terms">{t("manju.terms")}</p>
            <button type="button" className="btn main wide line-answer" onClick={() => void answer(true)}>
              <Icon name="phone" />
              {t("manju.answer")}
            </button>
            <button type="button" className="btn wide" onClick={() => void answer(false)}>
              {t("manju.listen")}
            </button>
          </div>
        </section>
      </main>
    );

  const his = lines.findLast((l) => l.who === "manju");
  const yours = lines.findLast((l) => l.who === "you");
  const about = his && gist(his.text, tongue);
  const over = about === "manju.saysFound";
  return (
    <main className="play line" data-stage="talk">
      <Map at={map} spot={spot} talks={turn} tongue={tongue} />
      {header}
      <div className="caption on-street">
        {his && (
          <div className="caption-box" key={lines.indexOf(his)} aria-live="polite">
            <span className="caption-line" lang={own}>
              {his.text}
            </span>
            <span className="line-roman">{roman(his.text)}</span>
            {about && <span className="caption-means">{t(about, { language: languageName(lang, state.ui) })}</span>}
          </div>
        )}
      </div>
      <section className="sheet street">
        <div className="sheet-body">
          {wrong && !asks && lines.length <= 1 && <p className="note" role="status">{wrong}</p>}
          <p className="line-turn" data-who={asks ? "you" : (turn ?? undefined)} role="status">
            {t(asks ? (blind ? "manju.sendLeft" : "manju.which") : turn === "you" ? (recorded ? "manju.theirTurn" : "manju.yourTurn") : "manju.hisTurn")}
          </p>
          {asks ? (
            <div className="ab line-ways">
              {(blind ? (["right", "left"] as const) : (["left", "right"] as const)).map((way) => (
                <button type="button" key={way} className="ab-button" data-tone="unsure" onClick={() => go(way)}>
                  <b>{roman(tongue.ways[way]) || tongue.ways[way]}</b>
                  {!blind && <small>{t(`manju.${way}`)}</small>}
                </button>
              ))}
            </div>
          ) : yours && !recorded ? (
            <>
              <p className="line-heard" key={lines.indexOf(yours)}>
                {t("manju.heard")} <b>{roman(yours.text) || yours.text}</b>
              </p>
              {!over && (
                <ul className="line-crib" data-next aria-label={t("street.youCanSay")}>
                  {[help[answerTo(his?.text ?? "", spot, tongue)]!, help[2]!].map(({ own, means }) => (
                    <li key={own}>
                      <b>{roman(own) || own}</b> <span>{t(means)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : yours ? (
            <div className="hint" key={lines.indexOf(yours)}>
              <p className="cue">{t("manju.heard")}</p>
              <p className="say heard">{roman(yours.text) || yours.text}</p>
              <p className="say-own" lang={own}>
                {yours.text}
              </p>
            </div>
          ) : (
            <ul className="line-crib">
              {help.map(({ own, means }) => (
                <li key={own}>
                  <b>{roman(own) || own}</b> <span>{t(means)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="dock">
          <button type="button" className="btn wide line-hang" onClick={leave}>
            <Icon name="phone" />
            {t("call.end")}
          </button>
        </div>
      </section>
    </main>
  );
}

/** The corner once more, from memory. `right` is null before the player tried. */
interface Recall {
  right: boolean | null;
  word: string;
  go: () => void;
}

function After({ lines, won, tongue, take, seconds, recorded, roman, again, recall }: {
  lines: Said[];
  won: boolean;
  tongue: Tongue;
  take: Take | null;
  seconds: number;
  recorded: boolean;
  roman: (text: string) => string;
  again: () => void;
  recall: Recall | null;
}) {
  const lang = tongue.lang.slice(0, 2);
  const understood = won && !recorded;
  const tries = recall && !recall.right;
  const title = recall?.right != null
    ? t(recall.right ? "manju.recalled" : "manju.notYet", { word: recall.word })
    : t(understood ? "manju.wonHow" : won ? "manju.won" : "manju.lost", { time: clock(seconds) });
  const summary = (stage: "call" | "practice" | "clear") => (
    <>
      <h1 className="small" aria-live="polite">{stage === "clear" ? t("manju.clear") : title}</h1>
      {!understood && stage === "call" && <p className="lead">{t(recall?.right === null ? "manju.recallWhy" : recorded ? "manju.wasRecorded" : "manju.lostHow")}</p>}
      {lines.length > 0 && (
        <details className="why" key={stage}>
          <summary>{t("manju.transcript")}</summary>
          {understood && <p>{t("manju.won", { time: clock(seconds) })}</p>}
          <ol className="line-said-all">
            {lines.map(({ who, text }, i) => (
              <li key={i} data-who={who}>
                <span lang={lang}>{text}</span>
                <small>{roman(text)}</small>
              </li>
            ))}
          </ol>
        </details>
      )}
    </>
  );
  if (!recorded) return (
    <section className="sheet won line-check">
      <Check take={take} tongue={tongue} roman={roman} again={again} summary={summary} />
    </section>
  );
  return (
    <section className="sheet won">
      <div className="sheet-body centre">{summary("call")}</div>
      <div className="dock stack">
        {tries && (
          <button type="button" className="btn main wide" onClick={recall.go}>
            {t("manju.recall")}
          </button>
        )}
        <button type="button" className={tries ? "link" : "btn main wide"} onClick={again}>
          <Icon name="phone" />
          {t("manju.nowYou")}
        </button>
        {!tries && (
          <button type="button" className="link" onClick={() => openPage("ear")}>
            {t("manju.checkSounds")}
          </button>
        )}
      </div>
    </section>
  );
}
