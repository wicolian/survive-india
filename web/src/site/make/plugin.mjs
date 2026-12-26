// Builds the site pages: the shared head, top bar and footer, the docs from docs/ear, and the numbers from the lab.
// In vite.config.ts:  import { site } from "./src/site/make/plugin.mjs";  plugins: [react(), site()]
//
// A page asks for a part with a comment:
//   <!--site:head title="..." description="..." path="/docs/"-->   title, description, share picture, icons, style
//   <!--site:top now="docs"-->   <!--site:foot-->
//   <!--site:doc api.md-->       one page of docs/ear, with its menu and its contents
//   <!--site:start-->            the four examples of docs/ear/index.md
//   <!--site:clips-->            one tile for each clip of the first test
//   <!--site:n forgiven-->       a number of numbers.json
//   <!--site:proof forgiven-->   a link to the report of that number, at the commit where it was measured
//   <!--site:result-->           the page of the rematch, from content/rematch/result.json
//   <!--site:tested-->           its line on the first page. Nothing while there is no such file
//   <!--site:hindi-->            the whole front page once more, from index.html, with the words of make/hi.json
import { existsSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { codeBlock, esc, markdown } from "./markdown";
import { resultLine, resultLineHindi, resultPage } from "./result";
import { foot, head, top } from "./shell";
import { tongue } from "./tongue";

const WEB = path.resolve(process.cwd(), existsSync("src/site") ? "." : "web");
const ROOT = path.dirname(WEB);
const DOCS = path.join(ROOT, "docs/ear");
const REPO = "https://github.com/wicolian/survive-india";
const REQUEST = "virtual:site-request";
const SEARCH = "virtual:site-search";
const SCENES = "virtual:site-scenes";
const LEARNERS = "virtual:site-learners";

/** The order of the menu. A page of docs/ear that is not here gives a warning, so no page is lost. */
const MENU = [
  { title: "Strict ear", pages: ["index.md", "how-it-works.md", "cost-and-speed.md"] },
  { title: "Reference", pages: ["api.md"] },
  { title: "Cookbook", pages: ["cookbook/reading.md", "cookbook/voice-agent.md"] },
];
const NAMES = {
  "index.md": "Start",
  "cookbook/reading.md": "Grade reading aloud",
  "cookbook/voice-agent.md": "A strict voice bot",
};

/** Made by `crates/edge/rematch.py publish`, when the test is over. */
const RESULT = path.join(ROOT, "content/rematch/result.json");
/** A page that waits for its file. It is not built. */
export const unfinished = (page) => page.replaceAll("\\", "/") === "rematch/result/index.html" && !existsSync(RESULT);

const urlOf = (file) => `/docs/${file === "index.md" ? "" : `${file.replace(/\.md$/, "")}/`}`;
const read = (file) => readFileSync(file, "utf8");
const numbers = () => JSON.parse(read(path.join(WEB, "src/site/numbers.json")));

/** Other people change docs/ear and lab/ many times a day. That must never stop a build, so here it is only a warning. `make/check.mjs` fails on it. */
const said = new Set();
const say = (text) => {
  if (!said.has(text)) console.warn(`[site] ${text}`);
  said.add(text);
};

/** What is out of step between the site and the files that it shows. */
export function gaps() {
  const pages = readdirSync(DOCS, { recursive: true }).filter((f) => f.endsWith(".md"));
  const list = pages
    .filter((f) => !MENU.some((g) => g.pages.includes(f)))
    .map((f) => `docs/ear/${f} is not on the site. Add it to MENU in web/src/site/make/plugin.mjs and make web/docs/<page>/index.html.`);
  const kept = (file) => (existsSync(path.join(ROOT, file)) ? JSON.parse(read(path.join(ROOT, file))) : {});
  const human = kept("lab/human/report.json");
  const clean = human.falseAlarms?.["kn-clean"];
  const line = kept("docs/ear/measured.json").rows?.["a line of 5 words"];
  const share = (n) => n === undefined ? n : `${(n * 100).toFixed(1)}%`;
  // Of the 12 ear-only languages: the worst test set of each, then the least and the most of the twelve.
  const worst = {};
  for (const { lang, word_error } of kept("lab/languages/report.json").sets ?? []) worst[lang] = Math.max(worst[lang] ?? 0, word_error);
  const words = Object.values(worst).map((n) => Math.round(n * 100));
  const measured = {
    cleanWords: clean?.words.toLocaleString("en"),
    cleanPeople: clean?.speakers,
    cleanWrong: share(clean?.falseAlarm),
    lineWrong: share(clean?.wholeLineOnly?.falseAlarm),
    textWrong: share(clean?.plainTextMismatch),
    cleanLines: share(clean?.clipsWithFalseAlarmRate),
    cuts: human.plantedSlips?.kn?.all?.splices,
    cutsCaught: human.plantedSlips?.kn?.all?.caught,
    cutsOneWord: human.plantedSlips?.kn?.oneWord?.splices,
    cutsTold: human.plantedSlips?.kn?.told?.splices,
    checkSeconds: line && (line.ms.median / 1000).toFixed(2),
    checkRupees: line?.rupees.toFixed(2),
    earLeast: words.length ? Math.min(...words) : undefined,
    earMost: words.length ? Math.max(...words) : undefined,
  };
  // Which cities say a slip at once, and the clean test of Bengali.
  const cities = Object.values(kept("lab/human/languages.json").languages ?? {});
  const strict = cities.filter((l) => l.state === "strict").map((l) => l.name);
  const bengali = cities.find((l) => l.name === "Bengali");
  if (cities.length) {
    measured.strictNames = strict.join(" and ");
    measured.askingCities = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][cities.length - strict.length];
    measured.bengaliWords = bengali?.clean?.rightWords;
    measured.bengaliPeople = bengali?.clean?.people;
    measured.bengaliBlamed = bengali?.clean?.blamedAtOnce.count;
    measured.bengaliSlips = bengali?.slips?.planted;
    measured.bengaliCaught = bengali?.slips?.caughtOrAsked.count;
  }
  const facts = numbers();
  for (const [key, now] of Object.entries(measured)) {
    if (now !== undefined && String(now) !== facts[key]?.value) list.push(`"${key}" is ${now} in its report, and ${facts[key]?.value} in web/src/site/numbers.json.`);
  }
  const { wrong, unused } = hindi();
  return [...list, ...wrong, ...unused];
}

