import { cutWav } from "../audio/wav";
import type { EarReport, EarWord } from "../contract";
import { clipFrom } from "../ear/samples";
import { t } from "../i18n";
import type { Hears } from "./line";
import { CALLS } from "./recorded";
import { tongueOf, type Tongue } from "./tongues";

/** Mock build only. Use just the passenger's left turn from the computer voices as
 *  mic input. Watch the call still uses replay and never offers a voice check. */
export async function mockCall(tongue: Tongue, hears: Hears, input: (pcm: Uint8Array) => void) {
  const empty = new URLSearchParams(location.search).get("phone")?.startsWith("empty");
  const call = CALLS[tongue.lang];
  const [end, , text] = call.lines.filter(([, who]) => who === "you")[2]!;
  const raw = await clipFrom(empty ? tongue.lines[2]!.sound : call.sound);
  const bytes = empty ? await raw.wav.arrayBuffer() : await cutWav(raw.wav, call.starts[2]! / 1000, end / 1000);
  hears.turn("manju");
  hears.said({ who: "manju", text: tongue.greeting });
  hears.turn("you");
  hears.hearing?.("you");
  input(new Uint8Array(bytes!, 44));
  hears.said({ who: "you", text: empty ? tongue.lines[2]!.own : text });
  hears.turn("manju");
  hears.hearing?.("manju");
  if (!empty) hears.said({ who: "manju", text: call.lines.at(-1)![2] });
  const timer = setTimeout(hears.over, 400);
  return () => {
    clearTimeout(timer);
    hears.over();
  };
}

/** ?phone=slip,ok or ok, unsure, ask, empty, offline, budget. Verdict and
 *  transcript are fixtures, not a measurement of the computer voice. */
export function mockCheck(text: string, lang: EarReport["lang"], outcome: string): EarReport {
  const tongue = tongueOf(lang)!;
  const strict = lang === "kn-IN";
  const left = tongue.ways.left.split(" ")[0]!;
  const [roman, start, end] = lang === "hi-IN" ? ["baaen", 0.75, 1.06] as const :
    lang === "ta-IN" ? ["iDadu", 0.07, 0.43] as const : ["eDakke", 1.13, 1.47] as const;
  const words = text.split(" ").map((meant, i, all): EarWord => {
    const focus = meant === left;
    const slip = focus && (outcome === "slip" || outcome === "ask");
    const meantRoman = focus ? roman : meant;
    return {
      meant, meantRoman, plain: meant, plainRoman: meantRoman, aksharas: [],
      start: all.length === 1 ? 0 : focus ? start : i * 0.3,
      end: all.length === 1 ? 0.8 : focus ? end : (i + 1) * 0.3,
      heard: slip && strict ? "ಎದಕ್ಕೆ" : meant,
      heardRoman: slip && strict ? "edakke" : meantRoman,
      verdict: slip ? "slip" : focus && outcome !== "ok" ? "unsure" : "ok",
      ...(slip && {
        proof: strict && outcome === "slip" ? "together" : "alone",
        slip: { kind: "retroflex", at: [1], tip: t("kind.retroflex.how") },
      }),
    };
  });
  return { lang, meant: text, heard: text, state: strict ? "strict" : "gentle", words, ms: 700, score: outcome === "ok" ? 100 : 80 };
}
