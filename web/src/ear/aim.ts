import type { EarSlip, EarWord } from "../contract";
import { cut, lettersOf } from "./parts";

/** The one part of a word that the player works on. It stays over all tries, with its tip, until the ear hears it right. */
export interface Aim {
  /** Index in the parts of the meant word. */
  part: number;
  /** So many Latin letters of the part close the sound before it: the r of "bar tii raa". */
  lead: number;
  tip: string;
  /** The part before this one, that came out right in the last try. */
  done?: string | undefined;
  /** The parts that were off, for each time that the ear could tell. The last one is the last try. */
  offs: number[][];
  /** The sound of each part that was off once: "b". */
  sounds: Record<number, string>;
}
type Place = Pick<Aim, "part" | "lead">;

/** A word around one part of it. */
export type Marked = [before: string, part: string, after: string];
type Both = Pick<EarWord, "meant" | "meantRoman" | "heard" | "heardRoman">;

const around = (parts: string[], at: number): Marked => [parts.slice(0, at).join(""), parts[at]!, parts.slice(at + 1).join("")];

function heardAround(w: Both, at: number): Marked | null {
  const parts = cut(w.heard, w.heardRoman);
  if (!parts) return null;
  const meant = lettersOf(w.meant), heard = lettersOf(w.heard);
  if (meant.length === parts.length) return parts[at] === undefined ? null : around(parts, at);
  // A sound more or less: only when all the rest is the same is it clear what stands in the place of the part.
  const end = parts.length - (meant.length - at - 1);
  const same = end > at && meant.every((m, i) => i === at || m === heard[i < at ? i : i - meant.length + heard.length]);
  return same ? [parts.slice(0, at).join(""), parts.slice(at, end).join(""), parts.slice(end).join("")] : null;
}

const CLOSES = /^(?:n[gy]|zh|c?chh?|[^aeiou]h?)(?=[^aeiou])/;
/** The first consonant of a cluster is said with the vowel before it. It stays out of the mark when it was right. A double sound is one. */
function leadOf(at: number, meant: string, heard: string): number {
  const first = at > 0 && CLOSES.exec(meant)?.[0];
  const same = first && CLOSES.exec(heard)?.[0] === first;
  return same && meant[first.length]!.toLowerCase() !== first[0]!.toLowerCase() ? first.length : 0;
}

const moved = ([before, part, after]: Marked, lead: string): Marked =>
  lead && part.startsWith(lead) ? [before + lead, part.slice(lead.length), after] : [before, part, after];

export function markMeant(w: Both, { part, lead }: Place): Marked | null {
  const parts = cut(w.meant, w.meantRoman);
  return parts?.[part] === undefined ? null : moved(around(parts, part), parts[part].slice(0, lead));
}

/** The same part in what the ear heard. Null: it is not clear which letters that is. */
export function markHeard(w: Both, { part, lead }: Place): Marked | null {
  const meant = cut(w.meant, w.meantRoman)?.[part], heard = heardAround(w, part);
  return meant !== undefined && heard ? moved(heard, meant.slice(0, lead)) : null;
}

const onset = (s: string) => /^[^aeiou]*/.exec(s)![0];

/** What to say and what came out, as short as it can be: "b" and "p", or "tii" and "ti". */
export function change(w: Both, aim: Place): { right: string; wrong: string } | null {
  const right = markMeant(w, aim)?.[1], wrong = markHeard(w, aim)?.[1];
  if (!right || !wrong || right === wrong) return null;
  const a = onset(right), b = onset(wrong);
  return a && b && a !== b && right.slice(a.length) === wrong.slice(b.length) ? { right: a, wrong: b } : { right, wrong };
}

/** The tip is about the kind of the slip. With two parts off, the one with a slip of that kind is first. */
function partOf(w: Both, { kind, at }: EarSlip): number {
  const vowel = kind === "length" || kind === "vowel";
  const fits = at.length > 1 && at.find((part) => {
    const meant = markMeant(w, { part, lead: 0 })?.[1], heard = markHeard(w, { part, lead: 0 })?.[1];
    return meant && heard && meant !== heard && (onset(meant) === onset(heard)) === vowel;
  });
  return typeof fits === "number" ? fits : (at[0] ?? 0);
}

