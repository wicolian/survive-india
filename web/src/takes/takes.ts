import { cutWav, PAD } from "../audio/wav";
import type { EarWord, Lang } from "../contract";
import type { Clip } from "../audio/recorder";
import type { Answer, Box, Kept } from "./box";

/** The voice of a player from the day that a word slipped, next to the day that it was right. Kept only after a yes, only
 *  on this device, and only for the player who said it. */

/** Each word is gone this long after its first try. */
export const KEEP_DAYS = 30;
/** After this many words the oldest one goes. With 5 seconds for each try, that is under 10 MB. */
export const MOST_WORDS = 30;
const MOST_SECONDS = 5;
const NO_DAYS = 7;

const DAY = 86_400_000;
/** Days in India, like the days of the account. */
export const dayOf = (ms: number) => Math.floor((ms + 5.5 * 3_600_000) / DAY);

type Piece = { clip: Clip; span?: [start: number, end: number] | undefined };
type Word = { lang: Lang; meant: string };
export interface Missed {
  word: EarWord;
  lang: Lang;
  before: Piece;
}

/** What the end of the ride shows about the recording of one word. */
export type Shown = { word: string; how: "ask" | "kept" | "failed" } | null;

/** Everything that is kept for this player. */
export interface Mine {
  keep: boolean;
  words: Kept[];
}

