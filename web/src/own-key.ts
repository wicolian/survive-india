/**
 * The visitor's own key of Sarvam. It stays in this browser: until the tab closes, or longer with "remember". It is a header of
 * the requests that cost money, and of no other request.
 */
const NAME = "own-sarvam-key";
export type KeyTrouble = "sarvam_key" | "sarvam_wallet";

let inMemory: string | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());

function read(): string | null {
  try {
    return sessionStorage.getItem(NAME) ?? localStorage.getItem(NAME) ?? inMemory;
  } catch {
    return inMemory;
  }
}
/** A private window can refuse to keep it. Then this page has it until it closes. */
function write(key: string | null, remember: boolean) {
  inMemory = key;
  try {
    sessionStorage.removeItem(NAME);
    localStorage.removeItem(NAME);
    if (key) (remember ? localStorage : sessionStorage).setItem(NAME, key);
  } catch { /* It stays in memory. */ }
  tell();
}

export const hasOwnKey = () => read() !== null;
export const dropOwnKey = () => write(null, false);
export const watchKey = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** The headers of a request that costs money. */
export function paying(headers?: HeadersInit): Record<string, string> {
  const key = read();
  return { ...Object.fromEntries(new Headers(headers)), ...(key ? { "x-sarvam-key": key } : {}) };
}

/** Asks Sarvam if it knows this key, and keeps it if it does. The question costs nothing. */
export async function tryKey(key: string, remember: boolean): Promise<KeyTrouble | "busy" | null> {
  const res = await fetch("/v1/sarvam-key", { method: "POST", headers: { "x-sarvam-key": key }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (res?.ok) return write(key, remember), null;
  const error = ((await res?.json().catch(() => null)) as { error?: string } | null)?.error;
  return error === "sarvam_key" || error === "sarvam_wallet" ? error : "busy";
}

/** The sheet with the question. `why`: Sarvam refused the key that we have, or the money of this site is used up. */
export type Why = KeyTrouble | "closed" | null;
let sheet: { why: Why } | null = null;
export const keySheet = () => sheet;
export const askForKey = (why: Why = null) => {
  sheet = { why };
  tell();
};
export const closeKeySheet = () => {
  sheet = null;
  tell();
};