/** A link of a docs file, as an address on the site. What the site does not hold opens on GitHub. */
const linkFrom = (file) => (href) => {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [target, hash] = href.split("#");
  const full = path.resolve(DOCS, path.dirname(file), target);
  const inDocs = path.relative(DOCS, full);
  const tail = hash ? `#${hash}` : "";
  if (!inDocs.startsWith("..")) return (inDocs.endsWith(".md") ? urlOf(inDocs) : `/docs/files/${inDocs}`) + tail;
  if (!existsSync(full)) say(`docs/ear/${file} links to ${href}, and that file does not exist`);
  return `${REPO}/tree/main/${path.relative(ROOT, full)}${tail}`;
};

const docOf = (file) => markdown(read(path.join(DOCS, file)), linkFrom(file));
const nameOf = (file) => NAMES[file] ?? docOf(file).title;

/** Both entry points have the same terms. The public budget can change at deployment. */
const WAYS = `<p>Speech to text writes the word you meant. The strict ear listens again and flags the words that likely came out as another word.</p>
<p>Send a recording and the intended line. Get a verdict for each word.</p>
<div class="ear-ways">
  <section>
    <h2>On your machine</h2>
    <p><a class="text-link" href="/docs/#local-sdk">Local SDK</a> with <strong>your Sarvam key</strong>. Use <code>strict-ear</code> with JavaScript, Python or MCP.</p>
    <p>You pay Sarvam. Only Sarvam gets your recording.</p>
  </section>
  <section>
    <h2>On our server</h2>
    <p><a class="text-link" href="/docs/api/">Hosted API</a> via <code>POST /v1/ear</code>. We pay Sarvam.</p>
    <p>Guests get the full report with <strong>no key</strong>. Daily limits apply per address and across the site.</p>
    <p><a class="text-link" href="/developers/#keys">Your Survive India key</a> lets you track usage and set a daily cap. It gives no extra budget.</p>
  </section>
</div>`;