/** `who` says which player is here: the time when the player was made. Null: nobody. It rejects when nobody can tell. */
export function createTakes({ box, who, now = Date.now }: { box: Box; who: () => Promise<number | null>; now?: () => number }) {
  let shown: Shown = null;
  /** The words of this ride: asked about, or kept. */
  let ride: Kept[] = [];
  const watchers = new Set<() => void>();
  const show = (next: Shown) => {
    shown = next;
    for (const w of watchers) w();
  };
  /** One step at a time. A step that fails counts as "nothing is kept". */
  let last: Promise<unknown> = Promise.resolve();
  const step = <T>(work: () => Promise<T>): Promise<T | null> => {
    const mine = last.then(work).catch(() => null);
    last = mine;
    return mine;
  };

  /** What this player has. The recordings of anybody else and the old ones are dropped on the way. With `ifAny` it asks who
   *  is here only when something is kept. */
  async function look(ifAny = false): Promise<{ me: number; answer: Answer | null; words: Kept[] } | null> {
    const { words, answer } = await box.read();
    if (ifAny && !words.length && !answer) return null;
    const me = await who();
    const mine = words.filter((w) => w.who === me && now() - w.missed.at < KEEP_DAYS * DAY);
    if (mine.length < words.length) await box.drop(words.filter((w) => !mine.includes(w)));
    if (me === null) {
      if (answer) await box.clear();
      return null;
    }
    return { me, words: mine, answer: answer?.who === me ? answer : null };
  }

  /** Only a recording of the microphone here is the voice of the player. A file or a computer voice can be anybody. */
  async function sound({ clip, span }: Piece): Promise<ArrayBuffer | null> {
    if (!clip.live) return null;
    if (span && span[1] <= span[0]) return null;
    const wav = span ? await cutWav(clip.wav, span[0] - PAD, span[1] + PAD) : await cutWav(clip.wav);
    return wav && wav.byteLength <= 44 + MOST_SECONDS * 32_000 + 2 * PAD * 32_000 ? wav : null;
  }

  async function firstTry(who: number, { word, lang, before }: Missed): Promise<Kept | null> {
    const wav = await sound(before);
    if (!wav) return null;
    const { meant, meantRoman, heard, heardRoman, slip } = word;
    return {
      who, lang, meant, meantRoman, heard, heardRoman,
      ...(slip?.meantMeaning && { meantMeaning: slip.meantMeaning }),
      ...(slip?.heardMeaning && { heardMeaning: slip.heardMeaning }),
      missed: { wav, at: now() },
    };
  }

  async function put(word: Kept, words: Kept[]): Promise<void> {
    await box.put(word);
    const old = words.filter((w) => !same(w, word)).sort((a, b) => a.missed.at - b.missed.at);
    await box.drop(old.slice(0, Math.max(0, old.length + 1 - MOST_WORDS)));
    words.push(word);
  }
  const same = (a: Word, b: Word) => a.lang === b.lang && a.meant === b.meant;

  return {
    shown: () => shown,
    watch(w: () => void) {
      watchers.add(w);
      return () => void watchers.delete(w);
    },

    /** A new ride: the recordings of the last one that nobody said yes to are gone. */
    newRide() {
      ride = [];
      if (shown) show(null);
    },

    /** A word slipped, and it comes back on another day. After a yes its first try is kept. Before that, we ask: once in a
     *  day, and after a no not for a week. In practice there is no place to ask, so `quiet` only keeps. */
    slipped: (missed: Missed, quiet = false) =>
      step(async () => {
        const here = await look();
        if (!here || here.words.some((w) => same(w, { ...missed.word, lang: missed.lang }))) return;
        const word = await firstTry(here.me, missed);
        if (!word) return;
        if (here.answer?.keep) {
          await put(word, here.words);
          if (quiet) return;
          ride.push(word);
          return show({ word: word.meantRoman, how: "kept" });
        }
        if (quiet) return;
        const today = dayOf(now());
        if (shown?.how !== "ask") {
          if (today < (here.answer?.askFrom ?? 0)) return;
          // This also shows that the browser can write. If not, nothing is offered.
          await box.answer({ who: here.me, keep: false, askFrom: today + 1 });
        }
        ride.push(word);
        show({ word: ride[0]!.meantRoman, how: "ask" });
      }),

    yes: () =>
      step(async () => {
        const asked = ride[0]?.meantRoman ?? "";
        try {
          const here = await look();
          if (!here || !ride.length || ride.some((w) => w.who !== here.me)) throw new Error("another player");
          for (const word of ride) await put(word, here.words);
          await box.answer({ who: here.me, keep: true, askFrom: 0 });
          show({ word: asked, how: "kept" });
        } catch {
          await box.drop(ride).catch(() => {});
          ride = [];
          show({ word: asked, how: "failed" });
        }
      }),

    /** "No", and also "do not keep it" after a yes: what this ride kept goes, and nothing more is kept. */
    no: () =>
      step(async () => {
        const gone = ride;
        ride = [];
        show(null);
        const here = await look();
        await box.drop(gone);
        if (here) await box.answer({ who: here.me, keep: false, askFrom: dayOf(now()) + NO_DAYS });
      }),

    /** The try of an earlier day, to hear next to the one of today. */
    find: (word: Word) =>
      step(async () => {
        const here = await look(true);
        return here?.words.find((w) => same(w, word) && dayOf(w.missed.at) < dayOf(now())) ?? null;
      }),

    /** The word was right in practice. Only the last such try stays, and only next to one from an earlier day. */
    right: (word: Word, piece: Piece) =>
      step(async () => {
        const here = await look(true);
        const kept = here?.words.find((w) => same(w, word));
        if (!here?.answer?.keep || !kept || dayOf(kept.missed.at) >= dayOf(now())) return;
        const wav = await sound(piece);
        if (wav) await box.put({ ...kept, right: { wav, at: now() } });
      }),

    /** Everything for My progress. Null: this browser keeps nothing, or nobody is here. */
    mine: () =>
      step(async (): Promise<Mine | null> => {
        const here = await look();
        return here && { keep: here.answer?.keep ?? false, words: here.words };
      }),

    /** The switch on My progress. */
    keep: (on: boolean) =>
      step(async () => {
        const here = await look();
        if (here) await box.answer({ who: here.me, keep: on, askFrom: on ? 0 : dayOf(now()) + NO_DAYS });
      }),

    /** One word, or all of them. The switch stays as it is. */
    remove: (word?: Word) =>
      step(async () => {
        const here = await look();
        if (here) await box.drop(here.words.filter((w) => !word || same(w, word)));
        return true;
      }),

    /** When the game opens: drops what is old and what is not of this player. */
    tidy: () => step(() => look(true)),
  };
}

export type Takes = ReturnType<typeof createTakes>;
