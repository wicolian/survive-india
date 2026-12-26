import type { EarReport, Lang, StreetOpen } from "../contract";
import { paying } from "../own-key";
import { encodeWav, toEarRate } from "../audio/wav";

export interface Answer {
  report: EarReport;
  /** The ear gave this answer now. If not, it is the one that was kept when the clip was made. */
  live: boolean;
}

export class EarError extends Error {
  /** `reason`: the server's own word for it, for example that the live voice of today is used up. */
  constructor(readonly status: number, readonly reason: string, readonly rest: StreetOpen | null = null) {
    super(`ear ${status} ${reason}`.trim());
  }
}

export interface Clip { lang: string; text: string; audio: string }

/** Sends a sample clip to the strict ear. One visit pays for each clip only once: the answer stays in this tab. */
export async function check(clip: Clip, signal: AbortSignal = AbortSignal.timeout(9000)): Promise<Answer> {
  const key = `ear:${clip.audio}`;
  const kept = sessionStorage.getItem(key);
  if (kept) return { report: JSON.parse(kept) as EarReport, live: true };
  const report = await ask(clip, await wavOf(clip.audio), signal);
  // A busy moment can cost the ear some listens, and then it is not sure. That answer is not worth keeping.
  if (report.words.some((w) => w.verdict === "slip")) try {
    sessionStorage.setItem(key, JSON.stringify(report));
  } catch {
    // A private window can refuse to keep it. The answer is still good.
  }
  return { report, live: true };
}

export async function wavOf(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`sample ${res.status}`);
  const sound = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await res.arrayBuffer());
  return encodeWav(await toEarRate(sound.getChannelData(0), sound.sampleRate));
}

export async function ask(line: { lang: string; text: string }, wav: Blob, signal?: AbortSignal): Promise<EarReport> {
  const form = new FormData();
  form.set("audio", wav, "clip.wav");
  form.set("text", line.text);
  form.set("lang", line.lang as Lang);
  form.set("ui", document.documentElement.lang === "hi" ? "hi-IN" : "en-IN"); // the language of the meanings in the answer
  const res = await fetch("/v1/ear", { method: "POST", headers: paying(), body: form, signal });
  const json = res.headers.get("content-type")?.includes("json");
  if (!res.ok) {
    type No = Partial<Omit<StreetOpen, "open">> & { code?: string };
    const why = json ? ((await res.json().catch(() => null)) as (No & { error?: string | No }) | null) : null;
    const no: No = { ...(typeof why?.error === "object" ? why.error : { code: why?.error }), ...why };
    // The limit of today, or of all days: nothing is broken, and the visitor did nothing wrong.
    const rest = no.reason === "closed" || no.reason === "used_up" || no.code === "budget";
    throw new EarError(res.status, no.reason ?? no.code ?? "", rest ? { open: false, reason: no.reason, full: no.full, retryAfter: no.retryAfter } : null);
  }
  if (!json) throw new EarError(res.status, "");
  const report = (await res.json()) as EarReport;
  if (!Array.isArray(report.words) || !report.words.length) throw new Error("ear: no words");
  return report;
}

/** Is there live voice now? It costs nothing. No answer counts as yes: then the ear itself says it. */
export const openNow = (): Promise<StreetOpen> =>
  fetch("/v1/open", { headers: paying() }).then((r) => (r.ok && r.headers.get("content-type")?.includes("json") ? (r.json() as Promise<StreetOpen>) : { open: true })).catch(() => ({ open: true }));
