// Manual layout audit from web/, using only local recordings and the mock transport.
// npm install --no-save --package-lock=false playwright-core axe-core
// VITE_TRANSPORT=mock npx vite --port 8975 --host 127.0.0.1
// SHOTS=some AXE=1 node scripts/polish.mjs dist/audit site
// LARGE=1 WIDTHS=320,390,844 node scripts/polish.mjs dist/large en hi kn
// Supply a fresh output directory. Each language writes JSON lines, one per view plus dialog checks.
// MOTION=1 uses normal motion. SHOTS=phone captures 320px light only. SHOTS=all saves every view.
// The still street keeps software rendering cheap. Inspect pictures too: layout checks miss awkward word breaks.
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
const [, , out, ...jobs] = process.argv;
const base = "http://127.0.0.1:" + (process.env.PORT || 8975);
const sizes = [
  [320, 640],
  [360, 740],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];
if (!out || !jobs.length) throw Error("Pass an output directory and site, guest or app language codes");
const large = !!process.env.LARGE;
const motion = process.env.MOTION ? "no-preference" : "reduce";
const pids = "/sys/fs/cgroup/user.slice/user-1000.slice/user@1000.service/app.slice/app-t3code.slice/pids.current";
if (existsSync(pids) && +readFileSync(pids) >= 5000) throw Error("Busy");
const profile = mkdtempSync(tmpdir() + "/polish-");
mkdirSync(out, { recursive: true });
mkdirSync(profile + "/Default");
writeFileSync(profile + "/Default/Preferences", JSON.stringify({ webkit: { webprefs: { default_font_size: large ? 32 : 16 } } }));
const browser = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME || homedir() + "/.cache/ms-playwright/chromium-1248/chrome-linux-arm64/chrome",
  deviceScaleFactor: process.env.SHOTS ? 1 : 0.3,
  args: ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-webgl", "--mute-audio"],
  reducedMotion: motion,
  viewport: { width: 320, height: 640 },
});
function measure() {
  const root = document.querySelector("dialog[open]") || document.body;
  const faults = new Set();
  const name = (e) => e.className || e.id || e.parentElement.className + ">" + e.localName;
  const visible = (e) =>
    e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    !e.closest("[inert],svg,option,[hidden]") &&
    !e.matches(".sr:not(.listen-summary)");
  if (document.documentElement.scrollWidth > innerWidth + 1) faults.add("page");
  const controls = [];
  for (const e of root.querySelectorAll("*")) {
    if (!(e instanceof HTMLElement) || !visible(e) || !e.clientWidth) continue;
    const r = e.getBoundingClientRect(),
      css = getComputedStyle(e);
    // Negative margins put the pager and back button into the sheet padding.
    const withinSheet =
      e.closest(".hero-sheet") &&
      e.matches(".say-top,[data-face-of]") &&
      r.left + e.scrollWidth <= e.closest(".hero-sheet").getBoundingClientRect().right + 1;
    if (
      !withinSheet &&
      !css.clipPath.startsWith("inset(") &&
      e.scrollWidth > e.clientWidth + 2 &&
      !e.querySelector(":scope > .cities,:scope > .letters,:scope > .lab") &&
      !["auto", "scroll"].includes(css.overflowX) &&
      !e.matches("select,input,textarea,pre,code,.stage")
    )
      faults.add("overflow " + name(e));
    if (e.matches(".receipt dd,.meter-digits") && e.firstChild) {
      const range = document.createRange();
      range.selectNodeContents(e.firstChild);
      if (range.getClientRects().length > 1) faults.add("split amount");
    }
    if (e.matches(".sheet-body") && r.height < 52) faults.add("collapsed body");
    if (e.matches(".dock") && r.bottom > innerHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1)
      faults.add("dock cut");
    if (!e.matches("button,select,summary,a[href],input,textarea,label:has(input.sr)")) continue;
    const target = e.matches("input[type=checkbox],input[type=radio]") ? e.labels?.[0] || e : e;
    const { width, height } = target.getBoundingClientRect();
    if (Math.min(width, height) < 43.9) faults.add("small " + name(target) + " " + Math.round(width) + "x" + Math.round(height));
    if (e.matches(":focus-visible") && css.outlineStyle === "none" && !e.querySelector(".board")) faults.add("focus " + name(e));
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    if (!e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) continue;
    for (const [other, b] of controls) {
      if (
        !other.contains(e) &&
        Math.min(b.right, r.right) - Math.max(b.left, r.left) > 2 &&
        Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 2
      ) {
        const x = (Math.max(b.left, r.left) + Math.min(b.right, r.right)) / 2,
          y = (Math.max(b.top, r.top) + Math.min(b.bottom, r.bottom)) / 2;
        const stack = document.elementsFromPoint(x, y);
        if (stack.includes(other) && stack.includes(e)) faults.add("overlap " + name(other) + "/" + name(e));
      }
    }
    controls.push([e, r]);
  }
  // A floating sound button can cover one word without causing overflow.
  const headline = root.querySelector(".hero h1");
  const sound = root.querySelector("[data-quiet]");
  if (headline && sound && visible(headline) && visible(sound)) {
    const box = sound.getBoundingClientRect();
    const words = document.createTreeWalker(headline, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (words.nextNode()) {
      range.selectNodeContents(words.currentNode);
      for (const r of range.getClientRects()) {
        if (r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right)
          faults.add("headline behind sound");
      }
    }
  }
  if ((!window.feedback && performance.now() > 1000) || window.feedback > 1000) faults.add("late feedback");
  if (window.shift > 0.1) faults.add("check shift");
  return {
    feedback: window.feedback,
    scrollY,
    bodyHeight: document.documentElement.scrollHeight,
    issues: [...faults],
    font: getComputedStyle(document.documentElement).fontSize,
    cls: window.shift,
    paint: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
  };
}
async function run(job) {
  if (!/^(site|guest|en|hi|kn|ta|te|ml|mr|bn|gu|pa|od)$/.test(job)) throw Error("Unknown job");
  const p = await browser.newPage();
  await p.routeWebSocket("**/*", () => {}); // Do not reload a run on Vite hot updates.
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => console.error(job, e.message));
  await p.addInitScript(
    (lang) => {
      localStorage.setItem("street.ui", JSON.stringify(lang + "-IN"));
      window.shift = 0;
      window.feedback = 0;
      const first = new MutationObserver(() => {
        if (document.querySelector("progress, main h1, .hero, [role=status]")) {
          window.feedback = performance.now();
          first.disconnect();
        }
      });
      first.observe(document, { childList: true, subtree: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.shift += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    },
    ["site", "guest"].includes(job) ? "en" : job,
  );
  await p.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== base || req.method() !== "GET") return route.abort();
    if (url.pathname === "/v1/account" && !process.env.ACCOUNT_ERROR) return route.fulfill({ json: { v: 1, who: "nobody" } });
    // Replace just the audio dependencies and reading delays in the local mock. No device permissions.
    // The canned report predates individual listens. Give its four-word sample a whole and a short listen.
    if (url.pathname === "/src/net/mock.ts") {
      const res = await route.fetch();
      const body = (await res.text()).replace(
        "ms: 900,",
        `ms:900,listens:[
        {from:0,to:2.4,mode:"transcribe",words:[0,1,2,3],text:words.map(w=>w.meant).join(" "),wrote:words.map(w=>w.meant)},
        {from:.8,to:1.3,mode:"verbatim",words:[1],text:words[1].heard,wrote:[words[1].heard]}
      ],`,
      );
      return route.fulfill({ response: res, body });
    }
    if (job !== "site" && url.pathname === "/src/game/live.ts") {
      const res = await route.fetch();
      let body = await res.text();
      if (!body.includes("mockTransport") || !body.includes("recorder: createRecorder()")) throw Error("Use Vite mock");
      body = body
        .replace(
          "recorder: createRecorder()",
          'recorder: {record:async()=>{if(document.querySelector(".start"))await new Promise(r=>window.hello=r);return ({spoke:true,wav:new Blob(),seconds:1})},cancel(){},finish(){}}',
        )
        .replace(/speaker: createSpeaker\(.*\),/, 'speaker:{play:async()=>"played",unlock(){},stop(){}},')
        .replace(/wait: .*?,?$/m, "wait:async()=>{},");
      return route.fulfill({ response: res, body });
    }
    return route.continue();
  });
  const click = (s) =>
    p
      .locator(s)
      .first()
      .evaluate((e) => {
        e.focus({ preventScroll: true });
        e.click();
      });
  const see = (s) => p.waitForSelector(s, { state: "attached" });
  const go = (path) => p.goto(base + path, { waitUntil: "domcontentloaded" });
  const log = (row) => appendFileSync(out + "/" + job + ".jsonl", JSON.stringify(row) + "\n");
  const scan = async (screen) => {
    if (process.env.SCREENS && !process.env.SCREENS.split(",").includes(screen)) return;
    if (motion === "no-preference" && !["playing", "clip"].includes(screen))
      await p.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity && a.playState === "running")
            .map((a) => a.finished.catch(() => {})),
        ),
      );
    for (const [width, height] of sizes) {
      if (process.env.WIDTHS && !process.env.WIDTHS.split(",").includes(String(width))) continue;
      await p.setViewportSize({ width, height });
      for (const color of ["light", "dark"]) {
        await p.emulateMedia({ colorScheme: color });
        if ((process.env.AXE || process.env.SHOTS === "some") && !["playing", "clip"].includes(screen))
          await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await p.evaluate(async (screen) => {
          if (screen === "city") document.querySelector(".city-list")?.scrollIntoView({ block: "nearest" });
          if (screen === "how") document.querySelector(".how")?.scrollIntoView({ block: "start" });
          if (screen !== "city" && screen !== "how") scrollTo(0, 0);
          void document.body.offsetHeight;
          await document.fonts.ready;
        }, screen);
        const result = await p.evaluate(measure);
        if (screen === "playing" || screen === "clip" || screen === "result")
          result.face = await p.locator(".hero").getAttribute("data-face");
        if (process.env.AXE && width === 390 && !["playing", "clip"].includes(screen)) {
          if (!(await p.evaluate(() => !!window.axe)))
            await p.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
          result.contrast = await p.evaluate(async () =>
            (await axe.run({ runOnly: ["color-contrast"] })).violations.flatMap((v) =>
              v.nodes.map((n) => [n.target, n.failureSummary]),
            ),
          );
        }
        const id = [job, screen, width, color].join("-");
        log({ job, screen, width, height, color, motion, ...result });
        if (
          process.env.SHOTS === "all" ||
          (process.env.SHOTS === "phone" && width === 320 && color === "light") ||
          (process.env.SHOTS === "some" && [320, 390, 844, 1280].includes(width) && color === (width === 390 ? "dark" : "light"))
        )
          await p.screenshot({ path: out + "/" + id + ".jpg", quality: 82 });
      }
    }
    console.log(job, screen);
  };
  try {
    if (job === "guest") {
      for (const name of ["account", "developers"]) {
        await go("/" + name + "/");
        await see(name === "account" ? ".mine-part" : ".dev-box button");
        await scan(name);
      }
      return;
    }
    if (job === "site") {
      await go("/signs/");
      await see(".page.sign");
      await scan("signs");
      if (!process.env.HOME_ONLY)
        for (const path of [
          "demo",
          "docs",
          "docs/api",
          "docs/how-it-works",
          "docs/cost-and-speed",
          "docs/cookbook/voice-agent",
          "docs/cookbook/reading",
          "developers",
          "account",
          "privacy",
          "src/site/404.html",
        ]) {
          await go("/" + path + (path.endsWith("html") ? "" : "/"));
          await see("main");
          if (path === "account" && !process.env.ACCOUNT_ERROR) await see(".mine-part");
          if (path === "developers" && !process.env.ACCOUNT_ERROR) await see(".dev-box button");
          await scan(path.split("/").pop());
          if (path === "docs") {
            await click("[data-find]");
            await see(".find[open]");
            await scan("search");
            await p.keyboard.press("Escape");
            await p.waitForSelector(".find[open]", { state: "detached" });
            log({ job, dialog: "search", restored: await p.evaluate(() => document.activeElement.matches("[data-find]")) });
          }
        }
      if (process.env.PAGES_ONLY) return;
      await go("/");
      await p.waitForFunction(() => !!document.querySelector("[data-next]")?.onclick);
      await click("[data-next]");
      await click("[data-back]");
      await scan("home");
      await click("[data-play=slip]");
      await see(".hero[data-state=playing]");
      await scan("playing");
      await p.waitForSelector(".hero[data-face=out]", { timeout: 12000 });
      await scan("result");
      await click("[data-clip]");
      await see(".hero[data-face=clip]");
      await scan("clip");
      await p.waitForSelector(".film-done[open]", { timeout: 18000 });
      await scan("film");
      await p.keyboard.press("Escape");
      await p.waitForSelector(".film-done[open]", { state: "detached" });
      await p.waitForSelector(".hero[data-face=say]");
      log({ job, dialog: "film", restored: await p.evaluate(() => document.activeElement.matches("[data-mic]")) });
      await go("/play/?watch=1");
      await see(".start .main:enabled");
      await scan("watch");
      await click(".start .main");
      await see(".playback button");
      await click(".playback button");
      await scan("playback");
      return;
    }
    await go("/play/?ms=0&say=slip,win&drill=slip,ok");
    await see(".city-list select");
    if ((await p.locator(".chip select").inputValue()) !== job + "-IN") throw Error("Wrong interface language");
    const city = await p.locator(".city-list select").inputValue();
    await scan("start");
    await scan("city");
    for (const [button, screen] of [
      [".links > [aria-haspopup]", "more"],
      [".payer", "key"],
    ]) {
      await click(button);
      await see("dialog[open]");
      await scan(screen);
      for (let i = 0; i < 10; i++) {
        await p.keyboard.press("Tab");
        if (!(await p.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest("dialog"))))
          throw Error("focus escape");
      }
      await p.keyboard.press("Escape");
      await p.waitForSelector("dialog[open]", { state: "detached" });
      log({ job, dialog: screen, restored: await p.locator(button).evaluate((e) => e === document.activeElement) });
    }
    for (const hash of ["say", "sign"]) {
      await p.evaluate((hash) => (location.hash = hash), hash);
      await see("main.page");
      await scan(hash);
      await p.evaluate(() => (location.hash = ""));
      await p.waitForSelector("main.page", { state: "detached" });
    }
    if ((await p.locator(".city-list select").inputValue()) !== city) throw Error("Resize changed the selected city");
    await click(".start .main");
    await see(".hello");
    await scan("hello");
    await p.evaluate(() => window.hello());
    await see("[data-mode=yours]");
    await scan("street");
    await click(".talk-button");
    await see("[data-mode=review]");
    await scan("slip");
    await click(".how summary");
    await see(".how-body");
    await scan("how");
    await click(".how summary");
    await click(".talk-button");
    await see(".word-card .link");
    await scan("repair");
    await click(".talk-button");
    await see(".street .dock > .main");
    await scan("fixed");
    await click(".street .dock > .main");
    await see("[data-mode=yours]");
    await click(".talk-button");
    await see(".won");
    await scan("receipt");
    await click(".won .dock .pair button:last-child");
    await see("main.page");
    await scan("sounds");
    await go("/play/?ride&ms=0&say=lose");
    await see("[data-mode=yours]");
    await click(".talk-button");
    await see(".lost");
    await scan("lost");
  } catch (e) {
    console.error(job, e.message, (await p.locator("body").innerText()).slice(-500));
    throw e;
  } finally {
    await p.close();
  }
}
try {
  for (const job of jobs) await run(job);
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
}
