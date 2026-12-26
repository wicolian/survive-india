import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EarReport } from "../contract";
import { chime } from "../audio/chime";
import { WORD, LINE } from "../audio/endpoint";
import { inDoubt } from "../ear/doubt";
import { useEar } from "../ear/useEar";
import { useGame } from "../game/live";
import { htmlLang, languageName, t } from "../i18n";
import { closePage } from "../pages";
import { EarStrip } from "../parts/EarStrip";
import { useDrop } from "../parts/FilePick";
import { Icon, type IconName } from "../parts/Icon";
import { Remind } from "../parts/Remind";
import { Rest } from "../parts/Rest";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { dropLine, dueLines, lines, lookedLine, resting, saidLine, type MyLine } from "../talk/lines";
import { EarSays } from "./EarSays";
import { PageTop } from "./EarPage";

/** The same sound, slower, as on the card of a talk. */
const SLOW = 0.72;

/** Right: every word came back. Wrong: a word is a slip. Else nobody can tell, and nothing is counted. */
function told({ words }: EarReport): boolean | null {
  if (words.length > 0 && words.every((w) => w.verdict === "ok")) return true;
  return words.some((w) => w.verdict === "slip" && !inDoubt(w)) ? false : null;
}

/** The lines that wait today, one after the other. Then all of them, to look at or to delete. */
export function Lines() {
  const [todo] = useState(dueLines);
  const [at, setAt] = useState(0);
  const line = todo[at];
  const next = () => setAt(at + 1);
  return (
    <main className="page sayit own lines-page">
      <PageTop title={t("lines.title")} />
      {line ? <SayIt key={at} line={line} n={at + 1} of={todo.length} next={next} side={{ icon: "bin", label: t("lines.drop"), onTap: () => (dropLine(line), next()) }} /> : <All done={todo.length > 0} />}
    </main>
  );
}

interface SayItProps {
  line: MyLine;
  n: number;
  of: number;
  next: () => void;
  /** The button at the left of the microphone. */
  side: { icon: IconName; label: string; onTap: () => void };
  /** The line is on the screen from the start. */
  open?: boolean;
  /** What to say about a right line. */
  praise?: (looked: boolean) => string;
  /** What the ear said about each recording. `looked`: the line was on the screen before it. */
  heard?: (report: EarReport, looked: boolean) => void;
  /** The way on while live voice rests. */
  resting?: ReactNode;
}

