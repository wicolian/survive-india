import type { Said } from "./line";
import { answerTo, gist, moves, type Spot } from "./read";
import { CALLS } from "./recorded";
import type { Tongue } from "./tongues";
import { match } from "./turns";
import { helpWord } from "./verdict";

interface Example {
  kind: "place" | "left" | "right";
  text: string;
  sound: string;
  part: { from: number; to: number } | undefined;
}

/** The words on the receipt are the passenger's. The sound is always an example. */
function example(text: string, tongue: Tongue, to: Spot, reply: string): Example | null {
  if (text.includes("?")) return null;
  const { boards, lang, ways } = tongue;
  if (to === "pump") {
    // None of the three help buttons says right. The recorded passenger does.
    const call = CALLS[lang];
    const from = call.starts[1]!;
    const end = call.lines.find(([ms, who]) => ms > from && who === "you")!;
    const clean = (s: string) => s.normalize().replace(/[.!।]+$/u, "").trim();
    const full = tongue.lines[1]!.own.replace(ways.left, ways.right);
    if (![ways.right, end[2], full].some((right) => clean(text) === clean(right))) return null;
    return { kind: "right", text, sound: call.sound, part: { from: from / 1000, to: end[0] / 1000 } };
  }
  const phrase = match(text, tongue);
  if (!phrase) return null;
  const { line } = phrase;
  const place = line === tongue.lines[0];
  if (place && to !== "bakery" && !reply.normalize().includes(boards.bakery) && gist(reply, tongue) !== "manju.saysWhich") return null;
  if (!place && to !== "turned" && to !== "bakery") return null;
  return { kind: place ? "place" : "left", text, sound: line.sound, part: helpWord(lang, line, phrase.text) ?? undefined };
}

/** Use the same replies as the moving map. A transcript alone cannot put him at
 * the pump or earn a line. A repeated question tells us he still needs a turn,
 * never that the passenger pronounced anything wrong. */
export function trip(lines: Said[], tongue: Tongue, start: Spot = "gate") {
  const path: Spot[] = [start];
  const understood: Example[] = [];
  const attempts: string[] = [];
  let asking = false;
  let passenger = "";
  for (const { who, text } of lines) {
    if (who === "you") {
      passenger = text.trim();
      continue;
    }
    const from = path.at(-1)!;
    const to = moves(text, from, tongue);
    if (to !== from) path.push(to);
    const about = gist(text, tongue);
    const turn: boolean = to !== "turned" && to !== "bakery" &&
      (answerTo(text, to, tongue) === 1 || (asking && about === "manju.saysAgain"));
    const replied = about !== "manju.saysAgain" && about !== "manju.saysLanguage";
    if (passenger && replied && (to !== from || about === "manju.saysWhich" || text.includes(tongue.boards.bakery))) {
      const heard = example(passenger, tongue, to, text);
      if (heard && !understood.some((x) => x.kind === heard.kind)) understood.push(heard);
    }
    if (asking && turn && passenger && !passenger.includes("?") &&
        (about === "manju.saysWhich" || about === "manju.saysAgain") &&
        !tongue.words.right.test(passenger) && !passenger.includes(tongue.boards.bakery) &&
        !passenger.includes(tongue.lines[2]!.own)) attempts.push(passenger);
    asking = turn;
    passenger = "";
    if (to === "bakery") break;
  }
  return { path, understood, attempts, asking };
}
export type Trip = ReturnType<typeof trip>;
