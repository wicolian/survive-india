// Markdown to HTML, for the pages in docs/ear. It knows what those pages use: headings, tables, fences, lists, images,
// links, bold, code, and a mermaid flow chart. A package would be a dependency of the game for the sake of eight pages.
import { colour } from "./colour";
import { flowchart } from "./flowchart";

export interface Heading { id: string; level: number; text: string }
export interface Section { heading: Heading; text: string }
const KEYS = { sarvam: "your Sarvam key", guest: "no key" };
type Key = keyof typeof KEYS;
export interface Fence { lang: string; code: string; under: string; key?: Key; fragment: boolean }
export interface Doc { title: string; html: string; headings: Heading[]; sections: Section[]; fences: Fence[] }

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The same rule as GitHub, so a link that works there works here. */
export const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
export const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "").trim();

const INDIC: [RegExp, string][] = [
  [/[\u0C80-\u0CFF]/, "kn"], [/[\u0900-\u097F]/, "hi"], [/[\u0B80-\u0BFF]/, "ta"], [/[\u0C00-\u0C7F]/, "te"], [/[\u0D00-\u0D7F]/, "ml"],
  [/[\u0980-\u09FF]/, "bn"], [/[\u0A80-\u0AFF]/, "gu"], [/[\u0A00-\u0A7F]/, "pa"], [/[\u0B00-\u0B7F]/, "or"],
];
/** Tells a screen reader which voice to use for words in an Indian script. */
const script = (html: string) =>
  html.replace(/[\u0900-\u0D7F]+(?:[\u200c\u200d ]+[\u0900-\u0D7F]+)*/g, (run) => `<span lang="${INDIC.find(([r]) => r.test(run))?.[1] ?? "hi"}">${run}</span>`);

