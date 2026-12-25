import { RATE, cut, peakLevel, readAudio, writeWav, type AudioInput, type Clip } from "./audio.js";
import { next, plan, report, romans } from "./core.js";
import { EarError, type EarErrorCode } from "./errors.js";
import { SARVAM, listen, send, type Limit, type Line, type Sarvam, type Usage } from "./sarvam.js";
import { tip } from "./tips.js";
import type { Lang, ProbeResult, Report, SlipKind, Verdict } from "./types.js";

export type { Usage };

interface Common {
  /** What the speaker wanted to say, in the script of the language. */
  meant: string;
  lang: Lang;
  /** The recording, up to 30 seconds. */
  audio: AudioInput;
  /** Stops the check. */
  signal?: AbortSignal;
  /** Your own `fetch`, for a proxy or a test. */
  fetch?: typeof fetch;
}

/** Own key: the check runs here, and each listen goes to Sarvam with your key. */
interface OwnKey extends Common {
  /** Your Sarvam key. Keep it on a server: a key in a public web page is a key that you gave away. */
  apiKey: string;
  /** Where the Sarvam API is. Default: https://api.sarvam.ai */
  sarvamUrl?: string;
  /** Listens that run at the same time. Default 16. A new Sarvam account may send 150 requests a minute. */
  parallel?: number;
  endpoint?: never;
  ui?: never;
}

/** Hosted: one request to an ear endpoint. */
interface Hosted extends Common {
  /** The URL of an ear endpoint, for example https://ear.example.com/v1/ear */
  endpoint: string;
  /** The language of the tips and meanings. Default: English. */
  ui?: Lang;
  apiKey?: never;
  sarvamUrl?: never;
  parallel?: never;
}

export type CheckOptions = OwnKey | Hosted;

export interface CheckAkshara {
  text: string;
  roman: string;
  ok: boolean;
  /** Seconds in the clip. Only with your own key. */
  start?: number;
  end?: number;
}

export interface CheckSlip {
  kind: SlipKind;
  /** Indexes into `aksharas`: where the sound differs. */
  at: number[];
  /** One short sentence: how to fix the sound. */
  tip: string;
  /** The meanings, when the word that was heard is a real near word. Only from an endpoint. */
  meantMeaning?: string;
  heardMeaning?: string;
}

export interface CheckWord {
  meant: string;
  meantRoman: string;
  heard: string;
  heardRoman: string;
  verdict: Verdict;
  /** Seconds in the clip. Both 0 when the word was not found. */
  start: number;
  end: number;
  /** Present only when the verdict is `slip`. */
  slip?: CheckSlip;
  aksharas: CheckAkshara[];
}

export interface CheckReport {
  lang: Lang;
  meant: string;
  /** The whole line as speech-to-text wrote it. It hides slips: read `words` for the truth. */
  heard: string;
  /** 0 to 100. The share of the line that was heard as meant. Words in doubt do not count. */
  score: number;
  words: CheckWord[];
  /** Milliseconds that the check took. */
  ms: number;
  /** What the check used at Sarvam. Only with your own key. */
  usage?: Usage;
}

const LONGEST = 30;
const SHORTEST = 0.2;
const MOST_WORDS = 60;
const MOST_LETTERS = 600;
/** Below this the clip is a room with nobody in it. */
const SILENT = 0.004;
/** Speech-to-text needs some quiet around a single word. The lab measured the ear with this much, in seconds. */
const QUIET = 0.25;
/** The first listen is all there is of what was said, so it may take long. A word that is late is "unsure". */
const WHOLE: Limit = { ms: 20_000, tries: 4 };
const WORD: Limit = { ms: 10_000, tries: 4 };

/**
 * Listens to a recording and tells, word by word, what was really said.
 *
 * ```ts
 * const report = await check({ meant: "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ", lang: "kn-IN", audio, apiKey });
 * for (const w of report.words) console.log(w.meantRoman, w.verdict, w.heardRoman);
 * ```
 */
export async function check(options: CheckOptions): Promise<CheckReport> {
  const { meant, lang, audio, signal } = options;
  const started = Date.now();
  if (!options.apiKey && !options.endpoint) throw new EarError("input", "give check an apiKey (your Sarvam key) or an endpoint (the URL of an ear)");
  if (!meant?.trim()) throw new EarError("input", "meant is empty: give the line that the speaker wanted to say");
  if (meant.trim().split(/\s+/).length > MOST_WORDS || [...meant].length > MOST_LETTERS) {
    throw new EarError("input", `meant must be ${MOST_WORDS} words and ${MOST_LETTERS} characters or less`);
  }
  const clip = await readAudio(audio);
  const seconds = clip.length / RATE;
  if (seconds < SHORTEST || seconds > LONGEST) throw new EarError("audio", `the clip is ${seconds.toFixed(1)} seconds, it must be ${SHORTEST} to ${LONGEST}`);
  if (peakLevel(clip) < SILENT) throw new EarError("audio", "the clip is silent");
  signal?.throwIfAborted();
  // A bare `fetch` must be called with no `this` in browsers and Workers.
  const line: Line = { fetch: options.fetch ?? ((url, init) => fetch(url, init)), signal };

  if (options.endpoint) return hosted(options, clip, line);
  const sarvam: Sarvam = {
    ...line,
    apiKey: options.apiKey!,
    url: (options.sarvamUrl ?? SARVAM).replace(/\/+$/, ""),
    usage: { calls: 0, seconds: 0, rupees: 0 },
  };
  const found = await hear(sarvam, meant, lang, clip, options.parallel ?? 16);
  return { ...(await forPeople(found)), ms: Date.now() - started, usage: sarvam.usage };
}