/** Only the meaning is there, and the player says the line. For the lines of another day, and for the end of a talk. */
export function SayIt({ line, n, of, next, side, open = false, praise, heard, resting: wayOn }: SayItProps) {
  const { game } = useGame();
  const ear = useEar();
  const { mic, wrong, noMic, rest, answer, asks, settled } = ear;
  const known = !line.meaning || line.meaning === line.text;
  const [shown, setShown] = useState(known || open);
  const [now, setNow] = useState(line);
  /** Right at last: with the line on the screen before, or without. */
  const [right, setRight] = useState<"looked" | "without" | null>(null);

  // One recording counts once, and only when the ear can tell. A word in doubt waits for its second try.
  const counted = useRef<unknown>(null);
  /** An answer shows the whole line, so only the first recording can be one without looking. */
  const first = useRef<unknown>(null);
  useEffect(() => {
    if (answer) first.current ??= answer.clip;
    if (!answer || !settled || asks || counted.current === answer.clip) return;
    counted.current = answer.clip;
    const looked = shown || first.current !== answer.clip;
    heard?.(answer.report, looked);
    const how = told(answer.report);
    if (how === null) return;
    // A line with no meaning is always on the screen, so there is nothing to look at.
    setNow(how && looked && !known ? lookedLine(now) : saidLine({ ...line, right: how ? line.right : 0 }, how));
    if (!how) return;
    setRight(looked ? "looked" : "without");
    chime("good");
  }, [answer, settled, asks]);

  const onFile = (f: File) => ear.file(f, line.text, line.lang);
  useDrop(mic === "off" && !rest && !right ? onFile : null);
  const hear = (rate: number) => (game.speaker.unlock(), void game.speaker.play(line.audio!, { rate }));
  const onNext = () => {
    ear.clear();
    next();
  };
  return (
    <div className="lab">
      <div className="hint">
        <p className="cue">{of > 1 ? t("lines.of", { n, of }) : languageName(line.lang, game.get().ui)}</p>
        <h1>{known ? line.roman : line.meaning}</h1>
        {(shown || answer) && (
          <>
            {!known && !answer && <p className="say">{line.roman}</p>}
            {!answer && (
              <p className="say-own" lang={htmlLang(line.lang)}>
                {line.text}
              </p>
            )}
          </>
        )}
      </div>
      {answer && (
        <div role="status" className="lab-answer">
          <EarStrip report={answer.report} open={settled ? ear.open : -1} onOpen={ear.setOpen} ready={settled} />
          {right ? (
            <p className="own-about" data-tone="right">
              <Icon name="check" size={18} />
              {praise ? praise(right === "looked") : t(resting(now) ? "lines.rests" : "lines.right")}
            </p>
          ) : (
            settled && <EarSays ear={ear} />
          )}
        </div>
      )}
      {!right &&
        (shown || answer ? (
          line.audio && (
            <div className="ab">
              <button type="button" className="ab-button" data-tone="right" disabled={mic !== "off"} onClick={() => hear(1)}>
                <Icon name="play" size={20} />
                {t("say.hear")}
              </button>
              <button type="button" className="ab-button" data-tone="unsure" disabled={mic !== "off"} onClick={() => hear(SLOW)}>
                <Icon name="play" size={20} />
                {t("say.slow")}
              </button>
            </div>
          )
        ) : (
          <button type="button" className="btn lines-show" disabled={mic !== "off"} onClick={() => setShown(true)}>
            <Icon name="show" size={20} />
            {t("lines.show")}
          </button>
        ))}
      {wrong && (
        <p className="note" role="alert">
          {wrong}
        </p>
      )}
      {rest ? (
        <Rest {...rest} first={wayOn} />
      ) : right ? (
        <button type="button" className="btn main wide" onClick={onNext}>
          {t(n < of ? "lines.next" : "fresh.done")}
        </button>
      ) : (
        <div className="controls">
          <span>
            {mic === "off" && (
              <button type="button" className="side" onClick={() => (ear.clear(), side.onTap())}>
                <Icon name={side.icon} />
                {side.label}
              </button>
            )}
          </span>
          {noMic ? (
            <FileTalk mic={mic} onFile={onFile} />
          ) : (
            <TalkButton
              mic={mic}
              max={asks ? WORD.maxMs : LINE.maxMs}
              label={asks ? t("street.sayAgain", { word: asks.meantRoman }) : t(answer ? "lab.again" : "lab.tap")}
              onTap={() => ear.tap(line.text, line.lang)}
            />
          )}
          <span>
            {mic === "listening" || mic === "opening" ? (
              <button type="button" className="side" onClick={ear.clear}>
                <Icon name="close" />
                {t("street.cancel")}
              </button>
            ) : (
              mic === "off" && (
                <button type="button" className="side" onClick={onNext}>
                  <Icon name="skip" />
                  {t("own.skip")}
                </button>
              )
            )}
          </span>
        </div>
      )}
    </div>
  );
}

function All({ done }: { done: boolean }) {
  const { game, state } = useGame();
  const [all, setAll] = useState(lines);
  /** None waits today, so each line that does not rest was said today, and its day is tomorrow. */
  const comeBack = all.some((l) => !resting(l));
  return (
    <>
      <h1>{t(done ? "lines.done" : comeBack ? "lines.tomorrow" : all.length ? "lines.none" : "lines.empty")}</h1>
      <p className="lead">{t("lines.device")}</p>
      {comeBack && (
        <div className="own-tomorrow">
          <Remind />
        </div>
      )}
      {all.length > 0 && (
        <ul className="lines-all">
          {all.map((l) => (
            <li key={`${l.lang} ${l.text}`}>
              <button type="button" className="round plain" disabled={!l.audio} aria-label={`${t("say.hear")}: ${l.roman}`} onClick={() => (game.speaker.unlock(), void game.speaker.play(l.audio!))}>
                <Icon name="sound" />
              </button>
              <div>
                <p lang="en">
                  <b>{l.roman}</b>
                </p>
                <p className="own-means">{l.meaning || languageName(l.lang, state.ui)}</p>
              </div>
              <button type="button" className="round plain" aria-label={`${t("lines.drop")}: ${l.roman}`} onClick={() => (dropLine(l), setAll(lines()))}>
                <Icon name="bin" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn main wide" onClick={closePage}>
        {t("fresh.done")}
      </button>
    </>
  );
}