export function markdown(source: string, link: (href: string) => string): Doc {
  const lines = source.replace(/\r/g, "").split("\n");
  const doc: Doc = { title: "", html: "", headings: [], sections: [], fences: [] };
  const out: string[] = [];
  const used = new Map<string, number>();
  let i = 0;

  const words = (md: string) => {
    const last = doc.sections.at(-1);
    if (last) last.text += ` ${plain(md)}`;
  };

  const inline = (md: string): string => {
    const kept: string[] = [];
    const keep = (html: string) => `\u0001${kept.push(html) - 1}\u0002`;
    let s = md.replace(/(`+)(.+?)\1/g, (_, __, code: string) => keep(`<code>${script(esc(code))}</code>`));
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt: string, src: string) => keep(`<img src="${esc(link(src))}" alt="${esc(alt)}" loading="lazy" />`));
    s = s.replace(/\[([^\]]*)\]\(([^)]+)\)/g, (_, text: string, href: string) => `${keep(`<a href="${esc(link(href))}">`)}${text}${keep("</a>")}`);
    s = script(esc(s))
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    while (/\u0001\d+\u0002/.test(s)) s = s.replace(/\u0001(\d+)\u0002/g, (_, n: string) => kept[Number(n)]!);
    return s;
  };

  const row = (line: string) =>
    line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));

  /** One list, with the lines that belong to each item. */
  const list = (): string => {
    const mark = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
    const [, pad, bullet] = lines[i]!.match(mark)!;
    const tag = /\d/.test(bullet!) ? "ol" : "ul";
    const items: string[] = [];
    while (i < lines.length) {
      const m = lines[i]!.match(mark);
      if (m && m[1]!.length === pad!.length) {
        words(m[3]!);
        items.push(inline(m[3]!));
        i++;
      } else if (m && m[1]!.length > pad!.length) items[items.length - 1] += list();
      else if (lines[i]!.trim() && /^\s/.test(lines[i]!)) {
        words(lines[i]!);
        items[items.length - 1] += ` ${inline(lines[i++]!.trim())}`;
      } else break;
    }
    return `<${tag}>${items.map((x) => `<li>${x}</li>`).join("")}</${tag}>`;
  };

  while (i < lines.length) {
    const line = lines[i]!;
    const head = line.match(/^(#{1,4})\s+(.*)$/);
    if (head) {
      const level = head[1]!.length;
      const text = plain(head[2]!);
      const base = slug(text);
      const n = used.get(base) ?? 0;
      used.set(base, n + 1);
      const heading = { id: n ? `${base}-${n}` : base, level, text };
      doc.sections.push({ heading, text: "" });
      if (level === 1) doc.title = text;
      else doc.headings.push(heading);
      out.push(
        level === 1
          ? `<h1>${inline(head[2]!)}</h1>`
          : `<h${level} id="${heading.id}">${inline(head[2]!)}<a class="anchor" href="#${heading.id}" aria-label="Link to ${esc(text)}">#</a></h${level}>`,
      );
      i++;
    } else if (/^```/.test(line)) {
      const [lang = "", access, part] = line.slice(3).trim().split(/\s+/);
      const key = access === "sarvam" || access === "guest" ? access : undefined;
      const code: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) code.push(lines[i]!);
      i++;
      const text = code.join("\n");
      const fence = { lang, code: text, under: doc.sections.at(-1)?.heading.id ?? "", key, fragment: part === "fragment" };
      doc.fences.push(fence);
      if (lang !== "mermaid") words(text);
      out.push((lang === "mermaid" && flowchart(text)) || codeBlock(fence));
    } else if (line === "<!--saved-report-->") {
      out.push(line);
      i++;
    } else if (/^\s*\|/.test(line) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "")) {
      const heads = row(line);
      const rows: string[][] = [];
      for (i += 2; /^\s*\|/.test(lines[i] ?? ""); i++) rows.push(row(lines[i]!));
      for (const r of [heads, ...rows]) words(r.join(" "));
      const top = heads.some(Boolean) ? `<thead><tr>${heads.map((c) => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead>` : "";
      out.push(
        `<div class="table" tabindex="0" role="region" aria-label="Table: ${esc(doc.sections.at(-1)?.heading.text ?? "")}"><table>${top}<tbody>${rows
          .map((r) => `<tr>${r.map((c, n) => (n ? `<td>${inline(c)}</td>` : `<th scope="row">${inline(c)}</th>`)).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
    } else if (/^\s*([-*]|\d+\.)\s+/.test(line)) out.push(list());
    else if (/^>/.test(line)) {
      const said: string[] = [];
      for (; /^>/.test(lines[i] ?? ""); i++) said.push(lines[i]!.replace(/^>\s?/, ""));
      words(said.join(" "));
      out.push(`<blockquote><p>${inline(said.join(" "))}</p></blockquote>`);
    } else if (!line.trim() || /^\s*(<!--.*-->|---+)\s*$/.test(line)) i++;
    else {
      const text: string[] = [];
      for (; lines[i]?.trim() && !/^(#{1,4}\s|```|\s*\||>|\s*([-*]|\d+\.)\s)/.test(lines[i]!); i++) text.push(lines[i]!.trim());
      if (!text.length) text.push(lines[i++]!.trim());
      words(text.join(" "));
      out.push(`<p>${inline(text.join(" "))}</p>`);
    }
  }
  doc.html = out.join("\n");
  return doc;
}

const NAMES: Record<string, string> = {
  bash: "Shell", js: "JavaScript", ts: "TypeScript", python: "Python", json: "JSON", rust: "Rust", yaml: "YAML", text: "Output", "": "Output",
};

/** Copy only complete examples with an explicit key choice. Keep that choice in the start tabs too. */
export function codeBlock({ lang, code, key, fragment }: Omit<Fence, "under">): string {
  const label = [NAMES[lang] ?? esc(lang), fragment && "excerpt", key && KEYS[key]].filter(Boolean).join(", ");
  const copy = key && !fragment ? '<button type="button" class="copy" hidden>Copy</button>' : "";
  return `<figure class="code" data-lang="${esc(lang)}"><figcaption><span>${label}</span>${copy}</figcaption><pre tabindex="0"><code>${script(colour(lang, code))}</code></pre></figure>`;
}
