/** The server of the rematch. A code or a secret goes in a header, never in an address. */

export interface Ear {
  /** "ok", "slip" or "unsure", or "none" when it could not use the recording. */
  verdict: string;
  roman?: string | null;
  /** "alone": only the word cut out alone sounded like that. Then it is a question, and no slip. */
  proof?: string | null;
}
export interface Moment {
  id: string;
  round: "before" | "after" | "next_day";
  word: "village" | "stool";
  roman: string;
  en: string;
  /** null: the ear did not check it yet. */
  ear: Ear | null;
}
export interface State {
  step: "before" | "coach" | "after" | "wait" | "next_day" | "done";
  /** The place in the round, from 0, while there is a line to say. */
  n?: number;
  of?: number;
  line?: { id: string; roman: string; en: string; audio: string };
  opensAt?: number;
  clips?: Moment[];
}
export type Says = "meant" | "near" | "neither" | "unsure";
export interface Item { id: string; word: "village" | "stool"; cut: [number, number] | null }
export interface Judging { done: number; of: number; item: Item | null }

/** "closed": the code or the link is not known. "full": 12 people took part. "later": try again. */
export class Refused extends Error {
  constructor(readonly why: "closed" | "full" | "later" | "input") {
    super(why);
  }
}

async function send(who: string, method: string, path: string, body?: unknown): Promise<Response> {
  const init: RequestInit = { method, headers: { "x-rematch": who }, cache: "no-store", signal: timeout(25_000) };
  if (body instanceof Blob) init.body = body;
  else if (body !== undefined) init.body = JSON.stringify(body);
  let res: Response;
  try {
    res = await fetch(`/v1/rematch/${path}`, init);
  } catch {
    throw new Refused("later");
  }
  if (res.ok) return res;
  const why = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
  throw new Refused(res.status === 404 ? "closed" : why === "full" ? "full" : why === "input" ? "input" : "later");
}

/** AbortSignal.timeout is missing on older phones. */
function timeout(ms: number): AbortSignal {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
}

export const ask = async <T>(who: string, method: string, path: string, body?: unknown): Promise<T> => (await send(who, method, path, body)).json() as Promise<T>;
export const sound = async (who: string, path: string): Promise<Blob> => (await send(who, "GET", path)).blob();

/** For a send that must not get lost: the phone can change the network in the middle of it. */
export async function askTwice<T>(who: string, method: string, path: string, body?: unknown): Promise<T> {
  for (let left = 2; ; left--) {
    try {
      return await ask<T>(who, method, path, body);
    } catch (e) {
      if (!left || !(e instanceof Refused) || e.why !== "later") throw e;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
}

/** What this browser remembers. In a private window it forgets, and the private link still works. */
export const memory = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`rematch.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(`rematch.${key}`);
      else localStorage.setItem(`rematch.${key}`, value);
    } catch {
      // Nothing to do.
    }
  },
};

export const hash = (key: string) => new URLSearchParams(location.hash.slice(1)).get(key) ?? "";
export const linkOf = (path: string) => new URL(path, location.origin).href;
