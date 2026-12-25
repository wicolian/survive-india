// Splits a word in an Indian script into sounds, and names the one sound that differs between two words.
// The main Indian Unicode blocks share one layout, so one table of offsets serves all of them.

export const LANGS = {
  "kn-IN": { name: "Kannada", base: 0x0c80 },
  "hi-IN": { name: "Hindi", base: 0x0900 },
  "ta-IN": { name: "Tamil", base: 0x0b80 },
  "te-IN": { name: "Telugu", base: 0x0c00 },
  "ml-IN": { name: "Malayalam", base: 0x0d00 },
  "mr-IN": { name: "Marathi", base: 0x0900 },
  "bn-IN": { name: "Bengali", base: 0x0980 },
  "gu-IN": { name: "Gujarati", base: 0x0a80 },
  "pa-IN": { name: "Punjabi", base: 0x0a00 },
  "od-IN": { name: "Odia", base: 0x0b00 },
};

const CONSONANTS = {
  0x15: "k", 0x16: "kh", 0x17: "g", 0x18: "gh", 0x19: "ng", 0x1a: "c", 0x1b: "ch", 0x1c: "j", 0x1d: "jh", 0x1e: "ny",
  0x1f: "T", 0x20: "Th", 0x21: "D", 0x22: "Dh", 0x23: "N", 0x24: "t", 0x25: "th", 0x26: "d", 0x27: "dh", 0x28: "n",
  0x29: "n", 0x2a: "p", 0x2b: "ph", 0x2c: "b", 0x2d: "bh", 0x2e: "m", 0x2f: "y", 0x30: "r", 0x31: "R", 0x32: "l",
  0x33: "L", 0x34: "zh", 0x35: "v", 0x36: "sh", 0x37: "Sh", 0x38: "s", 0x39: "h",
};
const VOWELS = {
  0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "ii", 0x09: "u", 0x0a: "uu", 0x0b: "ru", 0x0d: "e", 0x0e: "e", 0x0f: "ee",
  0x10: "ai", 0x11: "o", 0x12: "o", 0x13: "oo", 0x14: "au",
};
const SIGNS = {
  0x3e: "aa", 0x3f: "i", 0x40: "ii", 0x41: "u", 0x42: "uu", 0x43: "ru", 0x45: "e", 0x46: "e", 0x47: "ee", 0x48: "ai",
  0x49: "o", 0x4a: "o", 0x4b: "oo", 0x4c: "au",
};
// Letters that are written apart but spoken alike. Two words that differ only here are not a pair.
const SAME = {
  "hi-IN": { Sh: "sh" },
  "mr-IN": { Sh: "sh", ii: "i", uu: "u" },
  "gu-IN": { Sh: "sh", ii: "i", uu: "u" },
  "bn-IN": { Sh: "sh", s: "sh", ii: "i", uu: "u", N: "n", ny: "n", y: "j", Y: "y" },
  "od-IN": { Sh: "s", sh: "s", ii: "i", uu: "u", y: "j", Y: "y", ee: "e", oo: "o" },
  "kn-IN": { Sh: "sh" },
  "te-IN": { Sh: "sh" },
};
const NUKTA = { k: "q", kh: "x", g: "G", j: "z", D: "RR", Dh: "RRh", ph: "f", y: "Y", l: "L", s: "sh" };
// Malayalam letters that close a syllable: ൺ ൻ ർ ൽ ൾ ൿ.
const CHILLU = { 0x7a: "N", 0x7b: "n", 0x7c: "r", 0x7d: "l", 0x7e: "L", 0x7f: "k" };

/** "ಹಳ್ಳಿ" -> ["h","a","LL","i"]. A doubled consonant is one sound, so that single against double is one difference. */
export function sounds(word, lang) {
  const { base } = LANGS[lang];
  const out = [];
  let open = false; // The last consonant still has its built-in "a".
  let addak = false;
  const consonant = (c) => {
    if (addak) out.push(c + c), (addak = false);
    else out.push(c);
    out.push("a");
    open = true;
  };
  for (const ch of word.normalize("NFC")) {
    const o = ch.codePointAt(0) - base;
    if (o === 0x4d) {
      if (open) out.pop();
      open = false;
    } else if (o === 0x3c) {
      const last = out.length - (open ? 2 : 1);
      if (last >= 0) out[last] = NUKTA[out[last]] ?? out[last];
    } else if (SIGNS[o] !== undefined) {
      if (open) out.pop();
      out.push(SIGNS[o]);
      open = false;
    } else if (lang === "pa-IN" && o === 0x71) addak = true;
    else if (o === 0x01) out.push("~"), (open = false);
    else if (o === 0x02 || (lang === "pa-IN" && o === 0x70)) out.push("M"), (open = false);
    else if (o === 0x03) out.push("H"), (open = false);
    else if (lang === "ml-IN" && CHILLU[o]) out.push(CHILLU[o]), (open = false);
    else if (lang === "bn-IN" && o === 0x4e) out.push("t"), (open = false);
    else if (lang === "od-IN" && o === 0x5f) consonant("Y");
    else if (lang === "od-IN" && o === 0x71) consonant("w");
    else if (lang === "pa-IN" && o === 0x5c) consonant("RR");
    else if (CONSONANTS[o]) consonant(CONSONANTS[o]);
    else if (VOWELS[o]) out.push(VOWELS[o]), (open = false);
    else if (ch !== "\u200c" && ch !== "\u200d") out.push("?" + ch);
  }
  const same = SAME[lang] ?? {};
  return join(out.map((s) => same[s] ?? s));
}

