// The account API for our pages. The routes are in crates/account/README.md.
//
//   const me = await account.me();                    // who is here? No prompt.
//   await account.addPlay({ id: newPlayId(), ... });  // works for a guest too, and makes one when nobody is here
//   await account.save();                             // "Save my progress": the passkey prompt, then an account
//   await account.signIn();                           // on another device
//
// Call save(), signIn() and proved() from a tap or a key press: browsers want one before they show the prompt.

import type { Lang, Line } from "../../contract";
import { forgetTakes, moveTakes } from "../../takes/box";
import { AccountError } from "./error";
import { create, forgetPasskey, get, type CreateOptions, type GetOptions } from "./passkey";
import type { ApiKey, Me, Note, Play, Progress, Reason, Slip, SlipWord, Usage } from "./types";

export { AccountError } from "./error";
export { passkeysWork } from "./passkey";
export type * from "./types";

type Account = Extract<Me, { who: "account" }>;
export type SlipKey = Pick<Slip, "lang" | "meant" | "heard">;
type SlipList = { v: 1; slips: SlipWord[] };

/** After this a call counts as "offline", so no screen waits for ever. */
const LATE_MS = 20_000;

async function call<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(`/v1/${path}`, {
      method,
      credentials: "same-origin",
      signal: AbortSignal.timeout(LATE_MS),
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AccountError("offline", "We cannot reach the server. Check your connection.");
  }
  const json = await answer.json().catch(() => null);
  if (answer.ok && json) return json as T;
  const refusal = json as { error?: Reason; message?: string; retryAfter?: number; detail?: string } | null;
  throw new AccountError(refusal?.error ?? "server", refusal?.message ?? "Something broke on our side. Try again.", refusal ?? {});
}

/** Runs a call that needs a player, and makes a guest first when nobody is here. */
async function asPlayer<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (!(e instanceof AccountError) || e.reason !== "session") throw e;
    await account.guest();
    return work();
  }
}

export function newPlayId(): string {
  return crypto.randomUUID();
}

export const account = {
  me: () => call<Me>("GET", "account"),
  guest: () => call<Me>("POST", "account/guest"),
  rename: (name: string | null) => call<Me>("PATCH", "account", { name }),

  /** Makes a passkey on this device. A guest becomes an account with everything they did. An account gets one more passkey. */
  async save(): Promise<Account> {
    const { publicKey } = await asPlayer(() => call<{ publicKey: CreateOptions }>("POST", "account/passkeys/begin"));
    const answer = await create(publicKey);
    try {
      return await call<Account>("POST", "account/passkeys/finish", answer);
    } catch (e) {
      // The device keeps a passkey that the server refused. When the refusal is certain, the device can drop it.
      const open = e instanceof AccountError && (e.reason === "offline" || e.reason === "server");
      if (!open) await forgetPasskey(publicKey.rp.id, answer.id);
      throw e;
    }
  },

  /** `again`: the person who is signed in proves it once more. No other account can answer. */
  async signIn(o: { again?: boolean; signal?: AbortSignal } = {}): Promise<Account> {
    const { publicKey } = await call<{ publicKey: GetOptions }>("POST", "account/signin/begin", { again: o.again ?? false });
    const answer = await get(publicKey, o.signal);
    try {
      const me = await call<Account>("POST", "account/signin/finish", answer);
      if (me.merged) await moveTakes(me.since);
      return me;
    } catch (e) {
      if (e instanceof AccountError && e.reason === "unknown_passkey") await forgetPasskey(publicKey.rpId, answer.id);
      throw e;
    }
  },

  /** For save(), remove(), removePasskey(), exportData(), makeKey() and revokeAllKeys(): when the server wants a fresh sign-in, asks for it and tries again. */
  async proved<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (!(e instanceof AccountError) || e.reason !== "fresh") throw e;
      await account.signIn({ again: true });
      return work();
    }
  },

  /** A guest who signs out is deleted, because nobody could open it again. Say so before. */
  async signOut(o: { everywhere?: boolean } = {}) {
    const me = await call<Me>("POST", "account/signout", { everywhere: o.everywhere ?? false });
    await forgetTakes();
    return me;
  },
  removePasskey: (id: string) => call<Me>("DELETE", `account/passkeys/${encodeURIComponent(id)}`),
  /** Deletes the player, everything they did, and all keys. */
  async remove() {
    const me = await call<Me>("DELETE", "account");
    await forgetTakes();
    return me;
  },
  /** Everything that we hold about this player. An account needs a fresh sign-in, so it is a call and not a link. */
  exportData: () => call<Record<string, unknown>>("GET", "account/export"),

  /** "Did something feel wrong?" It needs no player, and the server does not keep who wrote it. */
  note: (note: Note) => call<{ kept: true }>("POST", "account/note", note),

  progress: () => call<Progress>("GET", "account/progress"),
  addPlay: (play: Play) => asPlayer(() => call<Progress>("POST", "account/plays", play)),

  due: () => call<{ due: SlipWord[]; refreshAfter?: number }>("GET", "account/slips/due"),
  later: () => call("POST", "account/slips/later"),
  practise: ({ lang, meant, heard }: SlipKey, ui: Lang) =>
    call<SlipWord & { line?: Line }>("POST", `account/slips/practise?ui=${ui}`, { lang, meant, heard }),
  // Unlike a ride this always starts with an existing word. Never create a guest on session loss.
  practiseResult: async (o: { slips: Slip[] } | { right: Pick<Slip, "lang" | "meant">[] }) =>
    (await call<SlipList>("POST", "account/slips?all=1", o)).slips,

  /** The words to practise first come first. */
  slips: async (o: { lang?: string; limit?: number } = {}) => {
    const query = new URLSearchParams();
    if (o.lang) query.set("lang", o.lang);
    if (o.limit) query.set("limit", String(o.limit));
    return (await call<SlipList>("GET", `account/slips?${query}`)).slips;
  },
  /** At most 20 of each. Send only slips that the ear is sure of. `right`: words that the player said right just now. */
  addSlips: async (o: { slips?: Slip[]; right?: Pick<Slip, "lang" | "meant">[] }) =>
    (await asPlayer(() => call<SlipList>("POST", "account/slips", o))).slips,
  forgetSlip: async ({ lang, meant, heard }: Pick<Slip, "lang" | "meant" | "heard">) =>
    (await call<SlipList>("POST", "account/slips/forget", { lang, meant, heard })).slips,

  keys: async () => (await call<{ keys: ApiKey[] }>("GET", "keys")).keys,
  /** `secret` is the key itself. It comes this one time. */
  makeKey: (name: string, capRupees?: number) => call<{ key: ApiKey; secret: string }>("POST", "keys", { name, capRupees }),
  revokeKey: async (id: string) => (await call<{ keys: ApiKey[] }>("DELETE", `keys/${encodeURIComponent(id)}`)).keys,
  /** A key works on its own: no sign-out and no removed passkey stops it. This stops all of them at once. */
  revokeAllKeys: async () => (await call<{ keys: ApiKey[] }>("DELETE", "keys")).keys,
  usage: (days = 30) => call<Usage>("GET", `usage?days=${days}`),
};
