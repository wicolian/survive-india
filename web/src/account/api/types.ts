// The shapes of the account API. Owner: account. The server side is crates/account, and its README explains each route.
// Times are milliseconds since 1970. Days are days in India, for example "2026-12-25".

import type { Lang, SlipKind } from "../../contract";

export interface PasskeyInfo {
  id: string;
  addedAt: number;
  usedAt: number;
  /** It is also on the person's other devices. When false, a lost device means a lost account: offer a second passkey. */
  synced: boolean;
}

export type Me =
  | { v: 1; who: "nobody" }
  | { v: 1; who: "guest"; name?: string; since: number }
  | {
      v: 1;
      who: "account";
      name?: string;
      since: number;
      passkeys: PasskeyInfo[];
      /** Until this time the server does not ask for the passkey again. */
      freshUntil?: number;
      /** Only right after a sign-in: what the guest did on this device was added to the account. */
      merged?: boolean;
    };

export interface Play {
  /** From newPlayId(). Keep it for a retry: the same id counts once. */
  id: string;
  city: string;
  scene: string;
  won: boolean;
  /** Whole rupees in the game. */
  paid?: number;
  fair?: number;
  outsider?: number;
  /** 0 to 100: how local the player sounded. */
  local?: number;
}

export interface SceneProgress {
  city: string;
  scene: string;
  plays: number;
  wins: number;
  /** The lowest price of a won play. */
  bestPaid: number | null;
  bestLocal: number | null;
  lastAt: number;
}

export interface Progress {
  v: 1;
  last: { city: string; scene: string } | null;
  plays: number;
  wins: number;
  /** `days` in a row until now. `today`: today counts already. */
  streak: { days: number; best: number; today: boolean; lastDay: string | null };
  /** The last played scene first. */
  scenes: SceneProgress[];
}

export interface Slip {
  lang: Lang;
  /** Native script. */
  meant: string;
  heard: string;
  kind?: SlipKind;
  meantRoman?: string;
  heardRoman?: string;
  meantMeaning?: string;
  heardMeaning?: string;
}

export interface SlipWord extends Slip {
  count: number;
  /** Times said right since the last slip. At 3 the word goes to the end of the list. */
  right: number;
  days?: number;
  rightAt?: number | null;
  sentences?: number;
  lastAt: number;
}

export interface ApiKey {
  id: string;
  name: string;
  /** The first characters, to tell keys apart. */
  hint: string;
  /** For one day in India. */
  capRupees: number;
  madeAt: number;
  usedAt: number | null;
  revokedAt: number | null;
}

export interface Usage {
  today: string;
  /** Today, all keys of this account. */
  spentRupees: number;
  accountCapRupees: number;
  /** The newest day first. `key` is ApiKey.id. */
  days: { day: string; key: string; calls: number; seconds: number; rupees: number }[];
}

/** From the server, and from "cancelled" on, from this browser. */
export type Reason =
  | "input" | "session" | "passkey_needed" | "fresh" | "origin" | "challenge" | "expired" | "passkey" | "unknown_passkey"
  | "cloned" | "limit" | "full" | "not_found" | "server"
  /** The person closed the prompt, or waited too long. Show nothing red: let them try again. */
  | "cancelled"
  /** This device holds a passkey of this account already. */
  | "already"
  /** This browser or this address cannot use passkeys. */
  | "unsupported"
  | "offline";

/** What felt wrong. `words` is 600 letters at most, and "other" needs them. */
export type Note = { about: "heard" | "line" | "broken" | "other"; scene?: string; ui: string; speaks: boolean; words: string };
