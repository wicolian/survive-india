/** The films of a stop. A film never shows black and never holds the lesson up: until its first picture is there the still stands,
 *  and a film that does not come, does not start or stops moving ends as "failed". */
export type Shown = "ended" | "skipped" | "failed";

/** So long a film may take to load when its turn has come. After one late film the net is slow, and the next one gets less. */
const LOAD_MS = 4000, SLOW_MS = 1200;
/** A film that stands still for so long will not go on. */
const STUCK_MS = 4500;
/** A film that takes longer to load does not hold up the ones behind it. */
const QUEUE_MS = 25_000;

const kept = new Map<string, Promise<string>>();
const there = new Set<string>();
/** Can this film start now? */
export const isHere = (src: string) => there.has(src);
/** Loads a film before its turn. The whole file, so that it plays without a stop. */
export function fetchFilm(src: string): Promise<string> {
  let hit = kept.get(src);
  if (!hit) {
    hit = fetch(src).then(async (res) => {
      if (!res.ok || !res.headers.get("content-type")?.startsWith("video/")) throw new Error(`film ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      there.add(src);
      return url;
    });
    hit.catch(() => kept.delete(src));
    kept.set(src, hit);
  }
  return hit;
}
/** One after the other, in the order of the lesson. */
export async function fetchFilms(list: readonly (string | undefined)[], still: () => boolean) {
  for (const src of list) if (src && still()) await Promise.race([fetchFilm(src).catch(() => {}), new Promise((r) => setTimeout(r, QUEUE_MS))]);
}
/** The visitor saves data, or the net is slow. A browser that does not tell counts as fast. */
export function dearData() {
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!net?.saveData || /^(slow-2g|2g|3g)$/.test(net?.effectiveType ?? "");
}
/** The films of the last stop make room for the next ones. */
export function dropFilms(but: readonly (string | undefined)[]) {
  for (const [src, url] of kept) {
    if (but.includes(src)) continue;
    kept.delete(src);
    there.delete(src);
    void url.then((u) => URL.revokeObjectURL(u), () => {});
  }
}

export function createFilm(el: HTMLVideoElement, loop: HTMLVideoElement) {
  let end: ((how: Shown) => void) | null = null;
  let since = 0;
  let slow = false;
  const wait = (ms: number) => new Promise<never>((_, no) => setTimeout(() => no(new Error("late")), ms));

  return {
    /** Inside the first tap: a phone then lets this element play with sound later on. */
    unlock() {
      el.muted = false;
      el.play().catch(() => {});
      el.pause();
    },
    get playing() {
      return !!end;
    },
    /** A tap on the picture. The first moment does not count: that is the end of the tap before it. */
    skip() {
      if (performance.now() - since > 450) end?.("skipped");
    },
    stop() {
      end?.("skipped");
      el.pause();
      el.classList.remove("on");
    },
    async play(src: string | undefined, o: { onTime?: (at: number) => void; onLate?: () => void; onStart?: () => void; patience?: number } = {}): Promise<Shown> {
      end?.("skipped");
      if (!src) return "failed";
      let mine: (how: Shown) => void = () => {};
      const over = new Promise<Shown>((yes) => (mine = yes));
      end = mine;
      since = performance.now();
      const late = setTimeout(() => o.onLate?.(), 700);
      let watch = 0;
      const run = async () => {
        const url = await Promise.race([fetchFilm(src), wait(Math.min(o.patience ?? LOAD_MS, slow ? SLOW_MS : LOAD_MS))]).catch((e) => {
          slow = true;
          throw e;
        });
        slow = false;
        clearTimeout(late);
        if (end !== mine) return;
        el.muted = false;
        el.src = url;
        el.onended = () => mine("ended");
        el.onerror = () => mine("failed");
        el.onplaying = () => {
          if (end !== mine) return;
          el.classList.add("on");
          o.onStart?.();
          el.onplaying = null;
        };
        // The watch comes first: also a start can hang.
        let last = -1, moved = performance.now();
        watch = window.setInterval(() => {
          if (el.currentTime !== last || document.hidden) [last, moved] = [el.currentTime, performance.now()];
          else if (performance.now() - moved > STUCK_MS) mine("failed");
          else if (el.paused && !el.ended) el.play().catch(() => {});
          o.onTime?.(el.currentTime);
        }, 80);
        // Without leave for sound the film still moves, and its words are on the card.
        await el.play().catch(() => {
          if (end !== mine) return;
          el.muted = true;
          return el.play();
        });
      };
      run().catch(() => mine("failed"));
      const how = await over;
      clearTimeout(late);
      clearInterval(watch);
      if (end === mine) {
        end = null;
        el.pause();
        el.onended = el.onerror = el.onplaying = null;
        el.classList.remove("on");
      }
      return how;
    },
    /** The silent picture of a driver who waits or listens. */
    async idle(src: string | undefined) {
      if (!src) {
        loop.pause();
        return loop.classList.remove("on");
      }
      if (loop.dataset.src === src) return void loop.play().catch(() => {});
      loop.classList.remove("on");
      loop.dataset.src = src;
      const url = await fetchFilm(src).catch(() => null);
      if (!url || loop.dataset.src !== src) return;
      loop.src = url;
      loop.muted = true;
      loop.onplaying = () => loop.classList.add("on");
      loop.play().catch(() => {});
    },
  };
}
