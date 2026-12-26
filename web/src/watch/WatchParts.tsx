import { use, useEffect, useRef, useState } from "react";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { NetError } from "../net/transport";
import { Village } from "../parts/Village";
import { Icon } from "../parts/Icon";
import { StartWatch, WatchContext } from "./context";

export function WatchButton({ className, label }: { className: string; label?: string }) {
  const start = use(StartWatch);
  const [loading, setLoading] = useState(false);
  return (
    <button type="button" className={className} disabled={loading} onClick={() => {
      setLoading(true);
      void start().catch(() => location.assign("/play/?watch=1&go=1"));
    }}>
      <Icon name="play" size={18} />{loading ? "Loading ride..." : (label ?? t("trouble.watch"))}
    </button>
  );
}

export function Playback({ paused, focus, onPause, onTry }: { paused: boolean; focus: boolean; onPause: (paused: boolean) => void; onTry?: (() => void) | undefined }) {
  const watch = use(WatchContext)!;
  return (
    <div className="dock playback">
      {onTry ? (
        <button className="try-line" type="button" onClick={onTry}><Icon name="voice" size={20} />You try the next line</button>
      ) : (
        <p className="note">Recorded learner</p>
      )}
      <div>
        <button className="btn main" type="button" autoFocus={focus} onClick={() => onPause(!paused)}>{paused ? "Resume" : "Pause"}</button>
        <button className="btn" type="button" onClick={() => { onPause(true); watch.again(); }}>Replay line</button>
        <button className="btn" type="button" onClick={() => { watch.correction(); onPause(false); }}>Jump to fix</button>
      </div>
    </div>
  );
}

/** The first screen of the ride that plays by itself. */
export function WatchStart() {
  const watch = use(WatchContext)!;
  const { state } = useGame();
  return (
    <>
      <header className="top on-street">
        <p className="wordmark">{t("app.name")}</p>
      </header>
      <section className="sheet start">
        <div className="sheet-body">
          <h1>{t("start.title")}</h1>
          <p className="lead">{t("watch.lead")}</p>
        </div>
        <div className="dock stack">
          <button type="button" className="btn main wide" disabled={!state.scene} onClick={watch.play}>
            <Icon name="play" size={20} />
            {t("watch.go")}
          </button>
          <YourTurn className="link" />
        </div>
      </section>
    </>
  );
}

/** Says what is recorded and what is not, all the way through. */
export function WatchTag() {
  const watch = use(WatchContext);
  const { state } = useGame();
  if (!watch || state.screen !== "street") return null;
  return <p className="watch-tag" role="status">{t("watch.recorded")}</p>;
}

/** This is the only paid action on the recording. Keep it apart from the saved verdict. */
export function CheckClip() {
  const watch = use(WatchContext)!;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (result) status.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  async function check() {
    setBusy(true);
    setResult("");
    try {
      const report = await watch.check();
      const word = report.words.find((w) => w.meantRoman === "haLLi");
      const heard = word?.verdict === "ok" ? "The word passed."
        : word?.verdict === "slip" && word.heardRoman
          ? word.proof === "alone" ? `Alone it sounded like ${word.heardRoman}. Ask again.` : `It sounded like ${word.heardRoman}.`
          : "It could not tell.";
      const seconds = watch.live();
      const source = seconds === null ? "Saved answer." : t("watch.live", { s: seconds.toFixed(1) });
      setResult(`${source} ${heard}`);
    } catch (e) {
      const limit = e instanceof NetError && e.failure === "budget";
      const why = !limit ? "Live check failed" : t(e.full === "ever" ? "trouble.budget.ever" : "trouble.budget.title");
      setResult(`${why}. Saved answer shown.`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="check-clip">
      <button type="button" className="link" disabled={busy} onClick={check} aria-describedby="check-cost">
        {busy ? "Checking the village line..." : "Check this clip live"}
      </button>
      <p className="note" id="check-cost">Uses the live voice budget.</p>
      <p ref={status} role="status" className="note">{result}</p>
    </div>
  );
}

export function WatchDock() {
  const { game } = useGame();
  const watch = use(WatchContext)!;
  const on = watch.passed();
  return (
    <div className="dock stack">
      {on > 0 && <p className="note passed">You heard the difference on {on === 1 ? "the first try" : on === 2 ? "the second try" : `try ${on}`}.</p>}
      <a className="btn main" href="/play/?watch=tomorrow">Preview tomorrow</a>
      <Village main={false} onOpen={game.speaker.stop} />
      <div className="pair">
        <YourTurn className="link" />
        <button type="button" className="link" onClick={watch.play}>
          {t("watch.again")}
        </button>
      </div>
    </div>
  );
}

/** `_top`: this page can sit in a frame. */
const YourTurn = ({ className }: { className: string }) => (
  <a className={className} href="/play/" target="_top">
    {t("watch.yourTurn")}
  </a>
);
