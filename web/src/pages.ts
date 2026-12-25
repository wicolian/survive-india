import { useSyncExternalStore } from "react";

/** A few pages sit beside the game. They have a hash, so a link can point at them and "back" works. */
export type Page = "play" | "ear" | "sounds" | "sign" | "say" | "call";

const read = (): Page => ((["ear", "sounds", "sign", "say", "call"] as const).find((p) => location.hash === `#${p}`) ?? "play");

const watch = (w: () => void) => {
  addEventListener("popstate", w);
  addEventListener("hashchange", w);
  return () => {
    removeEventListener("popstate", w);
    removeEventListener("hashchange", w);
  };
};

export const usePage = () => useSyncExternalStore(watch, read);

export function openPage(page: Exclude<Page, "play">) {
  history.pushState({ page }, "", `#${page}`);
  dispatchEvent(new PopStateEvent("popstate"));
}

/** Back to the game. A person who came by a direct link has nothing behind them. */
export function closePage() {
  if (history.state?.page) history.back();
  else {
    history.replaceState(null, "", location.pathname + location.search);
    dispatchEvent(new PopStateEvent("popstate"));
  }
}
