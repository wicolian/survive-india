// The proof page: the street alone, with a control for every method.
// street.html?ui=0 hides the controls. ?quality=low|high, ?backend=webgl, ?calm=1.
import type { NpcState, StreetHandle, StreetLook, StreetOptions } from "./api";

declare global {
  interface Window { street?: StreetHandle; talk?: (on: boolean) => void }
}

const query = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#street")!;
const panel = document.querySelector<HTMLDivElement>("#panel")!;

const { createStreet } = await import("./index");
const { PROP_KINDS } = await import("./props");
const opts: StreetOptions = {
  quality: (query.get("quality") as StreetOptions["quality"]) ?? "auto",
  backend: query.get("backend") === "webgl" ? "webgl" : "auto",
};
if (query.has("lab")) opts.lab = query.has("aa") ? { smooth: query.get("aa") === "1" } : {};
if (query.has("calm")) opts.reducedMotion = query.get("calm") === "1";
const street = createStreet(canvas, opts);
window.street = street;

// A made-up voice, so the mouth can be seen without sound.
let talking = false;
const speak = (t: number) => {
  const s = t / 1000;
  const syllable = Math.max(0, Math.sin(s * 15.5) * 0.6 + Math.sin(s * 9.1 + 1) * 0.45);
  const phrase = Math.sin(s * 1.3) > -0.72 ? 1 : 0;
  street.mouth(talking ? Math.min(1, syllable * phrase) : 0);
  requestAnimationFrame(speak);
};
requestAnimationFrame(speak);
window.talk = (on) => { talking = on; };

const group = <T extends string>(title: string, items: readonly T[], first: T | null, pick: (v: T) => void) => {
  const set = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = title;
  set.append(legend);
  for (const v of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = v;
    b.setAttribute("aria-pressed", String(v === first));
    b.onclick = () => {
      for (const o of set.querySelectorAll("button")) o.setAttribute("aria-pressed", String(o === b));
      pick(v);
    };
    set.append(b);
  }
  panel.append(set);
};

const states: NpcState[] = ["idle", "listening", "talking", "happy", "annoyed", "confused", "angry", "leaving"];
const cities = ["bengaluru", "chennai", "hyderabad", "delhi", "kolkata", "mumbai", "kochi", "ahmedabad", "amritsar", "bhubaneswar", "bengaluru-fruit", "bengaluru-flowers"];
const first = query.get("city") ?? "bengaluru";
street.setScene(first);
group("City", cities, first, (c) => street.setScene(c));
group("Driver", states, "idle", (s) => { street.npc(s); talking = s === "talking" || s === "angry"; });
group("Then", ["-", "calmed", "warm"], "-", (v) => { if (v === "calmed") { talking = false; street.calmed(); } if (v === "warm") street.warm(); });
group("Heard", ["nothing", ...PROP_KINDS, "spaceship"], "nothing", (k) => street.prop(k === "nothing" ? null : k));
group("Meter", ["none", "250", "180", "120", "90"], "none", (n) => street.fare(n === "none" ? null : Number(n)));
group("Look", ["dusk", "day", "night"] satisfies StreetLook[], "dusk", (l) => street.look(l));
group("Sound", ["off", "on"], "off", (v) => street.sound(v === "on"));
group("More", ["run", "pause", "win"], "run", (v) => (v === "pause" ? street.pause() : v === "win" ? void street.win() : street.resume()));

const info = document.createElement("output");
panel.append(info);
panel.hidden = query.get("ui") === "0";
if (panel.hidden && query.get("cover") !== "0") street.frame(null);

await street.ready;
document.body.dataset.ready = street.quality;
let n = 0, since = performance.now();
const count = () => {
  n++;
  const now = performance.now();
  if (now - since > 1000) { info.textContent = `${street.quality}, ${Math.round((n * 1000) / (now - since))} frames a second`; n = 0; since = now; }
  requestAnimationFrame(count);
};
count();
