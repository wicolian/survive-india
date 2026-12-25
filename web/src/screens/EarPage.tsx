import { useEffect, useRef, useState } from "react";
import type { EarReport, Lang } from "../contract";
import { MicError, type Clip } from "../audio/recorder";
import { useGame } from "../game/live";
import { NetError } from "../net/transport";
import { htmlLang, t, UI_LANGS, type Key } from "../i18n";
import { closePage } from "../pages";
import { EarStrip } from "../parts/EarStrip";
import { Icon } from "../parts/Icon";
import { TalkButton } from "../parts/TalkButton";
import type { Mic } from "../game/store";
import { Numbers } from "./Numbers";

const TRY: Partial<Record<Lang, string>> = {
  "kn-IN": "ನನ್ನ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ",
  "hi-IN": "मुझे स्टेशन जाना है",
  "ta-IN": "எனக்கு ஒரு பழம் வேண்டும்",
  "te-IN": "నాకు ఒక పండు కావాలి",
  "ml-IN": "എനിക്ക് ഒരു പഴം വേണം",
  "mr-IN": "मला स्टेशनला जायचं आहे",
  "bn-IN": "আমি স্টেশনে যাব",
  "gu-IN": "મારે સ્ટેશન જવું છે",
  "pa-IN": "ਮੈਂ ਸਟੇਸ਼ਨ ਜਾਣਾ ਹੈ",
  "od-IN": "ମୁଁ ଷ୍ଟେସନ ଯିବି",
};

export function EarPage() {
  return (
    <main className="page">
      <PageTop title={t("page.ear")} />
      <h1>{t("earPage.title")}</h1>
      <p className="lead">{t("earPage.lead")}</p>
      <ol className="steps">
        {([1, 2, 3] as const).map((n) => (
          <li key={n}>
            <span aria-hidden="true">{n}</span>
            <div>
              <h2>{t(`earPage.step${n}`)}</h2>
              <p>{t(`earPage.step${n}Body`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Numbers />
      <TryIt />
      <section>
        <h2>{t("earPage.api")}</h2>
        <p>{t("earPage.apiBody")}</p>
        <pre tabIndex={0}>
          {`curl ${location.origin}/v1/ear \\\n  -F lang=kn-IN \\\n  -F "text=${TRY["kn-IN"]}" \\\n  -F audio=@line.wav`}
        </pre>
      </section>
    </main>
  );
}

export function PageTop({ title }: { title: string }) {
  return (
    <header className="page-top">
      <button type="button" className="round plain" aria-label={t("back")} onClick={closePage}>
        <Icon name="back" />
      </button>
      <span>{title}</span>
    </header>
  );
}

function TryIt() {
  const { game, state } = useGame();
  const [lang, setLang] = useState<Lang>(state.scene?.lang ?? "kn-IN");
  const [text, setText] = useState(TRY[lang] ?? "");
  const [mic, setMic] = useState<Mic>("off");
  const [report, setReport] = useState<EarReport | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const last = useRef<Clip | null>(null);

  useEffect(() => () => game.recorder.cancel(), [game]);

  const send = async (clip: Clip) => {
    setMic("sending");
    setReport(await game.net.ear({ audio: clip.wav, text: text.trim(), lang, ui: state.ui }));
  };

  const run = async (job: () => Promise<void>) => {
    setWrong(null);
    try {
      await job();
    } catch (e) {
      if (e instanceof MicError) setWrong(t(`trouble.${e.problem}.title`));
      else if (e instanceof NetError) setWrong(e.said ?? t(`trouble.${e.failure}.title`));
      else if (!(e instanceof DOMException && e.name === "AbortError")) setWrong(t("trouble.server.title"));
    } finally {
      setMic("off");
    }
  };

  const tap = () => {
    if (mic === "listening") return game.recorder.finish();
    if (mic !== "off") return;
    if (!text.trim()) return setWrong(t("tryIt.empty"));
    setReport(null);
    setMic("opening");
    void run(async () => {
      const clip = await game.recorder.record({ onOpen: () => setMic("listening"), onLevel: game.level });
      if (!clip.spoke) return setWrong(t("street.quiet"));
      last.current = clip;
      await send(clip);
    });
  };

  return (
    <section className="try-it">
      <h2>{t("tryIt.title")}</h2>
      <p>{t("tryIt.body")}</p>
      <label className="field">
        <span>{t("tryIt.language")}</span>
        <span className="picker">
          <select
            value={lang}
            onChange={(e) => {
              const next = e.target.value as Lang;
              setLang(next);
              setText(TRY[next] ?? "");
              setReport(null);
            }}
          >
            {(Object.keys(TRY) as Lang[]).map((l) => (
              <option key={l} value={l}>
                {UI_LANGS[l]}
              </option>
            ))}
          </select>
          <Icon name="down" size={18} />
        </span>
      </label>
      <label className="field">
        <span>{t("tryIt.line")}</span>
        <textarea
          rows={2}
          maxLength={120}
          lang={htmlLang(lang)}
          value={text}
          onChange={(e) => (setText(e.target.value), setReport(null))}
        />
      </label>
      <TalkButton mic={mic} onTap={tap} max={10_000} label={t("tryIt.tap")} />
      {wrong && (
        <p className="note" role="alert">
          {wrong}
        </p>
      )}
      {report && (
        <div className="try-result" role="status">
          <EarStrip report={report} />
          <p className="note">{t(resultKey(report), { ms: (report.ms / 1000).toFixed(1) })}</p>
          <div className="pair">
            <button type="button" className="btn" onClick={() => last.current && void game.speaker.play(last.current.wav)}>
              <Icon name="play" size={20} />
              {t("ear.playYours")}
            </button>
          </div>
          <details>
            <summary>{t("tryIt.json")}</summary>
            <pre tabIndex={0}>{JSON.stringify(report, null, 2)}</pre>
          </details>
        </div>
      )}
    </section>
  );
}

const resultKey = (r: EarReport): Key =>
  r.words.some((w) => w.verdict === "slip" || w.verdict === "missing")
    ? "tryIt.slip"
    : r.words.some((w) => w.verdict === "unsure")
      ? "tryIt.unsure"
      : "tryIt.clear";