/** The API page can send a real clip. It stays hidden without JavaScript. */
const TRY = `<section class="try" data-try hidden aria-labelledby="try-it"><h2 id="try-it">Try it</h2><p>Choose a clip. A computer voice changes one word. We pay Sarvam for this hosted check. No key needed.</p>
<div class="try-pick"><label>Language<select></select></label><label>The line that was meant<select></select></label></div>
<div class="try-go"><button type="button" class="btn main" data-send>Send it to the ear</button><button type="button" class="btn" data-play>Play the clip</button></div>
<div class="try-out" aria-live="polite"></div></section>
`;

function docPage(file) {
  const doc = docOf(file);
  let body = doc.html;
  if (file === "index.md") {
    const json = codeBlock({ lang: "json", code: read(path.join(DOCS, "saved-answer.json")).trim(), key: "guest" });
    body = body.replace("</h1>", `</h1>${WAYS}`).replace("<!--saved-report-->", () =>
      `<details class="saved-report"><summary>View full JSON</summary>${json}</details>`);
  }
  if (file === "api.md") body = body.replace("<h2", `${TRY}<h2`);
  const order = MENU.flatMap((g) => g.pages);
  const next = order[order.indexOf(file) + 1];
  const before = order[order.indexOf(file) - 1];
  const menu = MENU.map(
    (g) =>
      `<li><strong>${g.title}</strong><ul>${g.pages
        .map((p) => `<li><a href="${urlOf(p)}"${p === file ? ' aria-current="page"' : ""}>${esc(nameOf(p))}</a></li>`)
        .join("")}</ul></li>`,
  ).join("");
  const contents = doc.headings
    .filter((h) => h.level < 4)
    .map((h) => `<li data-level="${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`)
    .join("");
  return `<div class="docs">
  <aside class="docs-menu">
    <button type="button" class="docs-find" data-find hidden><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.8 3.8"/></svg>Search the docs<kbd>/</kbd></button>
    <details class="docs-pages" open><summary>All pages</summary><nav aria-label="Docs"><ul>${menu}</ul></nav></details>
  </aside>
  <main id="main" class="prose" data-doc="${file}">
    ${body}
    <nav class="docs-turn" aria-label="Next and previous page">${before ? `<a href="${urlOf(before)}" rel="prev"><span>Before</span>${esc(nameOf(before))}</a>` : ""}${next ? `<a href="${urlOf(next)}" rel="next"><span>Next</span>${esc(nameOf(next))}</a>` : ""}</nav>
    <p class="docs-edit"><a href="${REPO}/edit/main/docs/ear/${file}">Correct this page on GitHub</a></p>
  </main>
  <nav class="docs-contents" aria-label="On this page"><strong>On this page</strong><ol>${contents}</ol></nav>
</div>`;
}

