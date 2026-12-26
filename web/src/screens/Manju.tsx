import { useEffect, useRef, useState } from "react";
import { chime } from "../audio/chime";
import { MicError } from "../audio/recorder";
import { useGame } from "../game/live";
import { t, type Key } from "../i18n";
import { NetError } from "../net/transport";
import { closePage, openPage } from "../pages";
import { Icon } from "../parts/Icon";
import { dial, replay, type HangUp, type Hears, type Said } from "../phone/line";
import { Map } from "../phone/Map";
import { clock, found, gist, moves, type Spot } from "../phone/read";
import { useRoman } from "../phone/roman";

type Stage = "rings" | "opening" | "talk" | "after";

/** What helps you to be found. The sounds are Sarvam voices. */
const LINES: { own: string; means: Key; sound: string }[] = [
  { own: "ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ", means: "manju.line1", sound: "/phone/say-1.mp3" },
  { own: "ದೇವಸ್ಥಾನದ ಹತ್ರ ಎಡಕ್ಕೆ ತಿರುಗಿ", means: "manju.line2", sound: "/phone/say-2.mp3" },
  { own: "ಮತ್ತೆ ಹೇಳಿ", means: "manju.line3", sound: "/phone/say-3.mp3" },
];
/** His last words are longer than the line about them. Then the call ends. */
const LAST_WORDS_MS = 4200;

