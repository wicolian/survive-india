import { useSyncExternalStore } from "react";

/** A few pages sit beside the game. They have a hash, so a link can point at them and "back" works. */
const PAGES = ["ear", "sounds", "sign", "say", "call", "manju", "gentle", "talk"] as const;
export type Page = "play" | (typeof PAGES)[number];

/** "#gentle/doi-IN": the page, and the one thing on it. */
const parts = () => location.hash.slice(1).split("/");
const read = (): Page => PAGES.find((p) => p === parts()[0]) ?? "play";

const watch = (w: () => void) => {
  addEventListener("popstate", w);
  addEventListener("hashchange", w);
  return () => {
    removeEventListener("popstate", w);
    removeEventListener("hashchange", w);
  };
};
const moved = () => dispatchEvent(new PopStateEvent("popstate"));

export const usePage = () => useSyncExternalStore(watch, read);
export const usePart = () => useSyncExternalStore(watch, () => parts()[1] ?? "");

export function openPage(page: Exclude<Page, "play">, part?: string) {
  history.pushState({ page }, "", `#${page}${part ? `/${part}` : ""}`);
  moved();
}

/** The same step in the history, for a page that takes the place of this one. */
export function swapPage(page: Exclude<Page, "play">, part?: string) {
  history.replaceState(history.state, "", `#${page}${part ? `/${part}` : ""}`);
  moved();
}

/** To the game at once, from any depth. */
export function toGame() {
  history.replaceState(null, "", location.pathname + location.search);
  moved();
}

/** Back to the game. A person who came by a direct link has nothing behind them. */
export function closePage() {
  if (history.state?.page) history.back();
  else toGame();
}