/** The first blocks of docs/ear/index.md: one tab for each way to start. The words stay in one place. */
function startTabs() {
  const doc = docOf("index.md");
  const of = (id) => doc.fences.filter((f) => f.under === id);
  const ways = [
    { id: "javascript", name: "JavaScript", fences: of("javascript").slice(0, 1) },
    { id: "python", name: "Python", fences: of("python").slice(0, 1) },
    { id: "curl", name: "curl", fences: of("repeat-the-request") },
    { id: "an-ai-agent-mcp", name: "AI agent (MCP)", fences: of("an-ai-agent-mcp") },
  ];
  for (const w of ways) if (!w.fences[0]) say(`docs/ear/index.md has no code under "${w.id}"`);
  return `<div class="tabs" data-tabs>${ways
    .map((w) => `<section id="start-${w.id}" aria-label="${w.name}"><h3>${w.name}</h3>${w.fences.map(codeBlock).join("")}</section>`)
    .join("")}</div>`;
}

function searchRows() {
  return MENU.flatMap((g) => g.pages).flatMap((file) => {
    const doc = docOf(file);
    return doc.sections.map((s) => ({
      url: urlOf(file) + (s.heading.level > 1 ? `#${s.heading.id}` : ""),
      page: NAMES[file] ?? doc.title,
      title: s.heading.text,
      text: s.text.replace(/\s+/g, " ").trim(),
    }));
  });
}

/** The learners of the landing page: recorded clips, and the answer that the ear gave when they were made. */
function learners() {
  const pick = [
    ["kn-IN", 0, "lizard"],
    ["kn-IN", 2, "stool"],
    ["te-IN", 0, null],
    ["kn-IN", 1, null],
  ];
  return pick.map(([lang, n, picture]) => {
    const line = JSON.parse(read(path.join(WEB, `public/samples/${lang}.json`))).lines[n];
    return { lang, picture, text: line.text, audio: `/samples/${lang}/${line.audio}`, report: line.report };
  });
}

/** Scene id to its title and city, for "My progress". */
function scenes() {
  const dir = path.join(ROOT, "content/scenes");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(read(path.join(dir, f))))
      .map((s) => [s.id, { title: s.strings["en-IN"].title, fair: s.money.fair }]),
  );
}

