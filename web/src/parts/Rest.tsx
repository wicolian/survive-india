import type { ReactNode } from "react";
import type { Resting } from "../ear/rest";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import type { Lang } from "../contract";
import { askForKey } from "../own-key";
import { WatchButton } from "../watch/WatchParts";

/** The clock of the reader, wherever that is. */
const clock = (seconds: number, ui: Lang) =>
  new Intl.DateTimeFormat(`${htmlLang(ui)}-IN-u-nu-latn`, { hour: "numeric", minute: "2-digit" }).format(
    new Date(Math.round((Date.now() + seconds * 1000) / 60_000) * 60_000),
  );

/** A limit is reached. Nothing is broken: say so quietly, say when it ends, and offer the recorded ride at once, or what the page has. */
export function Rest({ full, retryAfter, first, children }: Resting & { first?: ReactNode; children?: ReactNode }) {
  const { state } = useGame();
  const ever = full === "ever";
  return (
    <div className="trouble rest" role="status">
      <h2>{t(ever ? "trouble.budget.ever" : "trouble.budget.title")}</h2>
      {full && (
        <p>
          {t(ever ? "trouble.budget.everBody" : full === "you" ? "trouble.budget.you" : "trouble.budget.body")}
          {!ever && !!retryAfter && ` ${t("trouble.budget.back", { when: clock(retryAfter, state.ui) })}`}
        </p>
      )}
      <div className="stack">
        {first ?? <WatchButton className="btn main wide" label={t("trouble.budget.watch")} />}
        <button type="button" className="btn wide" aria-haspopup="dialog" onClick={() => askForKey("closed")}>
          {t("key.offer")}
        </button>
        {children}
      </div>
    </div>
  );
}
