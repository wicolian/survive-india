import type { ReactNode } from "react";
import type { Resting } from "../ear/rest";
import { useGame } from "../game/live";
import { htmlLang, t } from "../i18n";
import type { Lang } from "../contract";
import { Icon } from "./Icon";

/** The clock of the reader, wherever that is. */
const clock = (seconds: number, ui: Lang) =>
  new Intl.DateTimeFormat(`${htmlLang(ui)}-IN-u-nu-latn`, { hour: "numeric", minute: "2-digit" }).format(
    new Date(Math.round((Date.now() + seconds * 1000) / 60_000) * 60_000),
  );

/** A limit is reached. Nothing is broken: say so quietly, say when it ends, and offer the recorded ride at once. */
export function Rest({ full, retryAfter, children }: Resting & { children?: ReactNode }) {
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
        <a className="btn main wide" href="?watch=1">
          <Icon name="play" size={20} />
          {t("trouble.budget.watch")}
        </a>
        {children}
      </div>
    </div>
  );
}
