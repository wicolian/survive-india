import { useEffect, useState } from "react";
import { useGame } from "../game/live";
import type { Trouble } from "../game/store";
import { t, type Key } from "../i18n";
import { openPage } from "../pages";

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
  const body: Key =
    code === "denied"
      ? isApple
        ? "trouble.denied.apple"
        : "trouble.denied.other"
      : code === "offline" && state.turn
        ? "trouble.offline.kept"
        : `trouble.${code}.body`;

  return (
    <div className="trouble" role="alert">
      <h2>{t(`trouble.${code}.title`)}</h2>
      <p>{(code === "input" || code === "server") && trouble.said ? trouble.said : t(body, { n: left })}</p>
      <div className="stack">
        {code === "budget" ? (
          <button type="button" className="btn main wide" onClick={() => openPage("ear")}>
            {t("trouble.seeEar")}
          </button>
        ) : code === "unsupported" ? (
          <button
            type="button"
            className="btn main wide"
            onClick={() => void navigator.clipboard?.writeText(location.href).then(() => setCopied(true))}
          >
            {t(copied ? "trouble.copied" : "trouble.copy")}
          </button>
        ) : (
          <button
            type="button"
            className="btn main wide"
            disabled={left > 0}
            onClick={() => (code === "gone" ? game.board() : trouble.again())}
          >
            {left > 0
              ? t("trouble.wait", { n: left })
              : t(code === "gone" ? "trouble.newRide" : code === "offline" && state.turn ? "trouble.send" : "trouble.again")}
          </button>
        )}
        {state.screen !== "start" && (
          <button type="button" className="link" onClick={() => history.back()}>
            {t("trouble.leave")}
          </button>
        )}
      </div>
    </div>
  );
}
