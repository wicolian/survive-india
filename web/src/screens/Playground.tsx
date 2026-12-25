import { useEffect, useRef, useState } from "react";
import type { EarReport, Lang } from "../contract";
import { LINE, type EndpointOptions } from "../audio/endpoint";
import { MicError, type Clip } from "../audio/recorder";
import { clipOf, FIRST_LINE, samplesOf, type Sample, type Samples } from "../ear/samples";
import { useGame } from "../game/live";
import { SETTLE, type Mic } from "../game/store";
import { htmlLang, t, UI_LANGS } from "../i18n";
import { NetError } from "../net/transport";
import { EarStrip } from "../parts/EarStrip";
import { Icon } from "../parts/Icon";
import { TalkButton } from "../parts/TalkButton";
import { WordLines } from "../parts/WordLines";
import { ReadBack } from "./ReadBack";

type Tab = "line" | "read";

/** The first letters of each language's own name, on a tile. */
const LETTER: [Lang, string][] = [
  ["kn-IN", "ಕ"], ["hi-IN", "हि"], ["ta-IN", "த"], ["te-IN", "తె"], ["ml-IN", "മ"],
  ["mr-IN", "म"], ["bn-IN", "বা"], ["gu-IN", "ગુ"], ["pa-IN", "ਪੰ"], ["od-IN", "ଓ"],
];

/** A reader stops for breath and for a new sentence. The ear takes 30 s at most. */
const PASSAGE: EndpointOptions = { silenceMs: 2600, patienceMs: 8000, maxMs: 29_000 };
const PAD = 0.12;

interface Answer {
  report: EarReport;
  clip: Clip | null;
  /** The answer from the day the sample was made. Shown when the ear cannot be reached. */
  saved: boolean;
}

