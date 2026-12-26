import { useEffect, useState } from "react";
import { useGame } from "../game/live";
import type { Trouble } from "../game/store";
import { t, type Key } from "../i18n";
import { askForKey } from "../own-key";
import { openPage } from "../pages";
import { WatchButton } from "../watch/WatchParts";
import { useNewPayer } from "./OwnKey";
import { Rest } from "./Rest";
import { TellLink } from "./Tell";

/** The microphone is not there. The ride goes on without it, so no person is stuck here. */
const NO_MIC = new Set<string>(["denied", "nomic", "micbusy", "unsupported"]);
const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);

/** What went wrong, in plain words, and the one thing to do about it. */
export function TroubleCard({ trouble }: { trouble: Trouble }) {
  const { game, state } = useGame();
  const [left, setLeft] = useState(trouble.code === "busy" ? (trouble.retryAfter ?? 5) : 0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  // Back on the network: say so by doing it.
  useEffect(() => {
    if (trouble.code !== "offline") return;
    const back = () => trouble.again();
    addEventListener("online", back);
    return () => removeEventListener("online", back);
  }, [trouble]);

  const { code } = trouble;
  const aboutKey = code === "sarvam_key" || code === "sarvam_wallet";
  useNewPayer(() => (code === "budget" || aboutKey) && trouble.again());
  const body: Key =
    code === "denied"
      ? isApple
        ? "trouble.denied.apple"
        : "trouble.denied.other"
      : code === "offline" && state.turn
        ? "trouble.offline.kept"
        : `trouble.${code}.body`;

  const noMic = NO_MIC.has(code);
  const watch = <WatchButton className="link" />;
  const goOn = (className: string) => (
    <button type="button" className={className} onClick={game.withoutMic}>
      {t("trouble.goOn")}
    </button>
  );

  const leave = state.screen !== "start" && !noMic && (
    <button type="button" className="link" onClick={() => history.back()}>
      {t("trouble.leave")}
    </button>
  );

  if (code === "gone" && state.screen === "start")
    return (
      <div className="trouble" role="alert">
        <p>{t("practice.missing")}</p>
        <a className="btn wide" href="/account/">{t("save.open")}</a>
        <button type="button" className="link" onClick={trouble.again}>{t("trouble.leave")}</button>
      </div>
    );

  if (code === "budget")
    return (
      <Rest full={trouble.full} retryAfter={trouble.retryAfter}>
        <button type="button" className="link" onClick={() => openPage("ear")}>
          {t("trouble.seeEar")}
        </button>
        {leave}
      </Rest>
    );

  return (
    <div className="trouble" role="alert">
      <h2>{t(`trouble.${code}.title`)}</h2>
      <p>{t(body, { n: left })}</p>
      {noMic && code !== "nomic" && <p>{t("trouble.goOnHow")}</p>}
      <div className="stack">
        {code === "unsupported" ? (
          <button
            type="button"
            className="btn main wide"
            onClick={() => void navigator.clipboard?.writeText(location.href).then(() => setCopied(true))}
          >
            {t(copied ? "trouble.copied" : "trouble.copy")}
          </button>
        ) : code === "nomic" ? (
          goOn("btn main wide")
        ) : (
          <button
            type="button"
            className="btn main wide"
            disabled={left > 0}
            onClick={() => (aboutKey ? askForKey(code) : code === "gone" ? game.board() : trouble.again())}
          >
            {left > 0
              ? t("trouble.wait", { n: left })
              : t(aboutKey ? "key.change" : code === "gone" ? "trouble.newRide" : code === "offline" && state.turn ? "trouble.send" : "trouble.again")}
          </button>
        )}
        {noMic && (
          <div className="links">
            {watch}
            {code === "nomic" ? (
              <button type="button" className="link" onClick={trouble.again}>
                {t("trouble.again")}
              </button>
            ) : (
              goOn("link")
            )}
          </div>
        )}
        {(code === "busy" || code === "offline" || (state.screen === "start" && !noMic)) && watch}
        {leave}
        {code !== "offline" && <TellLink />}
      </div>
    </div>
  );
}
