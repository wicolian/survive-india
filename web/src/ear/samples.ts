import type { EarReport, Lang } from "../contract";
import type { Clip } from "../audio/recorder";
import { encodeWav, toEarRate } from "../audio/wav";

/** A line that somebody else says. */
export interface Sample {
  text: string;
  said: string;
  audio: string;
  /** The answer the ear gave when the sample was made (scripts/samples.py). It is shown when the ear is out of reach. */
  report: EarReport;
  /** A real person says it: who made the recording, and its licence. Without it a computer voice plays the learner. */
  credit?: { text: string; url: string };
}

export interface Samples {
  lines: Sample[];
  passage: Sample;
}

/** For the moment before the samples arrive, and for a language that has none yet. */
export const FIRST_LINE: Partial<Record<Lang, string>> = {
  "kn-IN": "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ",
  "hi-IN": "मुझे स्टेशन जाना है",
  "ta-IN": "எனக்கு ஒரு பழம் வேண்டும்",
  "te-IN": "నాకు ఒక పండు కావాలి",
  "ml-IN": "എനിക്ക് ഒരു പഴം വേണം",
  "mr-IN": "मला स्टेशनला जायचं आहे",
  "bn-IN": "আমি স্টেশনে যাব",
  "gu-IN": "મારે સ્ટેશન જવું છે",
  "pa-IN": "ਮੈਂ ਸਟੇਸ਼ਨ ਜਾਣਾ ਹੈ",
  "od-IN": "ମୁଁ ଷ୍ଟେସନ ଯିବି",
};

/** Real speakers, from open speech sets (scripts/people.py). They come after the learners. */
type People = Partial<Record<Lang, Sample[]>>;
let crowd: Promise<People> | undefined;
const people = () =>
  (crowd ??= fetch("/samples/people/people.json")
    .then(async (r): Promise<People> => (r.ok ? r.json() : {}))
    .catch((): People => {
      crowd = undefined;
      return {};
    }));

const kept = new Map<Lang, Promise<Samples | null>>();

export function samplesOf(lang: Lang): Promise<Samples | null> {
  const old = kept.get(lang);
  if (old) return old;
  const now = fetch(`/samples/${lang}.json`)
    // A missing file comes back as the page itself, with status 200.
    .then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? (r.json() as Promise<Samples>) : null))
    .then(async (s) => s && { ...s, lines: [...s.lines, ...((await people())[lang] ?? [])] })
    .catch(() => {
      kept.delete(lang);
      return null;
    });
  kept.set(lang, now);
  return now;
}

export const clipOf = (lang: Lang, sample: Sample) => clipFrom(`/samples/${sample.credit ? "" : `${lang}/`}${sample.audio}`);

/** A sound file as the microphone would give it. */
export async function clipFrom(url: string): Promise<Clip> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`sample ${res.status}`);
  const audio = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await res.arrayBuffer());
  const samples = await toEarRate(audio.getChannelData(0), audio.sampleRate);
  return { wav: encodeWav(samples), seconds: audio.duration, spoke: true };
}
