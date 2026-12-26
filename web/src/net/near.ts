import { hasOwnKey } from "../own-key";

/**
 * The way that a voice takes to our server. The front door is this site itself, and the default. From some cities a post through it
 * goes round the world, so this page times one tiny post each way, and sends the voice straight when that is clearly faster.
 * The server says where "straight" is and gives a pass that says who pays: see `crates/edge/src/near.rs`.
 */

/** The posts that may go straight. All go to one address, `/v1/near`, so the browser asks for permission only once. */
const VOICE = new Set(["/v1/ear", "/v1/say", "/v1/talk", "/v1/talk/turn", "/v1/call", "/v1/phrases", "/api/start", "/api/turn", "/api/drill", "/api/carry-on"]);
const NEAR = "/v1/near";
/** The header on each answer of our server. */
const OURS = "x-survive";
/** Milliseconds. Straight must win by this much. */
const CLEARLY = 100;
/** A tiny post by the front door that takes longer than this is worth a look at the other way. */
const SLOW = 300;
const PATIENCE = 4000;
/** A tiny post that takes so long says that the way is shut. The voice does not wait for it. */
const HANGS = 1500;
/** A new pass is fetched when the old one is good for less than this. */
const RENEW = 5 * 60_000;
const KEPT = "street.way";

interface Straight {
  url: string;
  pass: string;
  until: number;
}

let door: string | null = null;
let straight: Straight | null = null;
/** For the rest of this visit, also on the next page. */
let shut = false;
let refused = 0;
let hangs = false;
let asking = false;

function giveUp() {
  shut = true;
  straight = null;
  try {
    sessionStorage.setItem(KEPT, "front");
  } catch { /* A private window. Then the next page tries once more. */ }
}

/** The tiny post. The headers are those of a voice, so that the browser has asked for them before the player speaks. */
async function hello(to: string, pass?: string): Promise<string | null> {
  const headers = pass === undefined ? undefined : { "x-way": pass, "x-for": "" };
  const res = await fetch(to + NEAR, { method: "POST", headers, signal: AbortSignal.timeout(PATIENCE) });
  if (res.status === 401 && res.headers.has(OURS)) return null;
  if (!res.ok) throw new Error(`near ${res.status}`);
  return ((await res.json()) as { here: string }).here;
}

async function askTheDoor(here?: string): Promise<{ straight: string | null; pass?: string; seconds?: number }> {
  const res = await fetch(`${door}/v1/way${here ? `?here=${encodeURIComponent(here)}` : ""}`, { signal: AbortSignal.timeout(PATIENCE) });
  if (!res.ok) throw new Error(`way ${res.status}`);
  return res.json();
}

/** The front door knows who the visitor is, and the ticket `here` says for which address the pass is. */
async function renew(url: string, here: string) {
  if (asking) return;
  asking = true;
  try {
    const { pass, seconds } = await askTheDoor(here);
    if (pass && !shut) straight = { url, pass, until: Date.now() + (seconds ?? 0) * 1000 };
  } finally {
    asking = false;
  }
}

const timed = async (work: () => Promise<string | null>) => {
  const from = performance.now(), here = await work();
  return { here, ms: performance.now() - from };
};

/** `front`: how long a tiny post by the front door just took, when we know. */
async function choose(front?: number) {
  const { straight: url } = await askTheDoor();
  if (!url) return;
  let there;
  try {
    await hello(url, "");
    there = await timed(() => hello(url, ""));
  } catch {
    // This network does not let us through.
    return giveUp();
  }
  front ??= (await timed(() => hello(door!))).ms;
  if (there.here && front - there.ms >= CLEARLY) await renew(url, there.here);
}

/** Call it once for a page that can send a voice. `base` is the address of the server, "" for this site. It waits for a quiet moment. */
export function openWay(base = "") {
  if (door !== null) return;
  door = base;
  try {
    shut = sessionStorage.getItem(KEPT) === "front";
  } catch { /* A private window. */ }
  if (shut) return;
  const start = () => void choose().catch(() => { /* The front door it is. */ });
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 5000 });
  else setTimeout(start, 1500);
}

/** The microphone opens: open the way that the clip will take, and wake the server behind it. It costs nothing. */
export function warmWay() {
  if (door === null || hasOwnKey()) return;
  const way = straight;
  // The front door can be fast when the page opens and slow a minute later, when its own connection to our server has closed. So each
  // time the microphone opens is a new chance for the other way.
  if (!way) return void timed(() => hello(door!)).then(({ ms }) => (ms >= SLOW && !shut && !straight ? choose(ms) : undefined)).catch(() => {});
  const late = setTimeout(() => (hangs = true), HANGS);
  void hello(way.url, way.pass)
    .then(async (here) => {
      hangs = false;
      if (here === null) return refuse(way);
      if (way.until - Date.now() < RENEW) await renew(way.url, here).catch(() => {});
    }, giveUp)
    .finally(() => clearTimeout(late));
}

/** The pass is too old, or the phone has another address now. A second time it is not worth it. */
function refuse(way: Straight) {
  straight = null;
  if (++refused > 1) return giveUp();
  void hello(way.url, "").then((here) => (here ? renew(way.url, here) : undefined)).catch(() => {});
}

/** `fetch` for every request to our server. A voice takes the faster way. */
export async function send(base: string, path: string, init: RequestInit): Promise<Response> {
  const front = () => fetch(base + path, init);
  const way = straight;
  // A key of the visitor's own goes only to this site.
  if (init.method !== "POST" || !VOICE.has(path) || !way || hangs || way.until < Date.now() || base !== door || hasOwnKey()) return front();
  // If the answer gets lost, nobody here knows if the server did the work. So the request has a number, and the server never does
  // the paid work of one number twice.
  if (init.body instanceof FormData) init.body.set("request", [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join(""));
  const headers = new Headers(init.headers);
  headers.set("x-way", way.pass);
  headers.set("x-for", path);
  let res: Response;
  try {
    res = await fetch(way.url + NEAR, { ...init, headers });
  } catch (e) {
    const left = init.signal?.aborted;
    // The player went on to something else: that says nothing about the way.
    if (!left || (init.signal!.reason as Error | undefined)?.name === "TimeoutError") giveUp();
    if (left) throw e;
    return front();
  }
  // Somebody on the way answered, and not our server.
  if (!res.headers.has(OURS)) {
    giveUp();
    return front();
  }
  if (res.status === 401) {
    refuse(way);
    return front();
  }
  return res;
}