/** Manju phones you, live, on Sarvam Voice Agents. He listens all the time and can be interrupted, like on a real phone. */
export function Manju() {
  const { game } = useGame();
  const roman = useRoman();
  const [stage, setStage] = useState<Stage>("rings");
  const [recorded, setRecorded] = useState(false);
  const [lines, setLines] = useState<Said[]>([]);
  const [spot, setSpot] = useState<Spot>("gate");
  const [turn, setTurn] = useState<Said["who"] | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);
  const map = useRef<HTMLDivElement>(null);
  const hangUp = useRef<HangUp | null>(null);
  /** A call that is over, or that we left, must not touch the next one. */
  const calls = useRef(0);

  useEffect(
    () => () => {
      calls.current++;
      hangUp.current?.();
      game.speaker.stop();
    },
    [game],
  );
  useEffect(() => {
    if (stage !== "talk") return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - from) / 1000), 250);
    return () => clearInterval(timer);
  }, [stage]);

  const answer = async (live: boolean) => {
    const mine = ++calls.current;
    const here = () => mine === calls.current;
    hangUp.current?.();
    hangUp.current = null;
    game.speaker.stop();
    game.speaker.unlock();
    setWrong(null);
    setLines([]);
    setSpot("gate");
    setTurn(null);
    setSeconds(0);
    setRecorded(!live);
    setStage(live ? "opening" : "talk");
    const hears: Hears = {
      said: (line) => {
        if (!here()) return;
        setStage("talk");
        setLines((all) => [...all, line]);
        if (line.who === "you") return;
        setSpot((from) => moves(line.text, from));
        if (!found(line.text)) return;
        chime("good");
        if (live) setTimeout(() => here() && hangUp.current?.(), LAST_WORDS_MS);
      },
      turn: (who) => here() && setTurn(who),
      level: (who, level) => here() && map.current?.style.setProperty(who === "you" ? "--you" : "--manju", level.toFixed(2)),
      over: () => {
        if (!here()) return;
        calls.current++;
        chime("hang");
        setStage("after");
      },
    };
    if (!live) return void (hangUp.current = replay(hears, game.speaker));
    try {
      const stop = await dial(hears);
      if (!here()) return stop();
      hangUp.current = stop;
    } catch (e) {
      if (!here()) return;
      calls.current++;
      setStage("rings");
      if (e instanceof MicError) setWrong(`${t(`trouble.${e.problem}.title`)}. ${t(`trouble.${e.problem}.body`)}`);
      else if (e instanceof NetError && e.failure === "budget") setWrong(t("manju.off"));
      else setWrong(t(e instanceof NetError && e.failure === "offline" ? "trouble.offline.title" : "trouble.server.title"));
    }
  };

  const leave = () => {
    if (stage === "opening") {
      calls.current++;
      return setStage("rings");
    }
    hangUp.current?.();
  };

  const header = (
    <header className="top on-street">
      <button type="button" className="round" aria-label={t("back")} onClick={closePage}>
        <Icon name="close" />
      </button>
      {recorded && stage === "talk" && <span className="chip">{t("manju.recorded")}</span>}
      {stage === "talk" && (
        <span className="chip line-clock" role="timer">
          {clock(seconds)}
        </span>
      )}
    </header>
  );

  if (stage === "after")
    return (
      <main className="play line" data-stage="after">
        <Map at={map} spot={spot} talks={null} />
        {header}
        <After lines={lines} seconds={seconds} recorded={recorded} roman={roman} again={() => void answer(true)} />
      </main>
    );

  if (stage !== "talk")
    return (
      <main className="play line" data-stage={stage}>
        <Map at={map} spot="gate" talks={null} />
        {header}
        <section className="sheet">
          <div className="sheet-body">
            <h1 className="small">{t("manju.title")}</h1>
            <p className="lead">{t("manju.job")}</p>
            <ul className="line-help">
              {LINES.map(({ own, means, sound }) => (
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
          <div className="dock stack">
            {wrong && (
              <p className="note" role="alert">
                {wrong}
              </p>
            )}
            {stage === "opening" ? (
              <>
                <span className="progress" role="status" aria-label={t("manju.opening")} />
                <button type="button" className="link" onClick={leave}>
                  {t("street.cancel")}
                </button>
              </>
            ) : (
              <>
                <p className="line-terms">{t("manju.terms")}</p>
                <button type="button" className="btn main wide line-answer" onClick={() => void answer(true)}>
                  <Icon name="phone" />
                  {t("manju.answer")}
                </button>
                <button type="button" className="link" onClick={() => void answer(false)}>
                  {t("manju.listen")}
                </button>
              </>
            )}
          </div>
        </section>
      </main>
    );

  const his = lines.findLast((l) => l.who === "manju");
  const yours = lines.findLast((l) => l.who === "you");
  const about = his && gist(his.text);
  return (
    <main className="play line" data-stage="talk">
      <Map at={map} spot={spot} talks={turn} />
      {header}
      <div className="caption on-street">
        {his && (
          <div className="caption-box" key={lines.indexOf(his)} aria-live="polite">
            <span className="caption-line" lang="kn">
              {his.text}
            </span>
            <span className="line-roman">{roman(his.text)}</span>
            {about && <span className="caption-means">{t(about)}</span>}
          </div>
        )}
      </div>
      <section className="sheet street">
        <div className="sheet-body">
          <p className="line-turn" data-who={turn ?? undefined} role="status">
            {t(turn === "you" ? (recorded ? "manju.theirTurn" : "manju.yourTurn") : "manju.hisTurn")}
          </p>
          {yours ? (
            <div className="hint" key={lines.indexOf(yours)}>
              <p className="cue">{t("manju.heard")}</p>
              <p className="say heard">{roman(yours.text) || yours.text}</p>
              <p className="say-own" lang="kn">
                {yours.text}
              </p>
            </div>
          ) : (
            <ul className="line-crib">
              {LINES.map(({ own, means }) => (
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

function After({ lines, seconds, recorded, roman, again }: { lines: Said[]; seconds: number; recorded: boolean; roman: (text: string) => string; again: () => void }) {
  const won = lines.some((l) => l.who === "manju" && found(l.text));
  return (
    <section className="sheet won">
      <div className="sheet-body">
        <h1 className="small">{t(won ? "manju.won" : "manju.lost", { time: clock(seconds) })}</h1>
        <p className="lead">{t(recorded ? "manju.wasRecorded" : won ? "manju.wonHow" : "manju.lostHow")}</p>
        {lines.length > 0 && (
          <ol className="line-said-all">
            {lines.map(({ who, text }, i) => (
              <li key={i} data-who={who}>
                <span lang="kn">{text}</span>
                <small>{roman(text)}</small>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="dock stack">
        <button type="button" className="btn main wide" onClick={again}>
          <Icon name="phone" />
          {t(recorded ? "manju.answer" : "call.again")}
        </button>
        <button type="button" className="link" onClick={() => openPage("ear")}>
          {t("manju.checkSounds")}
        </button>
      </div>
    </section>
  );
}
