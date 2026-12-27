import type { EarWord, TurnOut } from "../contract";
import { inDoubt } from "../ear/doubt";
import type { Said as Last } from "../game/store";
import { t } from "../i18n";
import { Icon } from "../parts/Icon";
import { noDoubtLeft, notHeard } from "./EarSays";

/** More rows than this push the next line away on a small phone. */
const ROWS = 2;

/** A word that did not land, with what was heard. Null: there is nothing to say about this word alone. */
function row(w: EarWord): string | null {
  const meant = w.meantRoman, heard = w.heardRoman, meaning = w.slip?.heardMeaning;
  if (inDoubt(w)) return t("strip.ask", { meant, heard });
  if (w.verdict === "slip") return meaning ? t("strip.slipMeaning", { meant, heard, meaning }) : t("strip.slip", { meant, heard });
  if (w.verdict === "missing") return t("strip.missing", { meant });
  return w.verdict === "unsure" && w.heard && w.heard !== w.meant ? t("said.unsure", { meant, heard }) : null;
}
const FIRST = { slip: 0, missing: 1, unsure: 2, ok: 3 };

/** What was heard of the last line, small, under his answer. It waits there until the player talks again. */
export function Said({ said, turn, who, gone }: { said: Last; turn: TurnOut; who: string; gone: boolean }) {
  const { report, fixed, remembered } = said;
  const bad = report.words.toSorted((a, b) => FIRST[a.verdict] - FIRST[b.verdict]).flatMap((w) => row(w) ?? []);
  const last = report.words[fixed.at(-1) ?? -1];
  const good = remembered ? t("back.right", { word: remembered })
    : bad.length ? null
    : last ? t("ear.fixed", { meant: last.meantRoman })
    : noDoubtLeft(report, turn) && report.words.some((w) => w.verdict === "unsure") ? t("ear.gotYou", { who })
    : null;
  const rows = good ? [] : bad.slice(0, ROWS);
  const unsure = good || rows.length ? null : notHeard(report);
  return (
    // It keeps its room while the player talks, so his words above it do not jump.
    <div className="said" data-gone={gone || undefined}>
      {rows.map((text) => <p key={text}>{text}</p>)}
      {!rows.length && (unsure ? <p>{unsure}</p> : <p><Icon name="check" size={16} /> {good ?? t("said.right")}</p>)}
      {remembered && bad[0] && <p>{bad[0]}</p>}
    </div>
  );
}
