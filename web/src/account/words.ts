// What the account screens say. One place for each failure, so a person always reads what to do next.
import { AccountError } from "./api";

export type Doing = "save" | "signIn" | "key" | "revoke" | "remove" | "export" | "load";

export interface Trouble {
  /** "calm": nothing went wrong, the person stopped. Nothing red. */
  tone: "calm" | "bad";
  text: string;
  reason: string;
  /** The other door: this person has an account already, or has none. */
  door?: "signIn" | "save";
}

const wait = (seconds = 60) => (seconds < 90 ? "a minute" : seconds < 3600 ? `${Math.ceil(seconds / 60)} minutes` : "an hour");

const STOPPED: Record<Doing, string> = {
  save: "Nothing was saved yet. Try again when you are ready.",
  signIn: "You are not signed in yet. Try again when you are ready.",
  key: "No key was made. Try again when you are ready.",
  revoke: "Your keys still work. Nothing was revoked.",
  remove: "Nothing was deleted.",
  export: "Nothing was downloaded. Try again when you are ready.",
  load: "Try again when you are ready.",
};

export function trouble(e: unknown, doing: Doing): Trouble {
  const { reason, retryAfter } = e instanceof AccountError ? e : { reason: "server" as const, retryAfter: undefined };
  return { ...say(reason, retryAfter, doing), reason };
}

function say(reason: AccountError["reason"], retryAfter: number | undefined, doing: Doing): Omit<Trouble, "reason"> {
  switch (reason) {
    case "cancelled":
      return { tone: "calm", text: STOPPED[doing], door: doing === "signIn" ? "save" : undefined };
    case "already":
      return { tone: "calm", text: "This device can open an account already. Sign in, and we add these rides to it.", door: "signIn" };
    case "unsupported":
      return { tone: "bad", text: "This browser cannot use Face ID or a screen lock. Open this site in Safari or Chrome on your phone." };
    case "offline":
      return { tone: "bad", text: "We cannot reach the server. Check your connection, then try again." };
    case "limit":
      return { tone: "bad", text: `Too many tries. Wait ${wait(retryAfter)}, then try again.` };
    case "expired":
    case "challenge":
      return { tone: "bad", text: "That took too long. Try again." };
    case "unknown_passkey":
      return { tone: "bad", text: "The account of this sign-in was deleted. You can start a new one.", door: "save" };
    case "passkey":
    case "cloned":
    case "origin":
      return { tone: "bad", text: "We could not check this sign-in. Try again, or use another of your devices." };
    case "session":
      return { tone: "bad", text: "You were signed out. Sign in again.", door: "signIn" };
    case "full":
      return { tone: "bad", text: doing === "key" ? "You have 5 keys, and that is the limit. Revoke one first." : "You have 10 ways to sign in, and that is the limit. Remove one first." };
    case "input":
      return { tone: "bad", text: doing === "key" ? "Give the key a name of 1 to 40 letters, and a limit that is not more than your daily limit." : "Something was missing in that request. Load the page again." };
    default:
      return { tone: "bad", text: "Something broke on our side. Try again in a minute." };
  }
}

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

/** "today", "yesterday" or "21 December", for a time in milliseconds. */
export function when(ms: number, now = Date.now()): string {
  if (stamp.format(ms) === stamp.format(now)) return "today";
  if (stamp.format(ms) === stamp.format(now - 86_400_000)) return "yesterday";
  return day.format(ms);
}

/** The same inside a sentence: "on 21 December". */
export const onDay = (ms: number) => when(ms).replace(/^\d/, "on $&");

/** "21 December" for a day such as "2026-12-21". */
export const dayName = (iso: string) => day.format(new Date(`${iso}T12:00:00+05:30`));

export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const rupees = (n: number) => `₹${n.toFixed(2).replace(/\.00$/, "")}`;

const languages = new Intl.DisplayNames("en", { type: "language" });
export const languageName = (lang: string) => languages.of(lang.slice(0, 2) === "od" ? "or" : lang.slice(0, 2)) ?? lang;
export const htmlLangOf = (lang: string) => (lang.startsWith("od") ? "or" : lang.slice(0, 2));
