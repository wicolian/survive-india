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
}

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

export function markMeant(w: Both, { part, lead }: Aim): Marked | null {
  const parts = cut(w.meant, w.meantRoman);
  return parts?.[part] === undefined ? null : moved(around(parts, part), parts[part].slice(0, lead));
}

/** The same part in what the ear heard. Null: it is not clear which letters that is. */
export function markHeard(w: Both, { part, lead }: Aim): Marked | null {
  const meant = cut(w.meant, w.meantRoman)?.[part], heard = heardAround(w, part);
  return meant !== undefined && heard ? moved(heard, meant.slice(0, lead)) : null;
}

const onset = (s: string) => /^[^aeiou]*/.exec(s)![0];

/** What to say and what came out, as short as it can be: "b" and "p", or "tii" and "ti". */
export function change(w: Both, aim: Aim): { right: string; wrong: string } | null {
  const right = markMeant(w, aim)?.[1], wrong = markHeard(w, aim)?.[1];
  if (!right || !wrong || right === wrong) return null;
  const a = onset(right), b = onset(wrong);
  return a && b && a !== b && right.slice(a.length) === wrong.slice(b.length) ? { right: a, wrong: b } : { right, wrong };
}

/** The tip is about the kind of the slip. With two parts off, the one with a slip of that kind is first. */
function partOf(w: Both, { kind, at }: EarSlip): number {
  const vowel = kind === "length" || kind === "vowel";
  const fits = at.length > 1 && at.find((part) => {
    const meant = markMeant(w, { part, lead: 0, tip: "" })?.[1], heard = markHeard(w, { part, lead: 0, tip: "" })?.[1];
    return meant && heard && meant !== heard && (onset(meant) === onset(heard)) === vowel;
  });
  return typeof fits === "number" ? fits : (at[0] ?? 0);
}

function aimAt(w: EarWord, slip: EarSlip): Aim {
  const part = partOf(w, slip), whole = { part, lead: 0, tip: slip.tip };
  return { ...whole, lead: leadOf(part, markMeant(w, whole)?.[1] ?? "", markHeard(w, whole)?.[1] ?? "") };
}

/** What to work on after this try. A try that tells nothing changes nothing. */
export function nextAim(was: Aim | undefined, w: EarWord): Aim | undefined {
  const slip = w.verdict === "slip" ? w.slip : undefined;
  const stays = was && { part: was.part, lead: was.lead, tip: was.tip };
  if (!slip || (stays && slip.at.includes(stays.part))) return stays;
  return { ...aimAt(w, slip), ...(stays && { done: markMeant(w, stays)?.[1] }) };
}
