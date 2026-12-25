import { use } from "react";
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
  const seconds = state.ear?.report.words.some((w) => w.verdict === "slip") ? watch.live() : null;
  return (
    <p className="watch-tag" role="status">
      {seconds !== null ? t("watch.live", { s: seconds.toFixed(1) }) : t("watch.recorded")}
    </p>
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
