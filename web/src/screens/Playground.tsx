import { useEffect, useState } from "react";
import type { Lang } from "../contract";
import { LINE, WORD, type EndpointOptions } from "../audio/endpoint";
import { clipOf, FIRST_LINE, samplesOf, type Sample, type Samples } from "../ear/samples";
import { target } from "../ear/targets";
import { useEar, type Answer } from "../ear/useEar";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import { EarStrip } from "../parts/EarStrip";
import { FilePick, useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { LETTERS } from "../parts/Board";
import { EarRule } from "../parts/EarRule";
import { Letters } from "../parts/Letters";
import { Made } from "../parts/Made";
import { Rest } from "../parts/Rest";
import { TalkButton } from "../parts/TalkButton";
import { EarSays } from "./EarSays";
import { ReadBack } from "./ReadBack";

type Tab = "line" | "read";

/** A reader stops for breath and for a new sentence. The ear takes 30 s at most. */
const PASSAGE: EndpointOptions = { silenceMs: 2600, patienceMs: 8000, maxMs: 29_000 };
/** `?lang=kn-IN&say=<a line>`: My progress sends a word here to practise. */
const link = () => {
  const q = new URLSearchParams(location.search);
  const lang = q.get("lang");
  const line = q.get("say")?.trim().slice(0, 120);
  return lang && lang in LETTERS ? { lang: lang as Lang, ...(line ? { line } : {}) } : null;
};

/** Say a line in one of ten languages and see each word. A person with no microphone hears a learner instead. */
export function Playground() {
  const { game, state } = useGame();
  const ear = useEar();
  const { mic, answer, open, setOpen, settled, wrong, rest, turn } = ear;
  const [tab, setTab] = useState<Tab>("line");
  const [lang, setLang] = useState<Lang>(() => link()?.lang ?? state.scene?.lang ?? "kn-IN");
  const [samples, setSamples] = useState<Samples | null>(null);
  const [pick, setPick] = useState(0);
  const [own, setOwn] = useState<{ line?: string; read?: string }>(() => {
    const line = link()?.line;
    return line ? { line } : {};
  });
  const [writing, setWriting] = useState(false);
  const [learner, setLearner] = useState(false);

  const sample: Sample | undefined = tab === "line" ? samples?.lines[pick % samples.lines.length] : samples?.passage;
  const text = own[tab] ?? sample?.text ?? FIRST_LINE[lang] ?? "";
  const guide = tab === "line" && !own.line && state.ui === "en-IN" ? target(text, sample) : null;
  const busy = mic !== "off" || learner;

  const clear = () => {
    ear.clear();
    setLearner(false);
  };

  useEffect(() => {
    let gone = false;
    setSamples(null);
    void samplesOf(lang).then((s) => !gone && setSamples(s));
    return () => {
      gone = true;
    };
  }, [lang]);
  const tap = () => {
    if (learner) return;
    setWriting(false);
    void ear.tap(text, lang, tab === "read" ? PASSAGE : LINE);
  };

  const onFile = (f: File) => {
    setWriting(false);
    void ear.file(f, text, lang);
  };
  useDrop(busy || rest ? null : onFile);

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
    const live = clip.then((c) => ear.ask(c, sample.text, lang, !sample.credit));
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
      if (mine === turn.current) ear.show(a);
    } catch (e) {
      if (mine === turn.current) ear.fail(e);
    } finally {
      if (mine === turn.current) setLearner(false);
    }
  };

  return (
    <div className="lab">
      {rest && <Rest {...rest} />}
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

      <Letters
        lang={lang}
        label={t("lab.language")}
        onPick={(l) => {
          clear();
          setWriting(false);
          setOwn({});
          setPick(0);
          setLang(l);
        }}
      />
      <EarRule lang={lang} />

      <div id="lab-panel" role="tabpanel" className="lab-panel" data-tab={tab}>
        {answer ? (
          <div role="status" className="lab-answer">
            {tab === "line" ? (
              <EarStrip report={answer.report} open={settled ? open : -1} onOpen={setOpen} ready={settled} />
            ) : (
              <ReadBack report={answer.report} open={open} onOpen={setOpen} />
            )}
            {(tab === "read" || settled) && <EarSays ear={ear} busy={busy} read={tab === "read"} />}
            <p className="note">
              {answer.saved ? t("lab.saved") : answer.cut ? t("lab.cut") : t("lab.time", { s: (answer.report.ms / 1000).toFixed(1) })}
            </p>
            {!answer.saved && answer.report.sarvam && <Made of={answer.report.sarvam} title="made.line" />}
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
            {guide && <><b>{guide[0]}</b><em>{guide[1]}</em></>}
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

      {sample && !answer && <p className="note">{t(sample.credit ? "lab.personNote" : "lab.sampleNote")}</p>}
      <div className="controls">
        <span>
          {sample && (
            <button type="button" className="side" disabled={mic !== "off"} onClick={() => (learner ? clear() : void hearLearner())}>
              <Icon name={learner ? "stop" : "sound"} />
              {t(sample.credit ? "lab.person" : "lab.sample")}
            </button>
          )}
        </span>
        {rest ? (
          <span />
        ) : (
          <TalkButton
            mic={mic}
            onTap={tap}
            max={ear.asks ? WORD.maxMs : tab === "read" ? PASSAGE.maxMs : LINE.maxMs}
            disabled={learner}
            label={learner ? t(sample?.credit ? "lab.personTalks" : "lab.playing") : ear.asks ? t("street.sayAgain", { word: ear.asks.meantRoman }) : t(answer ? "lab.again" : tab === "read" ? "lab.tapRead" : "lab.tap")}
          />
        )}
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
      {!rest && (
        <FilePick className="link lab-file" disabled={busy} onFile={onFile}>
          <Icon name="file" size={20} />
          {t("lab.file")}
        </FilePick>
      )}
      {sample?.credit && (
        <p className="note">
          <a href={sample.credit.url}>{sample.credit.text}</a>
        </p>
      )}
    </div>
  );
}
