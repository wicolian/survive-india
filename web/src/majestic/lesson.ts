import type { EarReport } from "../contract";
import { isThisLine } from "../ear/other-line";

type Target = {
  lang: string;
  words: readonly { own: string }[];
  at: number;
  heard: { own: string };
  gentle: boolean;
};

/** An incomplete line, a disputed sound or a different slip merits another try.
 * Only the selected pair can trigger the joke. A tap is never a voice verdict. */
export function pronunciation(
  line: Target,
  report: EarReport,
): "match" | "other" | "retry" {
  if (
    report.lang !== line.lang ||
    report.words.length !== line.words.length ||
    report.lost ||
    !isThisLine(report)
  )
    return "retry";
  for (const [i, word] of report.words.entries()) {
    if (
      word.meant !== line.words[i]?.own ||
      word.disputed ||
      (i !== line.at && word.verdict !== "ok")
    )
      return "retry";
  }
  const focus = report.words[line.at];
  if (focus?.verdict === "ok" && focus.heard === focus.meant) return "match";
  if (
    focus?.verdict === "slip" &&
    focus.heard === line.heard.own &&
    focus.proof === "together" &&
    report.state === "strict" &&
    !line.gentle
  )
    return "other";
  return "retry";
}

export type Stamp = { recalled: boolean; spoken: boolean };
export function finish(
  previous: Stamp | undefined,
  unaided: boolean,
  spoken: boolean,
): Stamp {
  return {
    recalled: unaided || previous?.recalled === true,
    spoken: spoken || previous?.spoken === true,
  };
}
