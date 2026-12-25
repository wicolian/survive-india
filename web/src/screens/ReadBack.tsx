import type { EarReport } from "../contract";
import { inDoubt } from "../ear/doubt";
import { addedTo, readingOf, readRight } from "../ear/reading";
import { htmlLang, t } from "../i18n";

/** A passage, read aloud: one number, and the text with the words that changed. */
export function ReadBack({ report, open, onOpen }: { report: EarReport; open: number; onOpen: (i: number) => void }) {
  const r = readingOf(report);
  const added = addedTo(report);
  const extra = (at: number) =>
    added.filter((w) => w.at === at).map((w, i) => (
      <ins key={`${at}+${i}`}>{w.text} </ins>
    ));
  return (
    <>
      <div className="speed">
        {r.perMinute !== null && (
          <p>
            <b>{r.perMinute}</b> {t("read.perMinute")}
          </p>
        )}
        <ul>
          <li data-tone="right">{t("read.right", { n: r.right - r.unsure })}</li>
          {r.changed > 0 && <li data-tone="wrong">{t("read.changed", { n: r.changed })}</li>}
          {r.skipped > 0 && <li data-tone="gone">{t("read.skipped", { n: r.skipped })}</li>}
          {added.length > 0 && <li data-tone="unsure">{t("read.added", { n: added.length })}</li>}
          {r.unsure > 0 && <li data-tone="unsure">{t("read.unsure", { n: r.unsure })}</li>}
        </ul>
      </div>
      <p className="read-back" lang={htmlLang(report.lang)}>
        {report.words.map((w, i) =>
          readRight(w) ? (
            <span key={i}>
              {extra(i)}
              {w.meant}{" "}
            </span>
          ) : (
            <span key={i}>
              {extra(i)}
              <button type="button" data-verdict={inDoubt(w) ? "ask" : w.verdict} aria-pressed={open === i} onClick={() => onOpen(i)}>
                {w.verdict === "slip" && w.heard && !inDoubt(w) ? (
                  <ruby>
                    {w.meant}
                    <rt>{w.heard}</rt>
                  </ruby>
                ) : (
                  w.meant
                )}
              </button>{" "}
            </span>
          ),
        )}
        {extra(report.words.length)}
      </p>
    </>
  );
}
