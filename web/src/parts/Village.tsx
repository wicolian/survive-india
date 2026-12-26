import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createSpeaker, type Speaker } from "../audio/speaker";
import { t } from "../i18n";
import { Icon } from "./Icon";
import { countRight, lastScore, questions, rounds, saveScore, type Answer, type Pair, type Word } from "./listening";
import "./village.css";

const roman = { village: "haLLi", lizard: "halli", house: "mane", stool: "maNe" };
const meaning = (word: Word) => t(`listen.${word}`);

export function Village({ main = true, onOpen }: { /** The big button of the screen. */ main?: boolean; onOpen?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const speaker = useRef<Speaker | null>(null);
  const [score, setScore] = useState(lastScore);
  const [pair, setPair] = useState<Pair>(rounds[0]);
  const [lines, setLines] = useState<ReturnType<typeof questions>>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [audio, setAudio] = useState<"playing" | "ready" | "failed">("playing");
  const [playing, setPlaying] = useState<Word>();
  const current = lines[index];
  const guess = answers[index];
  const last = index === lines.length - 1;
  /** At the end: the first line that the player did not hear right, to compare both words once more. */
  const missed = lines.find(({ word }, i) => answers[i] !== word);
  const attempt = useRef(0);

  const stop = () => {
    attempt.current++;
    speaker.current?.stop();
  };
  useEffect(() => stop, []);
  useLayoutEffect(() => {
    if (!lines.length) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    title.current?.focus();
  }, [lines, index, guess]);

  async function hear(line: string, word: Word) {
    const id = ++attempt.current;
    const voice = speaker.current ??= createSpeaker();
    voice.unlock();
    setPlaying(word);
    setAudio("playing");
    const played = await voice.play(`/listen/${line}-${word}.mp3`);
    if (id === attempt.current) setAudio(played === "played" ? "ready" : "failed");
  }

  function start(next: Pair) {
    const round = questions(next);
    setPair(next);
    setLines(round);
    setIndex(0);
    setAnswers([]);
    void hear(round[0]!.line, round[0]!.word);
  }

  function choose(answer: Answer) {
    if (guess || audio !== "ready") return;
    const all = [...answers, answer];
    setAnswers(all);
    if (last) setScore(saveScore(countRight(lines, all)));
  }

  function next() {
    stop();
    setIndex(index + 1);
    const line = lines[index + 1];
    if (line) void hear(line.line, line.word);
  }

  return (
    <>
      <button type="button" className={main ? "btn main listen-open" : "btn listen-open"} aria-haspopup="dialog" onClick={() => {
        onOpen?.();
        start(rounds[0]);
      }}>
        <Icon name="ear" size={22} /> {t("listen.open")}
      </button>
      {score && <small className="listen-last">{t("listen.last", {
        n: score.right,
        date: new Date(score.date).toLocaleDateString(typeof document === "undefined" ? "en-IN" : document.documentElement.lang || undefined, { dateStyle: "medium" }),
      })}</small>}
      <dialog className="village" ref={dialog} aria-labelledby="village-title" onClose={() => {
        stop();
        setLines([]);
      }}>
        <div className="listen-top">
          {current && <span id="listen-step">{t("gentle.step", { n: index + 1, all: lines.length })}</span>}
          <button type="button" className="link" aria-label={t("tell.close")} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {current ? <>
          <h2 id="village-title" ref={title} tabIndex={-1} aria-describedby="listen-step">
            {!guess ? t("listen.ask") : <>
              <span className={guess === current.word ? "right" : ""}>
                {t(guess === current.word ? "listen.right" : guess === "unsure" ? "listen.answer" : "listen.wrong")}
              </span>{" "}
              {roman[current.word]}, {meaning(current.word)}
            </>}
          </h2>
          {guess ? <p>{t("listen.compare")}</p> :
            <button className="btn main" type="button" aria-disabled={audio === "playing"}
              onClick={() => audio !== "playing" && void hear(current.line, current.word)}>
              <Icon name="sound" /> {t(audio === "playing" ? "listen.playing" : audio === "failed" ? "trouble.again" : "listen.replay")}
            </button>}
          {audio === "failed" && <p role="alert">{t("listen.failed")}</p>}
          <div className="listen-words">
            {pair.words.map((word) => (
              <button className="btn" type="button" key={word} disabled={!guess && audio !== "ready"}
                data-heard={(guess && word === current.word) || undefined}
                aria-label={guess ? `${t("street.hearIt")} ${roman[word]}, ${meaning(word)}` : undefined}
                onClick={() => guess ? void hear(current.line, word) : choose(word)}>
                <b>{roman[word]}</b>
                <span>{meaning(word)}</span>
                {guess && <Icon name={audio === "playing" && playing === word ? "voice" : "sound"} size={20} />}
              </button>
            ))}
          </div>
          {guess ? <button type="button" className="btn main" onClick={next}>
            {t(last ? "listen.result" : "listen.next")} <Icon name="on" size={20} />
          </button> : <button type="button" className="link" disabled={audio !== "ready"} onClick={() => choose("unsure")}>
            {t("listen.unsure")}
          </button>}
        </> : lines.length > 0 && score && <>
          <h2 id="village-title" ref={title} tabIndex={-1}>{t("listen.score", { n: score.right })}</h2>
          <p>{t("listen.tip", { sound: pair.sound })}</p>
          {missed && <div className="listen-missed">
            <p>{t("listen.compare")}</p>
            <div className="listen-words">
              {pair.words.map((word) => (
                <button className="btn" type="button" key={word} aria-label={`${t("street.hearIt")} ${roman[word]}, ${meaning(word)}`} onClick={() => void hear(missed.line, word)}>
                  <b>{roman[word]}</b>
                  <span>{meaning(word)}</span>
                </button>
              ))}
            </div>
          </div>}
          <button type="button" className="btn main" onClick={() => start(pair === rounds[0] ? rounds[1] : rounds[0])}>
            {t("listen.again")} <Icon name="on" size={20} />
          </button>
        </>}
      </dialog>
    </>
  );
}
