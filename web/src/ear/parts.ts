/** The parts of a word as it is written: a cluster with its vowel is one, and so is a last consonant. The same as `aksharas` in
 *  crates/ear. The ten scripts have one layout, so the place of a letter in its block says what it is. */
type Kind = "C" | "V" | "s" | "x" | "n" | "h" | "g" | "c" | "?";
function kindOf(ch: string): Kind {
  const code = ch.codePointAt(0)!, at = code & 0x7f;
  if (code === 0x200c || code === 0x200d) return "x";
  if (code < 0x0900 || code > 0x0d7f) return "?";
  if (at === 0x4d) return "x";
  if (at === 0x3c) return "h";
  if (at === 0x71 && code >> 7 === 0x14) return "g";
  if ((at >= 0x01 && at <= 0x03) || (at === 0x70 && code >> 7 === 0x14)) return "n";
  if (at >= 0x3e && at <= 0x4c) return "s";
  if (at === 0x4e || at >= 0x7a) return "c";
  if ((at >= 0x15 && at <= 0x39) || (at >= 0x58 && at <= 0x5f)) return "C";
  return at >= 0x05 && at <= 0x14 ? "V" : "?";
}

interface Written { text: string; kinds: string }

/** Null: something else than one word in one of the ten scripts. */
function written(word: string): Written[] | null {
  const kinds = [...word].map(kindOf).join("");
  if (!kinds || kinds.length !== word.length || kinds.includes("?")) return null;
  const parts = [...kinds.matchAll(/(?:g?Ch?(?:x+Ch?)*|V|c)[xsnh]*/g)];
  if (parts.map((p) => p[0]).join("") !== kinds) return null;
  return parts.map((p) => ({ text: word.slice(p.index, p.index + p[0].length), kinds: p[0] }));
}

const SOUND = "(?:n[gy]|zh|rr|c?chh?|[b-df-gj-np-tv-zBDLNRST]h?|h)";
/** How one part can stand in Latin letters. A vowel that is not written can be silent: "karnaa" for ka ra naa. */
function latin({ text, kinds }: Written): string {
  const sounds = kinds.replace(/[^Cgc]/g, "").length;
  const sign = kinds.includes("s"), bare = /[xc]$/.test(kinds);
  const inherent = kinds[0] === "V" ? (text.codePointAt(0)! & 0x7f) === 0x05 : !sign;
  return `(${sounds ? `${SOUND}{${sounds}}` : ""}${bare ? "u?" : inherent ? "[aeo]" + (sounds ? "?" : "") : "r?[aeiou]{1,2}"}${kinds.includes("n") ? "(?:ng|ny|[nmNh])?" : ""})`;
}

/** Cuts the Latin letters of a word where its own letters are cut. Null: they do not fit, and nobody guesses. */
export function cut(text: string, roman: string): string[] | null {
  const parts = written(text);
  return parts && (new RegExp(`^${parts.map(latin).join("")}$`).exec(roman)?.slice(1) ?? null);
}
export const lettersOf = (word: string): string[] => written(word)?.map((p) => p.text) ?? [];
