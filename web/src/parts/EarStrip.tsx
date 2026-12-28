import type { CSSProperties } from "react";
import type { EarReport, EarWord } from "../contract";
import { choice } from "../ear/choice";
import { doubtful, inDoubt } from "../ear/doubt";
import { SETTLE, tileMs, tilesOf } from "../game/store";
import { htmlLang, t } from "../i18n";
import { Icon, type IconName } from "./Icon";

/** A word in doubt gets no mark: the ear has nothing to say about it. Under one word it could not tell stands "not sure".
 *  With more of them the line below the tiles says it once: six labels in a row looked like six mistakes. */
const MARK: Partial<Record<EarWord["verdict"], IconName>> = { ok: "check", slip: "ear", missing: "ear" };

const says = (w: EarWord) => {
  const meant = w.meantRoman;
  if (inDoubt(w)) return t("strip.ask", { meant, heard: w.heardRoman });
  if (w.verdict === "slip") {
    const meaning = w.slip?.heardMeaning;
    return meaning
      ? t("strip.slipMeaning", { meant, heard: w.heardRoman, meaning })
      : t("strip.slip", { meant, heard: w.heardRoman });
  }
  if (doubtful(w)) return t("ear.notHeard", { word: meant });
  return t(`strip.${w.verdict}`, { meant });
};

interface Props {
  report: EarReport;
  /** The word that is open, or -1. */
  open?: number;
  fixed?: number[];
  onOpen?: (i: number) => void;
  /** The words can be opened now. Before that they are buttons at rest, so the tiles never start again. */
  ready?: boolean;
  /** He understood the line, and that stands over it: a word that we are not sure of looks like the others, and no word has a tick. */
  calm?: boolean;
}

/** The ear strip: the line you said, as painted tiles. A clear word is painted green. A red word turns over and shows
 *  what it sounded like. A word in doubt stays unpainted: no colour, no mark. When it sounded like another word alone, it has a yellow edge. */
export function EarStrip({ report, open = -1, fixed = [], onOpen, ready = false, calm = false }: Props) {
  let n = 0;
  const tiles = tilesOf(report), step = tileMs(tiles);
  const oneUnsure = report.words.filter((w) => w.verdict === "unsure").length === 1;
  const flipAt = SETTLE.base + tiles * step;
  return (
    <ol
      className="strip"
      data-calm={calm || undefined}
      data-many={report.words.filter((w) => w.verdict === "slip" || w.verdict === "missing").length > 1 || undefined}
      style={{ "--flip-at": `${flipAt}ms` } as CSSProperties}>
      {report.words.map((w, i) => {
        const other = choice(report, w, { more: t("choice.more"), less: t("choice.less") });
        const asks = !!other || inDoubt(w);
        const turned = w.verdict === "slip" && !asks;
        const mark = asks || calm || doubtful(w) ? undefined : MARK[w.verdict];
        const from = n;
        n += Math.max(1, w.aksharas.length);
        const face = (
          <>
            <span className="word-turn">
              <span className="word-front" aria-hidden="true">
                {w.aksharas.map((a, j) => (
                  <span
                    key={j}
                    className="tile"
                    data-off={(!a.ok && !asks) || undefined}
                    style={{ "--d": `${SETTLE.base + (from + j) * step}ms` } as CSSProperties}
                  >
                    <b lang={htmlLang(report.lang)}>{a.text}</b>
                    <i>{a.roman}</i>
                  </span>
                ))}
              </span>
              {turned && (
                <span className="word-back" aria-hidden="true">
                  <span className="tile">
                    <b lang={htmlLang(report.lang)}>{w.heard}</b>
                    <i>{w.heardRoman}</i>
                  </span>
                </span>
              )}
            </span>
            <span className="word-mark" aria-hidden="true">
              {mark && <Icon name={mark} size={14} />}
              {turned && w.slip?.heardMeaning}
              {other ? other.said : w.verdict === "missing" && t("strip.gone")}
              {!other && w.verdict === "unsure" && oneUnsure && !calm && t("strip.notSure")}
            </span>
            <span className="sr">{other ? t("choice.words", other) : calm ? w.meantRoman : says(w)}</span>
          </>
        );
        return (
          <li key={i} className="word" data-verdict={asks ? "ask" : calm ? "ok" : doubtful(w) ? "unsure" : w.verdict} data-fixed={fixed.includes(i) || undefined}>
            {onOpen ? (
              <button type="button" className="word-button" disabled={!ready || w.verdict === "unsure"} aria-pressed={open === i} onClick={() => onOpen(i)}>
                {face}
              </button>
            ) : (
              <span className="word-button">{face}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
