// The front page in another language. index.html holds the layout and the English words. This puts other words in the same layout.
//
// A key of the table is the English text of one block, as it stands in the page. What is inside the text has a number:
//   "He pays <1>170</1>. <2/>"   <1> is the first element in it, and <2/> is one that keeps its own words: a number of the lab, or a line to practise.
// The other language can put the numbers in another order. It cannot lose one.
// Text in an element with `lang` or with translate="no" stays as it is.

export type Words = Record<string, string>;
interface Part { open: string; kids: (Part | string)[]; close: string; whole: boolean }

const TOKEN = /<!--[\s\S]*?-->|<![^>]*>|<(script|style|svg)\b[\s\S]*?<\/\1>|<(\/?)([a-z][\w-]*)[^>]*>|[^<]+/g;
const EMPTY = /^(img|source|link|meta|br|input)$/;
const letters = (s: string) => /[a-z]/i.test(s.replace(/&\w+;/g, ""));
const numbered = (s: string) => (s.match(/<\/?\d+\/?>/g) ?? []).sort().join();

function read(html: string): Part {
  const root: Part = { open: "", kids: [], close: "", whole: false }, path = [root];
  for (const [token, sealed, end, tag] of html.matchAll(TOKEN)) {
    const here = path.at(-1)!;
    if (!token.startsWith("<")) here.kids.push(token);
    else if (end) { here.close = token; path.pop(); }
    else {
      const whole = !tag || EMPTY.test(tag) || /\s(lang=|translate="no")/.test(token) && tag !== "html";
      const part = { open: token, kids: [], close: "", whole };
      here.kids.push(part);
      if (tag && !sealed && !EMPTY.test(tag)) path.push(part);
    }
  }
  if (path.length !== 1) throw new Error(`the page does not close ${path.at(-1)!.open}`);
  return root;
}

/** Finds each text in the table, and keeps a list of what is wrong with the table. */
export function tongue(words: Words) {
  const wrong = new Set<string>(), used = new Set<string>();

  function say(text: string): string {
    const key = text.replace(/\s+/g, " ").trim(), said = words[key];
    used.add(key);
    if (said === undefined) wrong.add(`no words for: ${key}`);
    else if (numbered(said) !== numbered(key)) wrong.add(`not the same numbers in <> as: ${key}`);
    else return text.replace(text.trim(), () => said);
    return text;
  }

  const tag = (open: string) => (open.startsWith("<!") ? open : open.replace(/ (alt|aria-label)="([^"]+)"/g, (_, name, text) => ` ${name}="${say(text)}"`));
  const plain = (p: Part | string): string => (typeof p === "string" ? p : p.open + p.kids.map(plain).join("") + p.close);

  /** Neighbours of one text: the words and what stands between them. */
  function sentence(run: (Part | string)[]): string {
    const holes: { all: string; open: string; close: string }[] = [];
    const flat = (p: Part | string): string => {
      if (typeof p === "string") return p;
      const n = holes.push({ all: p.whole ? plain(p) : "", open: tag(p.open), close: p.close });
      return p.whole ? `<${n}/>` : `<${n}>${p.kids.map(flat).join("")}</${n}>`;
    };
    return say(run.map(flat).join("")).replace(/<(\/?)(\d+)(\/?)>/g, (_, end, n, alone) => holes[n - 1]![alone ? "all" : end ? "close" : "open"]);
  }

  function write(p: Part | string): string {
    if (typeof p === "string") return p;
    if (p.whole) return tag(p.open) + p.kids.map(plain).join("") + p.close;
    const runs: (Part | string)[][] = [[]];
    for (const kid of p.kids) {
      // A picture in a button is not a part of its words.
      if (typeof kid !== "string" && kid.open.startsWith("<svg")) runs.push([kid], []);
      else runs.at(-1)!.push(kid);
    }
    return tag(p.open) + runs.map((run) => (run.some((k) => typeof k === "string" && letters(k)) ? sentence(run) : run.map(write).join(""))).join("") + p.close;
  }

  return {
    /** One text that is not in the HTML of the page. */
    say,
    html: (html: string) => write(read(html)),
    wrong: () => [...wrong],
    unused: () => Object.keys(words).filter((key) => !used.has(key)),
  };
}
