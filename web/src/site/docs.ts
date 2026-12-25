import { samplesOf } from "../ear/samples";
import type { EarReport, SarvamReceipt, Lang } from "../contract";
import { UI_LANGS } from "../i18n";
import { colour } from "./make/colour";
import { code } from "./common";
import { ask, wavOf } from "./ear";
import { line } from "./line";

code();

// On a phone the list of pages is closed until somebody asks for it.
const pages = document.querySelector<HTMLDetailsElement>(".docs-pages")!;
const wide = matchMedia("(min-width: 64rem)");
const fold = () => (pages.open = wide.matches);
fold();
wide.addEventListener("change", fold);

// The contents show where the reader is.
const links = new Map([...document.querySelectorAll<HTMLAnchorElement>(".docs-contents a")].map((a) => [a.hash.slice(1), a]));
const heads = [...document.querySelectorAll<HTMLElement>(".prose :is(h2, h3)[id]")];
const follow = () => {
  const here = heads.filter((h) => h.getBoundingClientRect().top < 140).at(-1) ?? heads[0];
  for (const [id, a] of links) id === here?.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
};
addEventListener("scroll", follow, { passive: true });
follow();

// Search: the box and the text of all pages load at the first use.
const open = () => import("./search").then((s) => s.open());
const find = document.querySelector<HTMLButtonElement>("[data-find]")!;
find.hidden = false;
find.onclick = open;
addEventListener("keydown", (e) => {
  const typing = (e.target as HTMLElement).closest("input, textarea, select");
  if ((e.key === "/" && !typing) || (e.key === "k" && (e.metaKey || e.ctrlKey))) {
    e.preventDefault();
    open();
  }
});

const box = document.querySelector<HTMLElement>("[data-try]");
if (box) tryIt(box);

function tryIt(root: HTMLElement) {
  root.hidden = false;
  const [langs, lines] = root.querySelectorAll("select") as unknown as [HTMLSelectElement, HTMLSelectElement];
  const play = root.querySelector<HTMLButtonElement>("[data-play]")!;
  const send = root.querySelector<HTMLButtonElement>("[data-send]")!;
  const out = root.querySelector<HTMLElement>(".try-out")!;
  let sound: HTMLAudioElement | null = null;
  let request = 0;

  const english = new Intl.DisplayNames("en", { type: "language" });
  for (const l of ["kn-IN", "hi-IN", "ta-IN", "te-IN", "mr-IN"] as Lang[]) langs.add(new Option(`${UI_LANGS[l]} (${english.of(l.slice(0, 2))})`, l));
  const chosen = async () => (await samplesOf(langs.value as Lang))?.lines[Number(lines.value)];
  const fill = async () => {
    out.replaceChildren();
    const set = await samplesOf(langs.value as Lang);
    lines.replaceChildren(...(set?.lines ?? []).map((l, i) => new Option(l.text, String(i))));
    send.disabled = play.disabled = !set;
    if (!set) out.replaceChildren(note("The sample clips did not load. Check the network, then choose the language again."));
  };
  langs.onchange = fill;
  lines.onchange = () => out.replaceChildren();
  void fill();

  play.onclick = async () => {
    const clip = await chosen();
    if (!clip) return;
    sound?.pause();
    sound = new Audio(`/samples/${langs.value}/${clip.audio}`);
    sound.play().catch(() => out.replaceChildren(note("This browser did not play the clip.")));
  };

  send.onclick = async () => {
    const mine = ++request;
    const clip = await chosen();
    if (!clip) return;
    send.disabled = true;
    out.replaceChildren(note("The ear listens to each word. This takes about a second."));
    try {
      const report = await ask({ lang: langs.value, text: clip.text }, await wavOf(`/samples/${langs.value}/${clip.audio}`), AbortSignal.timeout(20_000));
      if (mine === request) out.replaceChildren(...answer(report));
    } catch {
      if (mine === request) out.replaceChildren(note("Saved answer from 25 December 2026. The live check did not return a report."), ...answer(clip.report));
    }
    send.disabled = false;
  };
}

function answer(report: EarReport): Node[] {
  const slip = report.words.find((w) => w.verdict === "slip");
  const retry = slip && (report.state !== "strict" || slip.proof !== "together");
  const more = document.createElement("details");
  const label = Object.assign(document.createElement("summary"), { textContent: "The JSON answer" });
  const block = document.createElement("figure");
  block.className = "code";
  block.innerHTML = `<figcaption><span>JSON, no key, ${report.ms} ms</span><button type="button" class="copy" hidden>Copy</button></figcaption><pre tabindex="0"><code>${colour("json", JSON.stringify(report, null, 2))}</code></pre>`;
  more.append(label, block);
  code(more);
  const tip = !slip ? "The ear found no slip this time." : retry ? `Ask again for just “${slip.meantRoman}”. Leave it unmarked for now.` : slip.slip?.tip;
  return [line(report, !retry), ...[tip, report.sarvam && used(report.sarvam)].filter((t) => !!t).map((t) => note(t as string)), more];
}

/** What the answer took: "Used at Sarvam: Saaras, 6 calls, 12 seconds of sound. About 0.10 rupees." */
const used = ({ used, rupees }: SarvamReceipt) =>
  `Used at Sarvam: ${used.map((u) => `${u.product}, ${u.calls} ${u.calls === 1 ? "call" : "calls"}${u.seconds ? `, ${u.seconds} seconds of sound` : ""}`).join("; ")}. About ${rupees.toFixed(2)} rupees.`;

const note = (text: string) => Object.assign(document.createElement("p"), { className: "hear-tip", textContent: text });
