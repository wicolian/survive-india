import { use, useEffect, useRef, useState, type Ref } from "react";
import type { EarReport } from "../contract";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import { NetError } from "../net/transport";
import { Heard } from "../parts/HowHeard";
import { Village } from "../parts/Village";
import { Icon } from "../parts/Icon";
import { Meter } from "../parts/Meter";
import { StartWatch, WatchContext } from "./context";
import { LINE_WORD } from "./lines";
import fares from "./pick.json";
import { NO_FARE } from "./YourPick";

export function WatchButton({ className, label }: { className: string; label?: string }) {
  const start = use(StartWatch);
  const { state } = useGame();
  const [loading, setLoading] = useState(false);
  return (
    <button type="button" className={className} disabled={loading} onClick={() => {
      setLoading(true);
      void start().catch(() => location.assign("/play/?watch=1&go=1"));
    }}>
      <Icon name="play" size={18} />{loading ? t("watch.loading") : `${label ?? t("trouble.watch")}${state.ui === "en-IN" ? "" : ` ${t("watch.english").replaceAll(" ", "\u00a0")}`}`}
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

/** The fare of the recorded ride. When the viewer said lizard, his first price says what that did. */
export function RoadMeter() {
  const watch = use(WatchContext)!;
  const { state } = useGame();
  const asked = state.turn?.money.asked ?? 0;
  const lizard = !!watch.road() && watch.road() !== "right";
  const more = asked - fares.right.after;
  return (
    <Meter
      asked={asked}
      who={state.scene!.npc.name}
      saved={state.saved}
      none={lizard ? NO_FARE : undefined}
      cause={lizard && asked === fares.fixed.after ? { text: `Lizard: ₹${more} more`, bad: true } : undefined}
    />
  );
}

/** On the bill: what the first pick did to the fare. The prices are the ones of the game (pick.json). */
export function PickLine() {
  const watch = use(WatchContext);
  if (!watch) return null;
  const { right, fixed, never } = fares;
  const road = watch.road();
  const late = watch.late();
  if (road === "right")
    return <p className="receipt-cue"><b>You picked village.</b> After three lines he asked ₹{right.after}, not ₹{fixed.after}. Both rides end at ₹{right.paid}.</p>;
  if (road)
    return (
      <p className="receipt-cue">
        <b>You picked the lizard{road === "fixed" && " first"}.</b> After three lines he asked ₹{fixed.after}, not ₹{right.after}.{" "}
        {road === "fixed" ? "Your second pick" : "The fix of the learner"} kept it from ₹{never.after}. All end at ₹{fixed.paid}.
      </p>
    );
  if (late === null) return null;
  return (
    <p className="receipt-cue">
      <b>You picked {late ? "village" : "the lizard first"}.</b> On the ride, {late ? `he asks ₹${right.now} for that` : "he names no fare for that"}. This bill was paid before, so it stays.
    </p>
  );
}

/** What came back for Before. `seconds` is null when it is an answer that was kept. */
type Checked = { report: EarReport; seconds: number | null };

/** The only paid action on the recording. It always sends the first try, so everything here is about Before. */
export function CheckClip() {
  const watch = use(WatchContext)!;
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [failed, setFailed] = useState("");
  const part = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLElement>(null);
  useEffect(() => {
    // The answer, or why there is none: on a phone both are below the edge.
    const card = answer.current ?? (failed ? part.current : null);
    const sheet = card?.closest(".sheet-body");
    // Only the sheet moves. `scrollIntoView` takes the whole page with it.
    if (card && sheet) sheet.scrollTop += card.getBoundingClientRect().top - sheet.getBoundingClientRect().top - 16;
  }, [checked, failed]);
  async function check() {
    setBusy(true);
    setChecked(null);
    setFailed("");
    try {
      const report = await watch.check();
      setChecked({ report, seconds: watch.live() });
    } catch (e) {
      const limit = e instanceof NetError && e.failure === "budget";
      const why = !limit ? t("watch.failed") : t(e.full === "ever" ? "trouble.budget.ever" : "trouble.budget.title");
      setFailed(`${why}. ${t("watch.noNew")}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div ref={part} className="check-clip">
      <button type="button" className="link" disabled={busy} onClick={check} aria-describedby="check-cost">
        {t(busy ? "watch.rechecking" : "watch.recheck")}
      </button>
      <p className="note" id="check-cost">{t("watch.recheckCost")}</p>
      <p role="status" className="note">{failed}</p>
      {checked && <Rechecked ref={answer} {...checked} />}
    </div>
  );
}

function Rechecked({ report, seconds, ref }: Checked & { ref: Ref<HTMLElement> }) {
  const { line } = use(WatchContext)!.slip;
  const word = report.words.find((w) => w.meant === LINE_WORD);
  const says = !word ? null
    : word.verdict === "ok" ? t("ear.clear", { meant: word.meantRoman })
    : word.verdict === "slip" && word.heardRoman ? t(word.proof === "alone" ? "strip.ask" : "strip.slip", { meant: word.meantRoman, heard: word.heardRoman })
    : t("ear.notHeard", { word: word.meantRoman });
  return (
    <section ref={ref} className="slip-card recheck" aria-labelledby="recheck">
      <h2 id="recheck">{t("watch.recheckOf")}</h2>
      {line && (
        <div>
          <p>{line.roman}</p>
          <p lang={htmlLang(report.lang)}>{line.text}</p>
          <p className="recheck-means">{line.meaning}</p>
        </div>
      )}
      <div role="status">
        <p><b>{says}</b></p>
        <p>{seconds === null ? t("watch.kept") : t("watch.live", { s: seconds.toFixed(1) })}</p>
      </div>
      {word && <Heard word={word} report={report} />}
      <p className="note">{t("watch.onlyBefore")}</p>
    </section>
  );
}

export function WatchDock({ onTry }: { onTry: () => void }) {
  const { game } = useGame();
  const watch = use(WatchContext)!;
  // Who let the ride play can still choose. The yellow button is for that, until the lizard is gone.
  return (
    <div className="dock stack">
      {watch.passed() ? (
        <>
          <a className="btn main" href="/play/?watch=tomorrow">Preview tomorrow</a>
          <Village main={false} onOpen={game.speaker.stop} />
        </>
      ) : (
        <>
          <button type="button" className="btn main" onClick={onTry}><Icon name="voice" size={20} />{t("watch.try")}</button>
          <div className="pair">
            <a className="btn" href="/play/?watch=tomorrow">Preview tomorrow</a>
            <div className="stack"><Village main={false} onOpen={game.speaker.stop} /></div>
          </div>
        </>
      )}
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
