import type { Lang } from "../contract";

/** What went to the account of the player, and what did not. The game never waits for it. A write that fails is put aside,
 *  goes again with the next one, or when the player asks for it, and it never stops the others. */

type Word = { lang: Lang; meant: string };
/** `kept`: the account has it, and asks for it on another day. */
export type How = "kept" | "failed";
interface Write {
  send: () => Promise<unknown>;
  words: Word[];
}

/** After this many rights in a row the account does not ask for a word again. The same number is in progress.rs. */
export const ENOUGH = 3;
const key = ({ lang, meant }: Word) => `${lang} ${meant}`;

export function createSaves() {
  let words: Readonly<Record<string, How | undefined>> = {};
  let queue: Write[] = [];
  let aside: Write[] = [];
  let busy = false;
  let running = Promise.resolve();
  const watchers = new Set<() => void>();
  const show = (next: typeof words) => {
    words = next;
    for (const w of watchers) w();
  };

  /** The account answers with its list. A word that is done there does not come back, and a word that is not in the list was
   *  not confirmed, so nothing is promised for either. Nothing failed, so there is nothing to send again. */
  function howOf(word: Word, answer: unknown): How | undefined {
    if (!Array.isArray(answer)) return "kept";
    const mine = (answer as (Word & { right?: number })[]).find((w) => key(w) === key(word));
    return mine && (mine.right ?? 0) < ENOUGH ? "kept" : undefined;
  }

  async function run(): Promise<void> {
    if (busy) return;
    busy = true;
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { send, words: told } = next;
      try {
        const answer = await send();
        // A word with another write that failed is not safe yet.
        const safe = told.filter((w) => !aside.some((a) => a.words.some((x) => key(x) === key(w))));
        if (safe.length) show({ ...words, ...Object.fromEntries(safe.map((w) => [key(w), howOf(w, answer)])) });
      } catch {
        aside.push(next);
        if (told.length) show({ ...words, ...Object.fromEntries(told.map((w) => [key(w), "failed"])) });
      }
    }
    busy = false;
  }

  function again(...more: Write[]) {
    queue = [...aside, ...queue, ...more];
    aside = [];
    if (!busy) running = run();
    return running;
  }

  return {
    write: (send: Write["send"], told: Word[] = []) => void again({ send, words: told }),
    retry: () => again(),
    /** The end of a ride shows only its own words. What failed still goes with the next write. */
    newRide: () => show({}),
    /** All writes had their answer, a good one or a bad one. */
    idle: () => running,
    how: (word: Word) => words[key(word)],
    get: () => words,
    watch(w: () => void) {
      watchers.add(w);
      return () => void watchers.delete(w);
    },
  };
}

export type Saves = ReturnType<typeof createSaves>;
/** The one of the game on this page. */
export const saves = createSaves();
