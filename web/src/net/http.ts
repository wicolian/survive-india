import type { AdviceError, CallOut, DrillOut, EarReport, ReviewOut, SarvamReceipt, SayOut, SceneInfo, StreetError, StreetOpen, StreetReading, TurnOut } from "../contract";
import { NetError, type Failure, type Transport } from "./transport";

const BY_STATUS: Record<number, Failure> = { 400: "input", 410: "gone", 429: "budget", 503: "busy" };
const KNOWN = new Set<string>(["busy", "budget", "audio", "input", "gone", "server", "photo", "words", "unclear"]);
const LATE_MS = 40_000;
/** A full menu can take 40 s. */
const PHOTO_MS = 75_000;

export function httpTransport(base = ""): Transport {
  async function call(path: string, init: RequestInit = {}, signal?: AbortSignal, limit = LATE_MS): Promise<Response> {
    // One controller for both reasons to stop. AbortSignal.any is missing on phones from before 2024.
    const stop = new AbortController();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop.abort();
    }, limit);
    const cancel = () => stop.abort();
    signal?.addEventListener("abort", cancel);
    let res: Response;
    try {
      res = await fetch(base + path, { ...init, signal: stop.signal });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new NetError(late ? "late" : "offline");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
    if (res.ok) return res;
    const body = (await res.json().catch(() => null)) as Partial<StreetError & AdviceError> | null;
    const failure = body?.error && KNOWN.has(body.error) ? body.error : (BY_STATUS[res.status] ?? "server");
    throw new NetError(failure, body?.message, body?.retryAfter, body?.seen, body?.full, body?.advice);
  }

  const json = async <T>(path: string, init?: RequestInit, signal?: AbortSignal, limit?: number) =>
    (await call(path, init, signal, limit)).json() as Promise<T>;

  const form = (fields: Record<string, string | Blob | undefined>): RequestInit => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      if (v instanceof Blob) body.append(k, v, `${k}.wav`);
      else if (v !== undefined) body.append(k, v);
    }
    return { method: "POST", body };
  };

  return {
    scenes: (ui) => json<SceneInfo[]>(`/api/scenes?ui=${ui}`),
    open: () => json<StreetOpen>("/v1/open"),
    start: (a) =>
      json<TurnOut>("/api/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(a),
      }),
    turn: (a, signal) => json<TurnOut>("/api/turn", form(a), signal),
    drill: (a, signal) => json<DrillOut>("/api/drill", form(a), signal),
    receipt: (session) => json<SarvamReceipt>(`/api/receipt?session=${session}`),
    voice: async (a) => (await call("/api/voice", form({ ...a, consent: "yes" }))).blob(),
    street: ({ photo, lang, player }, signal) =>
      json<StreetReading>(`/v1/street?lang=${lang}&player=${player}`, { method: "POST", headers: { "content-type": photo.type }, body: photo }, signal, PHOTO_MS),
    say: (a, signal) => json<SayOut>("/v1/say", form(a), signal),
    call: (a, signal) => json<CallOut>("/v1/call", form(a), signal),
    review: (a) =>
      json<ReviewOut>("/v1/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }),
    ear: (a, signal) => json<EarReport>("/v1/ear", form(a), signal),
  };
}
