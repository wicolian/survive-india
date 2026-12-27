import type { EarReport, EarWord, Lang, Line, OwnResult, OwnTalk, OwnTurn, OwnWord, TurnOut } from "../contract";
import { t } from "../i18n";
import words from "./example.json";

/** An own talk that needs no microphone, no network voice and no money. Its sounds and its ear answers are the recorded ride of
 *  /play/?watch=1: Bulbul speaks both parts, and the real server answered on the day in `made`. We put three lines of that ride
 *  together as a talk. The model did not plan it, and the page says that it is a recording. */
export interface Example {
  talk: OwnTalk;
  choose: (choice: number, retry: boolean) => OwnResult;
  /** What the learner says, and what came back. */
  steps: { clip: string; out: OwnTurn }[];
}

interface Step {
  clip: string;
  out: Partial<TurnOut> & Partial<EarWord> & { turn?: TurnOut };
}

export async function openExample(ui: Lang): Promise<Example> {
  const ride = (await import("../watch/ride.json")).default as unknown as { start: TurnOut; steps: Step[] };
  const own = (words as Record<string, Record<string, string>>)[ui] ?? {};
  const say = (key: keyof (typeof words)["en-IN"]) => own[key] ?? words["en-IN"][key];
  const [hello, slip, fixed, second, , last] = ride.steps as [Step, Step, Step, Step, Step, Step];

  const line = (id: string, ear: EarReport, meaning: string, audio?: string): Line => {
    const offered = ride.steps.flatMap((s) => s.out.say ?? []).find((l) => l.text === ear.meant);
    return { id, text: ear.meant, roman: offered?.roman ?? ear.words.map((w) => w.meantRoman).join(" "), meaning, ...(audio ? { audio } : {}) };
  };
  const npc = (l: Line, meaning: string): Line => ({ ...l, meaning });
  const heard = slip.out.ear!;
  const wrong = heard.words.find((w) => w.verdict === "slip")!;
  const meanings = { meantMeaning: say("village"), heardMeaning: say("lizard") };
  const mine = { ...wrong, slip: { ...wrong.slip!, ...meanings, ...(ui === "en-IN" ? {} : { tip: say("tip") }) } };
  const word: OwnWord = {
    text: wrong.meant, roman: wrong.meantRoman, meaning: say("village"), heard: wrong.heard, heardRoman: wrong.heardRoman, heardMeaning: say("lizard"),
    audio: wrong.audio!, practice: false,
  };
  const turn = (at: number, more: Partial<OwnTurn>): OwnTurn => ({ talk: "", step: "goes", at, over: at > 2, watch: [], ...more });
  const { turn: _, ...again } = fixed.out;
  // Only the word alone sounded like a lizard. As in a live talk it is a question, and it is not on the card.
  return {
    talk: {
      talk: "example", lang: "kn-IN", ear: "strict", who: "Manju", scene: "bengaluru-auto", city: "bengaluru", topic: "other", place: "ride",
      role: say("role"), goal: say("goal"),
      opening: npc(hello.out.npc!, say("opening")),
      lines: [line("line1", heard, say("line1")), line("line2", second.out.ear!, say("line2"), second.clip), line("line3", last.out.ear!, say("line3"), last.clip)],
    },
    // The driver's last recording already tells the passenger what to do. Keep it off the screen until they choose.
    choose: (choice, retry) => choice === 0
      ? { right: true, meaning: say("answer3") }
      : { right: false, meaning: say("answer3"), consequence: t("own.left"), ...(!retry && { retry: "example" }) },
    steps: [
      { clip: slip.clip, out: turn(0, { step: "ask", npc: npc(slip.out.npc!, say("lizardSeat")), word, ear: { ...heard, words: heard.words.map((w) => (w === wrong ? mine : w)) } }) },
      { clip: fixed.clip, out: turn(1, { npc: npc(fixed.out.turn!.npc, say("answer1")), ear: { ...heard, meant: wrong.meant, heard: wrong.meant, words: [again as unknown as EarWord] } }) },
      { clip: second.clip, out: turn(2, { npc: npc(second.out.npc!, say("answer2")), ear: second.out.ear! }) },
      { clip: last.clip, out: turn(3, { surprise: { audio: last.out.npc!.audio!, actions: [t("own.getIn"), t("own.wait")] }, ear: last.out.ear! }) },
    ],
  };
}

/** The talk itself tells, because it plays on from the tap that opened it, and that moment knows no recording yet. */
export const isExample = ({ talk }: OwnTalk) => talk === "example";

/** The wish that this talk would come from. */
export const exampleWish = (ui: Lang): string => (words as Record<string, Record<string, string>>)[ui]?.wish ?? words["en-IN"].wish;
export const exampleTag = () => t("own.recorded");
