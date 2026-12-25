import { RATE, writeWav, type Clip } from "./audio.js";
import { EarError } from "./errors.js";
import type { Lang, Probe, ProbeResult } from "./types.js";

export const SARVAM = "https://api.sarvam.ai";

/** Sarvam's pay-as-you-go price on 25 Dec 2026: 0.49 rupees a minute, billed by the second. */
const RUPEES_PER_SECOND = 0.49 / 60;

/** What the listens took. Money is an estimate from the public price list, with each call rounded up to a second. */
export interface Usage {
  calls: number;
  seconds: number;
  rupees: number;
  /** Word listens that got no answer after every try. Their words are "unsure". More than 0: you are over your rate limit. */
  lost: number;
}

export interface Line {
  fetch: typeof fetch;
  signal?: AbortSignal | undefined;
}

export interface Sarvam extends Line {
  apiKey: string;
  url: string;
  usage: Usage;
}

/** Runs one listen on Saaras. */
export async function listen(to: Sarvam, probe: Probe, clip: Clip, lang: Lang, limit: Limit): Promise<ProbeResult> {
  const form = new FormData();
  form.set("model", "saaras:v4");
  form.set("mode", probe.mode);
  form.set("language_code", lang);
  if (probe.times) form.set("timestamp_granularity", "word");
  if (probe.keyterms.length) form.set("keyterms", JSON.stringify(probe.keyterms));
  form.set("file", new Blob([writeWav(clip)], { type: "audio/wav" }), "clip.wav");
  const answer = await send(to, `${to.url}/speech-to-text`, { method: "POST", headers: { "api-subscription-key": to.apiKey }, body: form }, limit, sarvamError);
  const seconds = Math.max(1, Math.ceil(clip.length / RATE));
  to.usage.calls += 1;
  to.usage.seconds += seconds;
  to.usage.rupees = to.usage.seconds * RUPEES_PER_SECOND;
  const { transcript, words } = answer as { transcript?: unknown; words?: { text: string; start: number | null; end: number | null }[] | null };
  if (typeof transcript !== "string") throw new EarError("server", "speech-to-text answered in an unknown shape");
  return {
    id: probe.id,
    text: transcript,
    // Sarvam leaves out the time of a word that it could not place.
    words: (words ?? []).flatMap(({ text, start, end }) => (start == null || end == null ? [] : [{ text, start, end }])),
  };
}

function sarvamError(status: number, body: unknown, retryAfter?: number): EarError {
  const { error, detail } = (body ?? {}) as { error?: { message?: string }; detail?: unknown };
  const why = error?.message ?? (typeof detail === "string" ? detail : undefined);
  if (status === 401 || status === 403) return new EarError("key", "Sarvam refused this key: it is missing or wrong. Copy it again from https://dashboard.sarvam.ai", { status });
  if (status === 402) return new EarError("credit", "the Sarvam wallet is empty", { status });
  if (status === 429) return new EarError("busy", "this Sarvam key is over its rate limit (150 requests a minute on a new account). Wait a few seconds, then try again", { status, retryAfter });
  if (status >= 500) return new EarError("server", `Sarvam had a fault (${status})`, { status, retryAfter });
  return new EarError("input", `Sarvam refused the listen: ${why ?? status}`, { status });
}

/** The time for one call with all its tries, and the number of tries. */
export interface Limit {
  ms: number;
  tries: number;
}

/** Sends a request until it works, the tries are used, or the time is over. Gives the JSON of the answer, or the start of its text when it is not JSON. */
export async function send(line: Line, url: string, init: RequestInit, limit: Limit, explain: (status: number, body: unknown, retryAfter?: number) => EarError): Promise<unknown> {
  const over = AbortSignal.timeout(limit.ms);
  const signal = line.signal ? AbortSignal.any([line.signal, over]) : over;
  const until = Date.now() + limit.ms;
  for (let sent = 1; ; sent++) {
    let error: EarError;
    try {
      const answer = await line.fetch(url, { ...init, signal });
      const text = await answer.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        body = text.slice(0, 400).split(/\s+/).join(" ").trim().slice(0, 120);
      }
      if (answer.ok) return body;
      const wait = Number(answer.headers.get("retry-after") ?? NaN);
      error = explain(answer.status, body, Number.isFinite(wait) ? wait : undefined);
    } catch (cause) {
      line.signal?.throwIfAborted();
      if (over.aborted) throw new EarError("timeout", `no answer in ${limit.ms / 1000} seconds`, { cause });
      error = new EarError("network", "the request did not get through", { cause });
    }
    // The wait that the server asks for, or else 200, 400, 800, 1600 ms and so on. The random part keeps parallel
    // listens from coming back together.
    const pause = error.retryAfter === undefined ? Math.min(1600, 200 * 2 ** (sent - 1)) : error.retryAfter * 1000;
    const wait = pause * (1 + Math.random() / 2);
    if (!["busy", "network", "server"].includes(error.code) || sent >= limit.tries || Date.now() + wait >= until) throw error;
    await new Promise((done) => setTimeout(done, wait));
    line.signal?.throwIfAborted();
  }
}
