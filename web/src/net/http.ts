import type { AdviceError, CallOut, DrillOut, EarReport, HeardLanguage, OwnPart, OwnResult, OwnTurn, PhraseHeard, ReviewOut, SarvamReceipt, SayOut, SceneInfo, StreetError, StreetOpen, StreetPart, TurnOut } from "../contract";
import { askForKey, paying } from "../own-key";
import { send } from "./near";
import { NetError, type Failure, type Transport } from "./transport";

const BY_STATUS: Record<number, Failure> = { 400: "input", 410: "gone", 429: "budget", 503: "busy" };
const KNOWN = new Set<string>(["busy", "budget", "audio", "input", "gone", "server", "photo", "words", "unclear", "sarvam_key", "sarvam_wallet"]);
const LATE_MS = 40_000;
/** The longest quiet time between two parts of a photo. A full menu is quiet for 20 s. */
const PHOTO_MS = 45_000;

function failed(body: Partial<Omit<AdviceError, "reason">> | null, status: number): NetError {
  const failure = body?.error && KNOWN.has(body.error) ? body.error : (BY_STATUS[status] ?? "server");
  // Only the visitor can repair an own key, on every page in the same way.
  if (failure === "sarvam_key" || failure === "sarvam_wallet") askForKey(failure);
  return new NetError(failure, body?.message, body?.retryAfter, body?.seen, body?.full, body?.advice);
}

export function httpTransport(base = ""): Transport {
  async function call(path: string, init: RequestInit = {}, signal?: AbortSignal, limit = LATE_MS): Promise<Response> {
    // One controller for both reasons to stop. AbortSignal.any is missing on phones from before 2024.
    const stop = new AbortController();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop.abort(new DOMException("late", "TimeoutError"));
    }, limit);
    const cancel = () => stop.abort();
    signal?.addEventListener("abort", cancel);
    let res: Response;
    try {
      const headers = init.method === "POST" || path === "/v1/open" ? paying(init.headers) : init.headers;
      res = await send(base, path, { ...init, headers, signal: stop.signal });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new NetError(late ? "late" : "offline");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
    if (res.ok) return res;
    throw failed(await res.json().catch(() => null), res.status);
  }

  /** The lines of an answer, one JSON object each, as they come. */
  async function* lines<T>(res: Response, quiet: number, signal?: AbortSignal): AsyncGenerator<T> {
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    const cancel = () => void reader.cancel().catch(() => {});
    signal?.addEventListener("abort", cancel);
    try {
      for (let rest = ""; ; ) {
        let timer = 0;
        const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new NetError("late")), quiet) as unknown as number));
        const { done, value } = await Promise.race([reader.read(), late]).finally(() => clearTimeout(timer));
        const parts = (rest + (value ?? "")).split("\n");
        rest = done ? "" : parts.pop()!;
        for (const line of parts) if (line.trim()) yield JSON.parse(line) as T;
        if (done) return;
      }
    } catch (e) {
      throw e instanceof NetError || signal?.aborted ? e : new NetError("offline");
    } finally {
      signal?.removeEventListener("abort", cancel);
      cancel();
    }
  }

  const json = async <T>(path: string, init?: RequestInit, signal?: AbortSignal, limit?: number) =>
    (await call(path, init, signal, limit)).json() as Promise<T>;

  const form = (fields: Record<string, string | number | Blob | undefined>): RequestInit => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      if (v instanceof Blob) body.append(k, v, `${k}.wav`);
      else if (v !== undefined) body.append(k, String(v));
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
    carryOn: (a, signal) =>
      json<TurnOut>(
        "/api/carry-on",
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) },
        signal,
      ),
    means: (a) => json("/api/means", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }),
    receipt: (session) => json<SarvamReceipt>(`/api/receipt?session=${session}`),
    voice: async (a) => (await call("/api/voice", form({ ...a, consent: "yes" }))).blob(),
    async street({ photo, lang, player }, signal, onPart) {
      const headers = { "content-type": photo.type, accept: "application/x-ndjson" };
      const res = await call(`/v1/street?lang=${lang}&player=${player}`, { method: "POST", headers, body: photo }, signal, PHOTO_MS);
      for await (const part of lines<StreetPart | StreetError>(res, PHOTO_MS, signal)) {
        // The first parts are gone already, so an error comes with status 200.
        if ("error" in part) throw failed(part, 200);
        if ("lesson" in part) return part.lesson;
        onPart?.("items" in part ? part.items : part.glance.map((l) => ({ ...l, meaning: "", sure: true })));
      }
      throw new NetError("offline");
    },
    say: (a, signal) => json<SayOut>("/v1/say", form(a), signal),
    call: (a, signal) => json<CallOut>("/v1/call", form(a), signal),
    review: (a) =>
      json<ReviewOut>("/v1/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }),
    async plan(a, signal, onPart) {
      const res = await call("/v1/talk", form(a), signal);
      for await (const part of lines<OwnPart | StreetError>(res, LATE_MS, signal)) {
        if ("error" in part) throw failed(part, 200);
        onPart?.(part);
        if ("talk" in part) return part.talk;
        if ("no" in part) return part;
      }
      throw new NetError("offline");
    },
    choose: (a, signal) => json<OwnResult>("/v1/talk/turn", form(a), signal),
    own: (a, signal) => json<OwnTurn>("/v1/talk/turn", form(a), signal),
    ear: (a, signal) => json<EarReport>("/v1/ear", form(a), signal),
    phrases: () => json<HeardLanguage[]>("/v1/phrases"),
    phrase: (a, signal) => json<PhraseHeard>("/v1/phrases", form(a), signal),
  };
}
