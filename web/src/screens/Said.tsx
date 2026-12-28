import { useState } from "react";
import type { EarWord, TurnOut } from "../contract";
import { inDoubt } from "../ear/doubt";
import type { Said as Last } from "../game/store";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { gotUnsure, noDoubtLeft, notHeard } from "./EarSays";

/** More rows than this push the next line away on a small phone. */
const ROWS = 2;

/** A word that did not land, with what was heard. Null: there is nothing to say about this word alone. */
function row(w: EarWord): string | null {
  const meant = w.meantRoman, heard = w.heardRoman, meaning = w.slip?.heardMeaning;
  if (inDoubt(w)) return t("strip.ask", { meant, heard });
  if (w.verdict === "slip") return meaning ? t("strip.slipMeaning", { meant, heard, meaning }) : t("strip.slip", { meant, heard });
  if (w.verdict === "missing") return t("strip.missing", { meant });
  if (w.verdict === "ok") return w.disputed && w.plainRoman ? t("said.unsure", { meant, heard: w.plainRoman }) : null;
  return w.heard && w.heard !== w.meant ? t("said.unsure", { meant, heard }) : null;
}
const FIRST = { slip: 0, missing: 1, unsure: 2, ok: 3 };

/** What was heard of the last line, small, under his answer. It waits there until the player talks again. */
export function Said({ said, turn, who, gone }: { said: Last; turn: TurnOut; who: string; gone: boolean }) {
  const { report, fixed, remembered } = said;
  const [open, setOpen] = useState(false);
  const bad = report.words.toSorted((a, b) => FIRST[a.verdict] - FIRST[b.verdict]).flatMap((w) => row(w) ?? []);
  const last = report.words[fixed.at(-1) ?? -1];
  const unsure = notHeard(report);
  // He understood, and that is what counts. What our ear is not sure of is there for who asks.
  const understood = gotUnsure(report, turn);
  const good = remembered ? t("back.right", { word: remembered })
    : understood ? t("ear.gotYou", { who })
    : bad.length ? null
    : last ? t("ear.fixed", { meant: last.meantRoman })
    : null;
  const details = !understood ? [] : bad.length ? bad.slice(0, ROWS) : unsure && !noDoubtLeft(report, turn) ? [unsure] : [];
  const rows = good ? [] : bad.slice(0, ROWS);
  const line = <><Icon name="check" size={16} /> {good ?? t("said.right")}</>;
  return (
    // It keeps its room while the player talks, so his words above it do not jump.
    <div className="said" data-gone={gone || undefined}>
      {rows.map((text) => <p key={text}>{text}</p>)}
      {!rows.length && (unsure && !good ? <p>{unsure}</p>
        : details.length ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span>{line}</span></button>
        : <p>{line}</p>)}
      {open && details.map((text) => <p key={text}>{text}</p>)}
      {remembered && !understood && bad[0] && <p>{bad[0]}</p>}
    </div>
  );
}
