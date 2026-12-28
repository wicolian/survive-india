import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { chime } from "../audio/chime";
import { MicError } from "../audio/recorder";
import { keep } from "../game/first";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";
import { NetError } from "../net/transport";
import { closePage, swapPage, usePart } from "../pages";
import { Icon } from "../parts/Icon";
import { dial, replay, type HangUp, type Hears, type Said } from "../phone/line";
import { OneTurn, Prompts, remember } from "../phone/Prompts";
import { helpWord } from "../phone/verdict";
import { Map } from "../phone/Map";
import { clock, found, gist } from "../phone/read";
import { trip, type Trip } from "../phone/trip";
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
  const [turn, setTurn] = useState<Said["who"] | null>(null);
  const [seconds, setSeconds] = useState(0);
  /** The recorded call waits at the temple or at the pump until the player says which way. */
  const [asks, setAsks] = useState(false);
  /** After a wrong turn in the recorded call the same corner comes once more, with his words only. `first` is the way the player went. */
  const [blind, setBlind] = useState(false);
  const route = useMemo(() => trip(lines, tongue, blind ? "temple" : "gate"), [lines, tongue, blind]);
  const spot = route.path.at(-1)!;
  const [first, setFirst] = useState<Way | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const map = useRef<HTMLDivElement>(null);
  const hangUp = useRef<HangUp | null>(null);
  const ears = useRef<Hears | null>(null);
  /** A call that is over, or that we left, must not touch the next one. */
  const calls = useRef(0);
  const mutedUntil = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (stage === "after" && !recorded) remember(tongue, route);
  }, [stage, recorded, tongue, route]);

  // Silence the stream before playing, including the last buffered mic chunk and room echo.
  const slow = async () => {
    if (playing) return game.speaker.stop();
    const mine = calls.current;
    const line = help[1]!;
    const part = helpWord(lang, line, tongue.ways.left);
    if (!part) return;
    mutedUntil.current = Infinity;
    setPlaying(true);
    setFailed(false);
    const timeout = setTimeout(() => {
      if (mine === calls.current) game.speaker.stop();
    }, 5000);
    const result = await game.speaker.play(line.sound, { ...part, rate: 0.7 });
    clearTimeout(timeout);
    if (mine !== calls.current) return;
    mutedUntil.current = performance.now() + 350;
    setFailed(result === "failed" || result === "blocked");
    setPlaying(false);
  };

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
    mutedUntil.current = 0;
    setPlaying(false);
    setFailed(false);
    turns.clear();
    setTake(null);
    setWrong(reason);
    setLines([]);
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
        if (!found(line.text, tongue)) return;
        chime("good");
        if (live) setTimeout(() => here() && hangUp.current?.(), LAST_WORDS_MS);
      },
      turn: (who) => here() && setTurn(who),
      muted: () => performance.now() < mutedUntil.current,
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
      {recorded && (stage === "talk" || stage === "after") && <span className="chip">{t("manju.recorded")}</span>}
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
        <Map at={map} spot={spot} talks={null} tongue={tongue} path={route.path} />
        {header}
        <After lines={lines} route={route} tongue={tongue} take={take} recorded={recorded} roman={roman} again={() => void answer(true)} recall={recall} />
      </main>
    );

  if (stage === "opening") return (
    <main className="play line" data-stage={stage}>
      <Map at={map} spot="gate" talks={null} tongue={tongue} />
      {header}
      <section className="sheet">
        <div className="sheet-body centre">
          <h1 className="small" role="status">{t("manju.opening")}</h1>
          <p className="lead">{t("manju.title")}</p>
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
  const isolate = !recorded && route.asking && route.attempts.length >= 2;
  const status = () => {
    if (asks) return t(blind ? "manju.sendLeft" : "manju.which");
    if (playing) return t("say.slow");
    if (turn !== "you") return t("manju.hisTurn");
    if (isolate) return t("manju.just", { word: roman(tongue.ways.left) || tongue.ways.left });
    return t(recorded ? "manju.theirTurn" : "manju.yourTurn");
  };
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
          <p className="line-turn" data-who={playing ? undefined : asks ? "you" : (turn ?? undefined)} role="status">
            {status()}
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
          ) : yours && recorded ? (
            <div className="hint" key={lines.indexOf(yours)}>
              <p className="cue">{t("manju.heard")}</p>
              <p className="say heard">{roman(yours.text) || yours.text}</p>
              <p className="say-own" lang={own}>{yours.text}</p>
            </div>
          ) : (
            <>
              {yours && (
                <p className="line-heard" key={lines.indexOf(yours)}>
                  {t("manju.heard")} <b>{roman(yours.text) || yours.text}</b>
                </p>
              )}
              {isolate ? (
                <>
                  <OneTurn tongue={tongue} roman={roman} playing={playing} play={() => void slow()} />
                  {failed && <p className="note" role="alert">{t("listen.failed")}</p>}
                </>
              ) : !over && (
                <Prompts tongue={tongue} recorded={recorded} roman={roman} next={!yours ? null : route.asking ? 1 : 0} />
              )}
            </>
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

function After({ lines, route, tongue, take, recorded, roman, again, recall }: {
  lines: Said[];
  route: Trip;
  tongue: Tongue;
  take: Take | null;
  recorded: boolean;
  roman: (text: string) => string;
  again: () => void;
  recall: Recall | null;
}) {
  const lang = tongue.lang.slice(0, 2);
  const won = route.path.at(-1) === "bakery";
  const tries = recall && !recall.right;
  const title = recall?.right != null
    ? t(recall.right ? "manju.recalled" : "manju.notYet", { word: recall.word })
    : t(won ? "manju.saysFound" : "manju.lost");
  const summary = (stage: "call" | "practice" | "clear", examples?: ReactNode) => (
    <>
      <h1 className="small" aria-live="polite">{stage === "clear" ? t("manju.clear") : title}</h1>
      {stage === "call" && route.path.includes("pump") && <p className="line-sub">{t(won ? "manju.detour" : "manju.saysPump")}</p>}
      {stage === "call" && recall?.right === null && <p className="line-sub">{t("manju.recallWhy")}</p>}
      {stage === "call" && !won && !recorded && <p className="line-sub">{t("manju.lostHow")}</p>}
      {examples}
      {lines.length > 0 && (
        <details className="why" key={stage}>
          <summary>{t("manju.transcript")}</summary>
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
      <Check route={route} take={take} tongue={tongue} roman={roman} again={again} summary={summary} />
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
        {!tries && <a className="link" href="/play/#ear">{t("manju.checkSounds")}</a>}
      </div>
    </section>
  );
}