const placeOf = (w: Both, part: number): Place =>
  ({ part, lead: leadOf(part, markMeant(w, { part, lead: 0 })?.[1] ?? "", markHeard(w, { part, lead: 0 })?.[1] ?? "") });

/** What to work on after this try. A try that tells nothing changes nothing. */
export function nextAim(was: Aim | undefined, w: EarWord): Aim | undefined {
  const slip = w.verdict === "slip" ? w.slip : undefined;
  if (!slip) {
    const { done: _, ...stays } = was ?? {};
    return was && (stays as Aim);
  }
  const sounds = { ...was?.sounds };
  for (const part of slip.at) {
    const place = placeOf(w, part), sound = change(w, place)?.right ?? markMeant(w, place)?.[1];
    if (sound) sounds[part] = sound;
  }
  const heard = { offs: [...(was?.offs ?? []), slip.at], sounds };
  if (was && slip.at.includes(was.part)) return { part: was.part, lead: was.lead, tip: was.tip, ...heard };
  return { ...placeOf(w, partOf(w, slip)), tip: slip.tip, ...heard, ...(was && { done: markMeant(w, was)?.[1] }) };
}

/** What the last try says next to the one before it.
 *  two: one more sound is off now. next: the sound to work on is right, and here is another one.
 *  unsure: the ear heard this sound right in one try and wrong in the other, so nobody is told that it is wrong. */
export type News = { what: "two" } | { what: "next" } | { what: "unsure"; sound: string };
export function newsOf({ part, done, offs, sounds }: Aim): News | null {
  const last = offs.at(-1) ?? [], before = offs.at(-2);
  if (!before) return null;
  // Off for the first time is news. Off and right again, or off once more after that, is a doubt.
  const flips = (i: number) => last.includes(i) !== before.includes(i) && offs.slice(0, -1).some((off) => off.includes(i));
  const doubt = done ? (flips(part) ? part : undefined) : [...before, ...last].find((i) => i !== part && flips(i));
  if (doubt !== undefined) return sounds[doubt] ? { what: "unsure", sound: sounds[doubt] } : null;
  if (done) return { what: "next" };
  return last.length === 2 && last.some((i) => !before.includes(i)) ? { what: "two" } : null;
}

/** One part of the word to say, over the same part of what came out. The end of a part closes it: the r of "bar". */
export interface Column {
  need: [part: string, end: string];
  came: [part: string, end: string];
  /** aim: the part to work on. doubt: that one too, and the ear is not sure of it. wrong: off in both of the last two tries. once: only in the last one, so it gets no blame. */
  off?: "aim" | "doubt" | "wrong" | "once" | undefined;
}

/** Null: it is not clear which letters stand for which. */
export function columns(w: EarWord, aim: Aim): Column[] | null {
  const need = cut(w.meant, w.meantRoman), came = cut(w.heard, w.heardRoman);
  if (!need || !came) return null;
  if (need.length !== came.length) {
    const a = markMeant(w, aim), b = markHeard(w, aim);
    return a && b && a.map((text, i) => ({ need: [text, ""], came: [b[i]!, ""], off: i === 1 ? "aim" as const : undefined }));
  }
  const last = aim.offs.at(-1) ?? [], before = aim.offs.at(-2) ?? [];
  const mine = aim.done && newsOf(aim)?.what === "unsure" ? "doubt" : "aim";
  const leads = need.map((text, i) => text.slice(0, i === aim.part ? aim.lead : leadOf(i, text, came[i]!)));
  const split = (parts: string[], i: number): [string, string] => {
    const own = (j: number) => (parts[j]?.startsWith(leads[j]!) ? leads[j]!.length : 0);
    return [parts[i]!.slice(own(i)), (parts[i + 1] ?? "").slice(0, own(i + 1))];
  };
  return need.map((_, i) => ({
    need: split(need, i),
    came: split(came, i),
    off: !last.includes(i) ? undefined : i === aim.part ? mine : before.includes(i) ? "wrong" : "once",
  }));
}
