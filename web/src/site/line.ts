import type { EarReport } from "../contract";

const SAYS = { ok: "right", slip: "wrong", missing: "not heard", unsure: "not sure" } as const;

/** A spoken line as painted tiles. With `judged`, each tile shows its verdict, and a wrong word shows what was heard. */
export function line(report: EarReport, judged = false): HTMLElement {
  const list = document.createElement("ol");
  list.className = "line";
  list.lang = report.lang.slice(0, 2) === "od" ? "or" : report.lang.slice(0, 2);
  for (const w of report.words) {
    const tile = document.createElement("li");
    tile.className = "said";
    const wrong = judged && w.verdict === "slip";
    const own = document.createElement("b");
    own.textContent = wrong ? w.heard : w.meant;
    const roman = document.createElement("i");
    roman.lang = "en";
    roman.textContent = wrong ? w.heardRoman : w.meantRoman;
    tile.append(own, roman);
    if (judged) {
      tile.dataset.verdict = w.verdict;
      const verdict = document.createElement("span");
      verdict.className = "sr";
      verdict.lang = "en";
      verdict.textContent = SAYS[w.verdict];
      tile.append(verdict);
    }
    list.append(tile);
  }
  return list;
}

/** Lights the word that is spoken at this second. */
export function mark(list: HTMLElement, report: EarReport, second: number) {
  report.words.forEach((w, i) => {
    const now = w.start !== undefined && w.end !== undefined && second >= w.start && second < w.end;
    (list.children[i] as HTMLElement).toggleAttribute("data-now", now);
  });
}
