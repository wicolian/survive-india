import { t } from "../i18n";
import { openPage, usePage } from "../pages";
import { Icon } from "../parts/Icon";
import { dueLines } from "./lines";

/** On the start page: one quiet row, and only on a day with a line to say again. */
export function LinesRow() {
  // The start page stays behind the other pages, so it counts again when they close.
  usePage();
  const n = dueLines().length;
  if (!n) return null;
  return (
    <button type="button" className="own-row lines-row" onClick={() => openPage("talk", "lines")}>
      <Icon name="voice" size={20} />
      <span>{n === 1 ? t("lines.one") : t("lines.due", { n })}</span>
      <Icon name="on" size={20} />
    </button>
  );
}