/** Say a line in one of ten languages and see each word. A person with no microphone hears a learner instead. */
export function Playground() {
  const { game, state } = useGame();
  const [tab, setTab] = useState<Tab>("line");
  const [lang, setLang] = useState<Lang>(state.scene?.lang ?? "kn-IN");
  const [samples, setSamples] = useState<Samples | null>(null);
  const [pick, setPick] = useState(0);
  const [own, setOwn] = useState<{ line?: string; read?: string }>({});
  const [writing, setWriting] = useState(false);
  const [mic, setMic] = useState<Mic>("off");
  const [learner, setLearner] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [open, setOpen] = useState(-1);
  const [settled, setSettled] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  /** Goes up when the page moves on, so an old answer cannot land on a new line. */
  const turn = useRef(0);

  const sample: Sample | undefined = tab === "line" ? samples?.lines[pick % samples.lines.length] : samples?.passage;
  const text = own[tab] ?? sample?.text ?? FIRST_LINE[lang] ?? "";
  const busy = mic !== "off" || learner;

  const clear = () => {
    turn.current++;
    game.recorder.cancel();
    game.speaker.stop();
    setMic("off");
    setLearner(false);
    setAnswer(null);
    setWrong(null);
    setSettled(false);
  };

  useEffect(() => {
    let gone = false;
    setSamples(null);
    void samplesOf(lang).then((s) => !gone && setSamples(s));
    return () => {
      gone = true;
    };
  }, [lang]);
  useEffect(
    () => () => {
      turn.current++;
      game.recorder.cancel();
      game.speaker.stop();
    },
    [game],
  );

  // The tiles settle first. Then the first word that did not land opens by itself.
  const show = (a: Answer) => {
    const mine = turn.current;
    setAnswer(a);
    const { words } = a.report;
    setOpen(words.findIndex((w) => w.verdict === "slip" || w.verdict === "missing"));
    const tiles = words.reduce((n, w) => n + Math.max(1, w.aksharas.length), 0);
    setTimeout(() => mine === turn.current && setSettled(true), SETTLE.base + tiles * SETTLE.tile + SETTLE.flip);
  };

  const ask = (clip: Clip) => game.net.ear({ audio: clip.wav, text: text.trim(), lang, ui: state.ui });

  const say = (e: unknown) => {
    if (e instanceof MicError) setWrong(t(`trouble.${e.problem}.title`));
    else if (e instanceof NetError) setWrong(e.said ?? t(`trouble.${e.failure}.title`));
    else if (!(e instanceof DOMException && e.name === "AbortError")) setWrong(t("trouble.server.title"));
  };

  const tap = async () => {
    if (mic === "listening") return game.recorder.finish();
    if (busy) return;
    clear();
    if (!text.trim()) return setWrong(t("lab.empty"));
    const mine = turn.current;
    game.speaker.unlock();
    setWriting(false);
    setMic("opening");
    try {
      const clip = await game.recorder.record({
        endpoint: tab === "read" ? PASSAGE : LINE,
        onOpen: () => mine === turn.current && setMic("listening"),
        onLevel: game.level,
      });
      if (mine !== turn.current) return;
      if (!clip.spoke) return setWrong(t("street.quiet"));
      setMic("sending");
      const report = await ask(clip);
      if (mine === turn.current) show({ report, clip, saved: false });
    } catch (e) {
      if (mine === turn.current) say(e);
    } finally {
      if (mine === turn.current) setMic("off");
    }
  };

  const hearLearner = async () => {
    if (!sample || busy) return;
    clear();
    setOwn((o) => ({ ...o, [tab]: undefined }));
    setWriting(false);
    const mine = turn.current;
    game.speaker.unlock();
    setLearner(true);
    // The ear listens to the same sound at the same time, so the answer is ready when the learner stops.
    const clip = clipOf(lang, sample);
    const live = clip.then((c) => game.net.ear({ audio: c.wav, text: sample.text, lang, ui: state.ui }));
    live.catch(() => {});
    try {
      const c = await clip;
      if (mine !== turn.current) return;
      await game.speaker.play(c.wav);
      if (mine !== turn.current) return;
      const a: Answer = await live.then(
        (report) => ({ report, clip: c, saved: false }),
        () => ({ report: sample.report, clip: c, saved: true }),
      );
      if (mine === turn.current) show(a);
    } catch (e) {
      if (mine === turn.current) say(e);
    } finally {
      if (mine === turn.current) setLearner(false);
    }
  };

  const word = answer?.report.words[open];
  const playWord = () => {
    if (!answer?.clip) return;
    void game.speaker.play(answer.clip.wav, word && word.end > word.start ? { from: Math.max(0, word.start - PAD), to: word.end + PAD } : {});
  };

  return (
    <div className="lab">
      <div className="seg" role="tablist" aria-label={t("page.ear")}>
        {(["line", "read"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls="lab-panel"
            onClick={() => (clear(), setWriting(false), setTab(k))}
          >
            {t(`lab.${k}`)}
          </button>
        ))}
      </div>

      <div className="letters" role="radiogroup" aria-label={t("lab.language")}>
        {LETTER.map(([l, letter]) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={l === lang}
            aria-label={UI_LANGS[l]}
            lang={htmlLang(l)}
            onClick={(e) => {
              e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
              if (l === lang) return;
              clear();
              setWriting(false);
              setOwn({});
              setPick(0);
              setLang(l);
            }}
          >
            <b aria-hidden="true">{letter}</b>
            <span aria-hidden="true">{UI_LANGS[l]}</span>
          </button>
        ))}
      </div>

      <div id="lab-panel" role="tabpanel" className="lab-panel" data-tab={tab}>
        {answer ? (
          <div role="status" className="lab-answer">
            {tab === "line" ? (
              <EarStrip report={answer.report} open={settled ? open : -1} onOpen={setOpen} ready={settled} />
            ) : (
              <ReadBack report={answer.report} open={open} onOpen={setOpen} />
            )}
            {(tab === "read" || settled) && (
              <div className="word-card">
                {word ? (
                  <div className="word-lines">
                    <WordLines word={word} lang={lang} who={t("lab.who")} />
                  </div>
                ) : (
                  tab === "line" && <p className="word-lines">{t(answer.report.words.some((w) => w.verdict === "unsure") ? "lab.unsure" : "lab.clear")}</p>
                )}
                {answer.clip && (word || tab === "line") && (
                  <button type="button" className="ab-button" data-tone={word?.verdict === "slip" ? "wrong" : "unsure"} disabled={busy} onClick={playWord}>
                    <Icon name="play" size={20} />
                    {t("lab.said")}
                  </button>
                )}
              </div>
            )}
            <p className="note">
              {answer.saved ? t("lab.saved") : t("lab.time", { s: (answer.report.ms / 1000).toFixed(1) })}
            </p>
          </div>
        ) : writing ? (
          <label className="lab-write">
            <span>{t("lab.ownLabel")}</span>
            <textarea
              autoFocus
              rows={tab === "line" ? 2 : 6}
              maxLength={tab === "line" ? 120 : 600}
              lang={htmlLang(lang)}
              value={text}
              onChange={(e) => setOwn({ ...own, [tab]: e.target.value })}
            />
          </label>
        ) : (
          <button type="button" className="lab-text" disabled={busy} onClick={() => setWriting(true)}>
            <span lang={htmlLang(lang)}>{text}</span>
            <small>
              <Icon name="pen" size={16} />
              {t("lab.own")}
            </small>
          </button>
        )}
        {wrong && (
          <p className="note" role="alert">
            {wrong}
          </p>
        )}
      </div>

      <div className="controls">
        <span>
          {sample && (
            <button type="button" className="side" disabled={mic !== "off"} onClick={() => (learner ? clear() : void hearLearner())}>
              <Icon name={learner ? "stop" : "sound"} />
              {t("lab.sample")}
            </button>
          )}
        </span>
        <TalkButton
          mic={mic}
          onTap={() => void tap()}
          max={tab === "read" ? PASSAGE.maxMs : LINE.maxMs}
          disabled={learner}
          label={learner ? t("lab.playing") : t(answer ? "lab.again" : tab === "read" ? "lab.tapRead" : "lab.tap")}
        />
        <span>
          {mic === "listening" || mic === "opening" ? (
            <button type="button" className="side" onClick={clear}>
              <Icon name="close" />
              {t("street.cancel")}
            </button>
          ) : (
            tab === "line" &&
            (samples?.lines.length ?? 0) > 1 && (
              <button
                type="button"
                className="side"
                disabled={busy}
                onClick={() => (clear(), setWriting(false), setOwn({ ...own, line: undefined }), setPick(pick + 1))}
              >
                <Icon name="next" />
                {t("street.another")}
              </button>
            )
          )}
        </span>
      </div>
      {sample && !answer && <p className="note">{t("lab.sampleNote")}</p>}
    </div>
  );
}
