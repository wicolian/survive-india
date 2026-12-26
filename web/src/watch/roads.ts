import type { EarReport, TurnOut } from "../contract";
import { clipFrom } from "../ear/samples";
import type { Clip } from "../audio/recorder";
import type { RideSlip, State } from "../game/store";
import { LINES } from "./lines";
import lizard from "./lizard.json";
import type { Step, Tape } from "./tape";

/** What the pick of the viewer does to the ride. `right`: the village at once. `fixed`: the lizard, and then the village.
 *  `left`: the lizard, and the learner says the village. */
export type Road = "right" | "fixed" | "left";

export const roadOf = (picks: readonly boolean[]): Road | null => (picks[0] ? "right" : picks.some(Boolean) ? "fixed" : picks.length ? "left" : null);

// The other ride: the same voices and the same first lines, and there the lizard counted. So his price after it is on tape too.
const other = lizard as unknown as Tape;
const [, slipped, mended, asks, offers, ends] = other.steps as [Step, Step & { kind: "turn" }, Step, Step & { kind: "turn" }, Step & { kind: "turn" }, Step];
// Cut from his first price to the last offer, as in the ride on the page.
const toTheBill: Step[] = [{ ...asks, out: { ...asks.out, say: offers.out.say } }, ends];
/** The sounds of the other ride that the page did not load yet. */
export const otherSounds = [asks.clip, asks.out.npc.audio, ends.clip, ends.kind === "turn" ? ends.out.npc.audio : undefined].filter((s) => s !== undefined);

/** Where the word is in the right recording of `LINES`, in seconds (ear/listens.json). */
const SAID: [number, number] = [0.38, 0.78];
export const rightClip = () => clipFrom(LINES.find((l) => l.right)!.clip).catch(() => null);

interface From {
  /** The game at the moment of the pick: the ear has the line of the slip. */
  state: State;
  /** The price that waited for the word. */
  quote: TurnOut;
  /** The learner offers less for it, and what he says then. */
  bargain: Step[];
  said: Clip | null;
}

/** Where the ride goes on: the steps that are left on the tape, and how the street stands. */
export function goesOn(road: Road, { state, quote, bargain, said }: From): { steps: Step[]; next: Partial<State> } {
  const ear = state.ear!;
  const slip = (report: EarReport): RideSlip => ({
    word: report.words[ear.open]!,
    report,
    lang: report.lang,
    before: { clip: ear.clip, span: ear.spans[ear.open] },
    fixed: false,
  });
  const now = said ? { now: { clip: said, span: SAID } } : {};
  if (road === "right")
    return {
      steps: bargain,
      next: { mode: "yours", turn: quote, saying: quote.npc, firstQuote: quote.money.asked, ear: null, prop: null, slips: [], cleared: [{ ...slip(ear.report), ...now, fixed: true }] },
    };
  const counted = slip(slipped.out.ear!);
  if (road === "fixed")
    return { steps: toTheBill, next: { mode: "yours", turn: slipped.out, saying: null, ear: null, prop: null, slips: [{ ...counted, ...now, fixed: true }], cleared: [] } };
  return {
    steps: [mended, ...toTheBill],
    next: { mode: "review", turn: slipped.out, ear: { ...ear, report: counted.report, takes: {}, fixed: [], tries: 0 }, slips: [counted], cleared: [] },
  };
}