const PUFF = { k: "kh", g: "gh", c: "ch", j: "jh", T: "Th", D: "Dh", t: "th", d: "dh", p: "ph", b: "bh" };

function join(list) {
  const out = [];
  for (const s of list) {
    const last = out.at(-1);
    const isC = /^[^aeiou~MH?]/.test(s);
    if (isC && (last === s || (last && PUFF[last] === s))) out[out.length - 1] = s + s;
    else out.push(s);
  }
  return out;
}

const RETRO = [["T", "t"], ["Th", "th"], ["D", "d"], ["Dh", "dh"], ["N", "n"], ["L", "l"], ["zh", "l"], ["zh", "L"], ["RR", "r"], ["RR", "D"], ["RR", "d"], ["RRh", "r"], ["RRh", "RR"]];
const VOICE = [["k", "g"], ["kh", "gh"], ["c", "j"], ["ch", "jh"], ["T", "D"], ["Th", "Dh"], ["t", "d"], ["th", "dh"], ["p", "b"], ["ph", "bh"], ["T", "RR"]];
const LONG = [["a", "aa"], ["i", "ii"], ["u", "uu"], ["e", "ee"], ["o", "oo"]];
const HISS = ["s", "sh", "Sh"];
const NOSE = ["m", "n", "N", "ny", "ng", "M", "~"];
const VOWEL = new Set([...Object.values(VOWELS), ...Object.values(SIGNS)]);
const has = (table, x, y) => table.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
const single = (s) => (s.length % 2 === 0 && s.slice(0, s.length / 2) === s.slice(s.length / 2) && !VOWEL.has(s) ? s.slice(0, s.length / 2) : null);

function kindOf(x, y, lang) {
  if (single(x) === y || single(y) === x) return "double";
  if (single(x) && single(y)) return kindOf(single(x), single(y), lang);
  // In spoken Bengali and Odia the plain "a" is a rounded vowel, not a short "aa".
  if (has(LONG, x, y)) return ["bn-IN", "od-IN"].includes(lang) && (x === "a" || y === "a") ? "vowel" : "length";
  if (has(RETRO, x, y)) return x === "RRh" || y === "RRh" ? (x === "RR" || y === "RR" ? "aspiration" : "retroflex") : "retroflex";
  if (PUFF[x] === y || PUFF[y] === x) return "aspiration";
  if (has(VOICE, x, y)) return "voicing";
  if (HISS.includes(x) && HISS.includes(y)) return "sibilant";
  if (NOSE.includes(x) && NOSE.includes(y)) return "nasal";
  if (VOWEL.has(x) && VOWEL.has(y)) return "vowel";
  return "other";
}

/** The kind of the one difference between two words, or null when they differ in no sound or in more than one. */
export function difference(a, b, lang) {
  const x = sounds(a, lang);
  const y = sounds(b, lang);
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let j = 0;
  while (j < x.length - i && j < y.length - i && x.at(-1 - j) === y.at(-1 - j)) j++;
  const p = x.slice(i, x.length - j);
  const q = y.slice(i, y.length - j);
  if (p.length === 1 && q.length === 1) return kindOf(p[0], q[0], lang);
  // "haalu" (milk) against "hallu" (tooth): the length moves from the vowel to the consonant. A learner hears one difference.
  if (p.length === 2 && q.length === 2 && has(LONG, p[0], q[0])) {
    const [long, short] = p[0].length > q[0].length ? [p[1], q[1]] : [q[1], p[1]];
    if (single(short) === long) return "length";
  }
  if (p.length + q.length === 1) return NOSE.includes(p[0] ?? q[0]) ? "nasal" : "other";
  return null;
}

export const words = (line) => line.split(/[\s,.?!।"']+/u).filter(Boolean);