async function hosted({ endpoint, meant, lang, ui }: Hosted, clip: Clip, line: Line): Promise<CheckReport> {
  const form = new FormData();
  form.set("text", meant);
  form.set("lang", lang);
  if (ui) form.set("ui", ui);
  form.set("audio", new Blob([writeWav(clip)], { type: "audio/wav" }), "clip.wav");
  const answer = await send(line, endpoint, { method: "POST", body: form }, { ms: 45_000, tries: 3 }, endpointError);
  if (!Array.isArray((answer as CheckReport | undefined)?.words)) throw new EarError("server", "the endpoint did not answer with a report. Is the URL right?");
  return answer as CheckReport;
}

function endpointError(status: number, body: unknown, retryAfter?: number): EarError {
  const known: EarErrorCode[] = ["audio", "input", "busy", "budget", "server"];
  const said = (body ?? {}) as { error?: unknown; message?: unknown; detail?: unknown; retryAfter?: unknown };
  const code = known.find((k) => k === said.error) ?? (status === 429 ? "busy" : status < 500 ? "input" : "server");
  const why = [said.detail, said.message].find((t) => typeof t === "string") ?? `the endpoint answered with status ${status}`;
  return new EarError(code, why as string, { status, retryAfter: typeof said.retryAfter === "number" ? said.retryAfter : retryAfter });
}

/** The method: plan, then rounds of listens until the ear has enough. */
async function hear(sarvam: Sarvam, meant: string, lang: Lang, clip: Clip, parallel: number): Promise<Report> {
  const line = await plan(meant, lang);
  if (!line.words.length) throw new EarError("input", "meant holds no words");
  const heard: ProbeResult[] = [];
  const lost: [number, number][] = [];
  for (;;) {
    const probes = await next(line, heard);
    if (!probes.length) break;
    heard.push(...(await inParallel(probes, parallel, async (probe) => {
      const part = probe.span ? cut(clip, ...probe.span, QUIET) : clip;
      const nothing = { id: probe.id, text: "", words: [] };
      if (!part) return nothing;
      try {
        return await listen(sarvam, probe, part, lang, probe.span ? WORD : WHOLE);
      } catch (error) {
        // Without the whole line there is nothing to report. Without one word, that word is in doubt.
        const fatal = !(error instanceof EarError) || error.code === "key" || error.code === "credit";
        if (!probe.span || fatal) throw error;
        lost.push(probe.span);
        return nothing;
      }
    })));
  }
  return doubt(await report(line, heard), lost);
}

/** A word whose listen failed is "unsure". It is never a slip, and never "ok" only because nobody listened. */
function doubt(report: Report, lost: [number, number][]): Report {
  if (!lost.length) return report;
  for (const w of report.words) {
    const middle = (w.start + w.end) / 2;
    if (w.end > 0 && lost.some(([from, to]) => from <= middle && middle <= to)) {
      w.verdict = "unsure";
      w.slip = null;
      w.aksharas.forEach((a) => (a.ok = true));
    }
  }
  const sure = report.words.filter((w) => w.verdict !== "unsure").flatMap((w) => w.aksharas);
  report.score = sure.length ? Math.floor((100 * sure.filter((a) => a.ok).length) / sure.length) : 50;
  return report;
}

/** Adds the Roman letters and the tips. */
async function forPeople(r: Report): Promise<Omit<CheckReport, "ms">> {
  const roman = await romans(r.words.flatMap((w) => [w.meant, w.heard, ...w.aksharas.map((a) => a.text)]), r.lang);
  let at = 0;
  return {
    ...r,
    words: r.words.map(({ meant, heard, verdict, start, end, slip, aksharas }) => {
      const [meantRoman, heardRoman] = [roman[at++]!, roman[at++]!];
      return {
        meant, meantRoman, heard, heardRoman, verdict, start, end,
        ...(slip && { slip: { kind: slip.kind, at: slip.at, tip: tip(slip.kind, meantRoman) } }),
        aksharas: aksharas.map((a) => ({ text: a.text, roman: roman[at++]!, ok: a.ok, start: a.start, end: a.end })),
      };
    }),
  };
}

async function inParallel<A, B>(jobs: A[], most: number, run: (job: A) => Promise<B>): Promise<B[]> {
  const out: B[] = new Array(jobs.length);
  let at = 0;
  const worker = async () => {
    while (at < jobs.length) {
      const i = at++;
      out[i] = await run(jobs[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(most, jobs.length)) }, worker));
  return out;
}
