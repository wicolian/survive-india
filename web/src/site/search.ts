import rows from "virtual:site-search";

const fold = (s: string) => s.toLowerCase();
const index = rows.map((r) => ({ ...r, t: fold(r.title), b: fold(r.text) }));

const box = document.createElement("dialog");
box.className = "find";
box.setAttribute("aria-label", "Search the docs");
box.innerHTML = `<form method="dialog"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.8 3.8"/></svg><input type="text" role="combobox" aria-expanded="true" aria-controls="find-list" aria-label="Search the docs" placeholder="rate limit, unsure, MCP" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" /><button>Close</button></form><ul id="find-list" role="listbox" aria-label="Results"></ul><p role="status"></p>`;
document.body.append(box);
const input = box.querySelector("input")!;
const list = box.querySelector("ul")!;
const status = box.querySelector("p")!;
let at = 0;

export function open() {
  if (box.open) return;
  box.showModal();
  input.select();
  show();
}

box.onclick = (e) => e.target === box && box.close();
list.onclick = () => box.close();
input.oninput = show;
input.onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step) {
    e.preventDefault();
    choose(at + step);
  } else if (e.key === "Enter") {
    e.preventDefault();
    list.querySelectorAll("a")[at]?.click();
  }
};

function show() {
  const words = fold(input.value).split(/\s+/).filter(Boolean);
  const hits = words.length
    ? index
        .map((r) => ({ r, score: words.reduce((sum, w) => sum + (r.t.startsWith(w) ? 6 : r.t.includes(w) ? 4 : r.b.includes(w) ? 1 : -100), 0) }))
        .filter((h) => h.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12)
        .map((h) => h.r)
    : [];
  list.replaceChildren(...hits.map((r, i) => item(r, words, i)));
  list.hidden = !hits.length;
  status.hidden = hits.length > 0;
  status.textContent = !words.length ? "Type a word from the docs." : hits.length ? "" : `No page has "${input.value.trim()}". Try one word, for example "rate" or "slip".`;
  choose(0);
}

function item(r: (typeof index)[number], words: string[], i: number) {
  const li = document.createElement("li");
  li.setAttribute("role", "presentation");
  const a = Object.assign(document.createElement("a"), { href: r.url, id: `find-${i}` });
  a.setAttribute("role", "option");
  a.tabIndex = -1;
  const title = document.createElement("strong");
  title.append(...marked(r.title, words));
  if (r.page !== r.title) title.append(Object.assign(document.createElement("small"), { textContent: r.page }));
  const first = Math.max(0, Math.min(...words.map((w) => r.b.indexOf(w)).filter((n) => n >= 0), r.text.length));
  const from = first === r.text.length ? 0 : Math.max(0, r.text.lastIndexOf(" ", Math.max(0, first - 40)));
  const text = document.createElement("span");
  const to = r.text.length > from + 130 ? r.text.lastIndexOf(" ", from + 130) : r.text.length;
  text.append(...marked(`${from ? "..." : ""}${r.text.slice(from, to).trim()}${to < r.text.length ? "..." : ""}`, words));
  a.append(title, text);
  li.append(a);
  return li;
}

function marked(text: string, words: string[]): (Node | string)[] {
  const parts = text.split(new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi"));
  return parts.map((p, i) => (i % 2 ? Object.assign(document.createElement("mark"), { textContent: p }) : p));
}

function choose(n: number) {
  const all = [...list.querySelectorAll("a")];
  at = all.length ? (n + all.length) % all.length : 0;
  all.forEach((a, i) => a.setAttribute("aria-selected", String(i === at)));
  all[at]?.scrollIntoView({ block: "nearest" });
  if (all[at]) input.setAttribute("aria-activedescendant", all[at]!.id);
  else input.removeAttribute("aria-activedescendant");
}