const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** /hi/ has no layout of its own. It is index.html with other words, so the two pages cannot drift. */
function hindi() {
  const site = (file) => JSON.parse(read(path.join(WEB, "src/site", file)));
  const t = tongue(site("make/hi.json"));
  const html = fill(t.html(read(path.join(WEB, "index.html")).replace('<html lang="en">', '<html lang="hi">')), "hi", t)
    // The game opens in Hindi too, when the player has not chosen a language there.
    .replace(/href="\/play\/(\?[^"#]*)?/g, (_, query) => `href="/play/${query ? `${query}&amp;` : "?"}ui=hi-IN`);
  const { lines, pairs } = site("literal/hi.json");
  const wrong = [
    ...t.wrong().map((w) => `web/src/site/make/hi.json has ${w}`),
    ...site("literal/lines.json").filter((l) => !lines[l.id]).map((l) => `web/src/site/literal/hi.json has no line "${l.id}"`),
    ...site("literal/game.json").filter((p) => !pairs[p.id]).map((p) => `web/src/site/literal/hi.json has no pair "${p.id}"`),
  ];
  return { html, wrong, unused: t.unused().map((key) => `web/src/site/make/hi.json has words for a text that is not on the page: ${key}`) };
}
function hindiPage() {
  const { html, wrong } = hindi();
  if (wrong.length) throw new Error(`The Hindi front page is not complete.\n${wrong.join("\n")}`);
  return html;
}

/** `t` has the words of another language. Without it the page is English. */
function fill(html, lang = "en", t = undefined) {
  if (html.includes("<!--site:hindi-->")) return hindiPage();
  const facts = numbers();
  const fact = (key) => {
    if (!facts[key]) throw new Error(`numbers.json has no "${key}"`);
    return facts[key];
  };
  const inWords = (made) => (t ? t.html(made) : made);
  return html.replace(/<!--site:(\w+)\s*(.*?)-->/gs, (_, part, rest) => {
    const arg = rest.trim();
    if (part === "head") return head(attrs(arg), lang, t?.say);
    if (part === "top") return inWords(top(attrs(arg).now, lang));
    if (part === "foot") return inWords(foot(attrs(arg).now, lang));
    if (part === "ways") return WAYS;
    if (part === "doc") return docPage(arg);
    if (part === "start") return startTabs();
    if (part === "clips") return Array.from({ length: +fact("clips").value }, (_, i) => `<li${i < +fact("forgiven").value ? "" : " data-written"}></li>`).join("");
    if (part === "n") return esc(t && /[a-z]/i.test(fact(arg).value) ? t.say(fact(arg).value) : fact(arg).value);
    if (part === "tested") return existsSync(RESULT) ? (t ? resultLineHindi : resultLine)(JSON.parse(read(RESULT))) : "";
    if (part === "result") {
      const result = JSON.parse(read(RESULT));
      const here = result.pairs.flatMap((p) => [...p.before, ...p.next_day]).every((c) => existsSync(path.join(WEB, "public", c.audio)));
      if (!here) console.warn("The recordings of /rematch/result/ are not in this checkout, so the page has none. Run crates/edge/rematch.py publish here before a deploy.");
      return resultPage(result, JSON.parse(read(path.join(ROOT, "content/rematch/lines.json"))).lines, here);
    }
    if (part === "proof") return `${REPO}/blob/${fact(arg).commit}/${fact(arg).report}`;
    throw new Error(`a page asks for "site:${part}", and nobody makes that`);
  });
}

const filesOf = () => readdirSync(DOCS).filter((f) => /\.(yaml|json|png|svg|webp)$/.test(f));
const TYPES = { yaml: "text/yaml", json: "application/json", png: "image/png", svg: "image/svg+xml", webp: "image/webp" };

export function site() {
  return {
    name: "survive-india-site",
    config: (_, { command }) =>
      command === "build" ? { build: { rolldownOptions: { input: [path.join(WEB, "src/site/404.html")] } } } : undefined,
    buildStart: () => gaps().forEach(say),
    resolveId: (id) => ([REQUEST, SEARCH, LEARNERS, SCENES].includes(id) ? `\0${id}` : undefined),
    load(id) {
      if (id === `\0${REQUEST}`) {
        const request = docOf("index.md").fences.find((f) => f.under === "repeat-the-request" && f.key === "guest");
        return `export default ${JSON.stringify(request.code)}`;
      }
      if (id === `\0${SEARCH}`) return `export default ${JSON.stringify(searchRows())}`;
      if (id === `\0${LEARNERS}`) return `export default ${JSON.stringify(learners())}`;
      if (id === `\0${SCENES}`) return `export default ${JSON.stringify(scenes())}`;
    },
    transformIndexHtml: { order: "pre", handler: (html) => fill(html) },
    generateBundle() {
      for (const f of filesOf()) this.emitFile({ type: "asset", fileName: `docs/files/${f}`, source: readFileSync(path.join(DOCS, f)) });
    },
    // The Worker looks for /404.html.
    writeBundle(options) {
      const made = path.join(options.dir, "src/site/404.html");
      if (!existsSync(made)) return;
      renameSync(made, path.join(options.dir, "404.html"));
      rmSync(path.join(options.dir, "src"), { recursive: true });
    },
    configureServer(server) {
      server.watcher.add([DOCS, path.join(WEB, "src/site"), path.dirname(RESULT)]);
      server.watcher.on("change", (f) => (f.startsWith(DOCS) || f.endsWith("numbers.json") || f.endsWith("hi.json") || f === RESULT) && server.ws.send({ type: "full-reload" }));
      server.middlewares.use((req, res, next) => {
        const name = req.url?.match(/^\/docs\/files\/([\w.-]+)$/)?.[1];
        if (!name || !filesOf().includes(name)) return next();
        res.setHeader("content-type", TYPES[name.split(".").pop()]);
        res.end(readFileSync(path.join(DOCS, name)));
      });
    },
  };
}
