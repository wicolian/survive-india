import { useSyncExternalStore } from "react";
import { fetchSound, type Speaker } from "../audio/speaker";
import type { Lang } from "../contract";

/** One line of the hook: words that the character already has in content/. `at`: when each word starts, `end`: when the last one ends. */
export interface SongLine { text: string; roman: string; at: number[]; end: number; meaning: Partial<Record<Lang, string>> }
/** What is sung in one scene, made once by web/scripts/songs. `first`: the second of the first beat, `hit`: the beat of the last hit.
 *  `level`: how loud the voice is, 0 to 9, 25 times a second. */
export interface SongSheet { long: number; bpm: number; first: number; hit: number; level: string; lines: SongLine[] }
/** The second of the last hit. After it nobody sings, and the price stands there. */
export const hitAt = ({ first, hit, bpm }: SongSheet): number => first + (hit * 60) / bpm;

export interface Song { sheet: SongSheet; sound: Blob; /** Seconds that have been heard. */ at(): number }
/** The film of the song: null when there is none, and "wait" while it is recorded. */
export type Film = File | "wait" | null;

interface Now { song: Song | null; film: Film }
let now: Now = { song: null, film: null };
const watchers = new Set<() => void>();
const set = (next: Partial<Now>) => { now = { ...now, ...next }; for (const w of watchers) w(); };
const watch = (f: () => void) => { watchers.add(f); return () => void watchers.delete(f); };
export const useSong = (): Now => useSyncExternalStore(watch, () => now, () => now);

const base = (scene: string) => `${import.meta.env.BASE_URL}songs/${scene}`;
type Ready = Pick<Song, "sheet" | "sound">;
let kept: { scene: string; got: Ready | null } | null = null;

/** Gets the song while he says his last line. */
export function loadSong(scene: string): void {
  if (kept?.scene === scene) return;
  const mine: typeof kept = (kept = { scene, got: null });
  void Promise.all([fetch(`${base(scene)}.json`).then((r) => (r.ok ? (r.json() as Promise<SongSheet>) : Promise.reject(new Error(`song ${r.status}`)))), fetchSound(`${base(scene)}.mp3`)])
    .then(([sheet, sound]) => { mine.got = { sheet, sound }; }, () => { if (kept === mine) kept = null; });
}
/** The song of this scene when it is here. A player never waits for it. */
export const songOf = (scene: string): Ready | null => (kept?.scene === scene ? kept.got : null);

/** How loud the voice is at this moment, 0 to 1. The drums must not move his mouth. */
export const voiceAt = (level: string, at: number): number => Number(level[Math.floor(at * 25)] ?? 0) / 9;

/** What a phone does around the song: the dance and the film. */
export interface Show {
  mouth(level: number): void;
  dance(song: { bpm: number; first: number; hit: number; at(): number } | null): void;
  /** Starts to record. Null: this phone cannot. */
  film(song: Song): { stop(): Promise<File | null>; drop(): void } | null;
}

/** The song of this ride, or the film of it that is still in the making. */
let run: { reel: ReturnType<Show["film"]>; end(): void } | null = null;
/** Milliseconds. A sound that has not begun by then never will, and one that stands still for so long was paused from outside: a
 *  phone call, headphones out, the lock screen. A slow phone gets MORE seconds on top of the song before it is ended. */
const BEGINS = 2000, STILL = 700, LOOK = 100, MORE = 3;

/** Plays the song once. It ends by itself, by a tap (`speaker.stop`), when the page goes away, when the sound stops for any other
 *  reason, and in every case three seconds after it should be over. The bill waits for this. */
export async function sing(speaker: Speaker, ready: Ready, show: Show): Promise<void> {
  // The clock of a sound element moves in steps. This one moves evenly and follows it.
  let from = 0, base = -1;
  const at = () => (base < 0 ? 0 : Math.min(ready.sheet.long, base + (performance.now() - from) / 1000));
  const song: Song = { ...ready, at };
  let end = () => {}, over = false, heard = -1, still = 0, last: ReturnType<typeof setTimeout> | undefined;
  const ended = new Promise<"stopped">((r) => { end = () => r("stopped"); });
  const mine: NonNullable<typeof run> = (run = { reel: null, end });
  const hidden = () => document.hidden && end();
  document.addEventListener("visibilitychange", hidden);
  const moved = (seconds: number) => { if (seconds !== heard) still = 0; heard = seconds; };
  // The sound itself is asked, not the pictures: a phone that paints nothing for a second still plays.
  const pulse = setInterval(() => {
    still += LOOK;
    if (base >= 0 && speaker.at) moved(speaker.at());
    if (still >= (base < 0 ? BEGINS : STILL)) end();
  }, LOOK);
  set({ song, film: null });
  const { bpm, first, hit } = ready.sheet;
  show.dance({ bpm, first, hit, at });
  const sound = speaker.play(ready.sound, {
    onStart() {
      if (over) return;
      base = still = 0;
      last = setTimeout(end, (ready.sheet.long + MORE) * 1000);
      from = performance.now();
      mine.reel = show.film(song);
      if (mine.reel) set({ film: "wait" });
    },
    onTime(seconds) {
      if (over) return;
      moved(seconds);
      if (Math.abs(at() - seconds) > 0.06) { base = seconds; from = performance.now(); }
      show.mouth(voiceAt(ready.sheet.level, at()));
    },
  }).then((how) => { over = true; return how; });
  const how = await Promise.race([sound, ended]);
  // When another sound took its place, that one goes on.
  if (!over) { over = true; speaker.stop(); }
  clearTimeout(last);
  clearInterval(pulse);
  document.removeEventListener("visibilitychange", hidden);
  show.mouth(0);
  set({ song: null });
  if (how !== "played" || run !== mine) {
    show.dance(null);
    mine.reel?.drop();
    if (run === mine) set({ film: null });
    return;
  }
  // He holds his last pose while the bill comes up.
  setTimeout(() => { if (now.song === null) show.dance(null); }, 600);
  if (!mine.reel) return;
  const film = await mine.reel.stop().catch(() => null);
  // A film that is ready late belongs to its own ride. The next one does not get it.
  if (run === mine) set({ film });
}

/** The next ride has no film yet, and what is still in the making is thrown away. */
export function forgetFilm(): void {
  const old = run;
  run = null;
  old?.end();
  old?.reel?.drop();
  if (now.film) set({ film: null });
}
