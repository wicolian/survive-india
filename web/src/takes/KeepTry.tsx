import { useEffect, useRef, useSyncExternalStore } from "react";
import { rich, t } from "../i18n";
import { takes } from "./index";

/** At the foot of the card of a word that slipped: keep this try, to hear it next to a later one? Nothing is kept before a yes. */
export function KeepTry() {
  const shown = useSyncExternalStore(takes.watch, takes.shown);
  // The button that was tapped is gone, so the focus goes to the answer. Not when nobody tapped.
  const tapped = useRef(false);
  const answer = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (tapped.current) answer.current?.focus();
    tapped.current = false;
  }, [shown]);
  if (!shown) return null;
  const word = <strong>{shown.word}</strong>;
  const no = () => void takes.no();
  if (shown.how === "ask")
    return (
      <div className="keep-try">
        <p>{rich("keep.ask", { word })}</p>
        <p className="note">{t("keep.how")}</p>
        <div className="pair">
          <button
            type="button"
            className="btn"
            onClick={() => {
              tapped.current = true;
              void takes.yes();
            }}
          >
            {t("keep.yes")}
          </button>
          <button type="button" className="link" onClick={no}>
            {t("keep.no")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="keep-try">
      <p role="status" ref={answer} tabIndex={-1}>
        {shown.how === "kept" ? rich("keep.kept", { word }) : t("keep.failed")}
      </p>
      {shown.how === "kept" && (
        <button type="button" className="link" onClick={no}>
          {t("keep.undo")}
        </button>
      )}
    </div>
  );
}
