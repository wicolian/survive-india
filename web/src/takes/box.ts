import type { Lang } from "../contract";

/** The recordings that a player chose to keep, in the database of this browser. Nothing here goes into a request or a log.
 *  A browser can have no database, or a full one, or refuse it in a private window: then every call here rejects, and the
 *  callers go on as if nothing was kept. */

export interface Take {
  /** A WAV of the one word. */
  wav: ArrayBuffer;
  at: number;
}

/** One word: the first try that slipped, and the last one that was right on a later day. */
export interface Kept {
  /** The player. See `Player` in takes.ts. */
  who: number;
  lang: Lang;
  meant: string;
  meantRoman: string;
  meantMeaning?: string;
  heard: string;
  heardRoman: string;
  heardMeaning?: string;
  missed: Take;
  right?: Take;
}

/** What the player said to the question. */
export interface Answer {
  who: number;
  keep: boolean;
  /** Do not ask before this day. See `dayOf`. */
  askFrom: number;
}

export interface Box {
  read(): Promise<{ words: Kept[]; answer: Answer | null }>;
  put(word: Kept): Promise<void>;
  drop(words: Pick<Kept, "who" | "lang" | "meant">[]): Promise<void>;
  answer(a: Answer): Promise<void>;
  /** Everything goes: the recordings and the answer. */
  clear(): Promise<void>;
}

/** Some browsers never answer when the storage is broken. */
const LATE_MS = 3000;
const WORDS = "words";
const ANSWER = "answer";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error("late")), LATE_MS);
    const ask = indexedDB.open("street.takes", 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore(WORDS, { keyPath: ["who", "lang", "meant"] });
      ask.result.createObjectStore(ANSWER);
    };
    ask.onsuccess = () => (clearTimeout(late), ok(ask.result));
    ask.onerror = () => (clearTimeout(late), no(ask.error));
  });
}

/** Done means that the browser has written it, not only that it took the order. */
async function run<T = void>(how: IDBTransactionMode, work: (words: IDBObjectStore, answer: IDBObjectStore) => (() => T) | void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const all = db.transaction([WORDS, ANSWER], how);
      const result = work(all.objectStore(WORDS), all.objectStore(ANSWER));
      all.oncomplete = () => ok(result?.() as T);
      all.onabort = all.onerror = () => no(all.error);
    });
  } finally {
    db.close();
  }
}

export const box: Box = {
  read: () =>
    run("readonly", (words, answer) => {
      const [w, a] = [words.getAll(), answer.get(0)];
      return () => ({ words: w.result as Kept[], answer: (a.result as Answer | undefined) ?? null });
    }),
  put: (word) => run("readwrite", (words) => void words.put(word)),
  drop: (gone) => run("readwrite", (words) => gone.forEach((k) => words.delete([k.who, k.lang, k.meant]))),
  answer: (a) => run("readwrite", (_, answer) => void answer.put(a, 0)),
  clear: () => run("readwrite", (words, answer) => (words.clear(), void answer.clear())),
};

/** After a sign-out or a delete. */
export const forgetTakes = (from: Box = box): Promise<void> => from.clear().catch(() => {});

/** The rides of a guest went into an account, so the recordings go with them. */
export async function moveTakes(who: number, from: Box = box): Promise<void> {
  try {
    const { words, answer } = await from.read();
    if (!answer || answer.who === who) return;
    const mine = words.filter((w) => w.who === answer.who);
    for (const word of mine) await from.put({ ...word, who });
    await from.drop(words.filter((w) => w.who !== who));
    await from.answer({ ...answer, who });
  } catch {
    // Then the next look finds recordings of another player, and drops them.
  }
}
