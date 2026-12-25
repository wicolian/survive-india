import { use, useState } from "react";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { WatchContext } from "./context";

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
  async function check() {
    setBusy(true);
    try {
      const report = await watch.check();
      const word = report.words.find((w) => w.meantRoman === "haLLi");
      const heard = word && (word.verdict === "ok" || word.verdict === "slip") ? word.heardRoman : null;
      const seconds = watch.live();
      const source = seconds === null ? "Saved answer." : t("watch.live", { s: seconds.toFixed(1) });
      setResult(source + (heard ? ` It heard ${heard}.` : " It could not tell."));
    } catch {
      setResult("The live check failed. The ride still shows the saved answer.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <button type="button" className="btn wide" disabled={busy} onClick={check} aria-describedby="check-cost">
        {busy ? "Checking the village line..." : "Check this clip live"}
      </button>
      <p className="note" id="check-cost">Uses the live voice budget for the recorded village line.</p>
      <p role="status" className="note">{result}</p>
    </div>
  );
}

export function WatchDock() {
  const watch = use(WatchContext)!;
  return (
    <div className="dock stack">
      <YourTurn className="btn main wide" />
      <button type="button" className="link" onClick={watch.play}>
        {t("watch.again")}
      </button>
    </div>
  );
}

/** `_top`: this page can sit in a frame. */
const YourTurn = ({ className }: { className: string }) => (
  <a className={className} href="/play/" target="_top">
    {t("watch.yourTurn")}
  </a>
);
