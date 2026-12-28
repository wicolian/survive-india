import { createContext, use, useSyncExternalStore } from "react";
import type { Lang } from "../contract";
import { createRecorder } from "../audio/recorder";
import { createSpeaker, fetchSound } from "../audio/speaker";
import { chime } from "../audio/chime";
import { clipFromFile, FILE_SECONDS } from "../audio/file";
import { guessUi, loadUi, uiLangs } from "../i18n";
import { httpTransport } from "../net/http";
import { openWay } from "../net/near";
import { micWorks } from "./first";
import { loadShow, startShow } from "./show";
import { forgetFilm, songOf } from "./song";
import type { Transport } from "../net/transport";
import { pushLevel } from "../stage/level";
import { street } from "../stage/street";
import { createGame, type Deps, type Game, type LeftRide, type State } from "./store";

/** `VITE_TRANSPORT=mock` builds the canned street. Without it the mock is not in the bundle at all. */
export async function openTransport(): Promise<Transport> {
  if (import.meta.env.VITE_TRANSPORT === "mock") {
    const { mockTransport } = await import("../net/mock");
    const { inWordsOf } = await import("../net/mock-words");
    return inWordsOf(mockTransport(new URLSearchParams(location.search)), () => storage.load<Lang>("ui") ?? "en-IN");
  }
  const server = import.meta.env.VITE_API ?? "";
  openWay(server);
  return httpTransport(server);
}

const BUZZ = { start: 12, stop: 8, good: [14, 60, 22], slip: 28 };

const storage = {
  save(key: string, value: unknown) {
    try {
      localStorage.setItem(`street.${key}`, JSON.stringify(value));
    } catch {
      // Private mode: the game works, it only forgets.
    }
  },
  load<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(`street.${key}`) ?? "null") as T | null;
    } catch {
      return null;
    }
  },
};

const rideInTab: NonNullable<Deps["ride"]> = {
  save(ride) {
    try {
      if (ride) sessionStorage.setItem("street.ride", JSON.stringify(ride));
      else sessionStorage.removeItem("street.ride");
    } catch {
      // Private mode: a reload begins a new ride.
    }
  },
  load() {
    try {
      return JSON.parse(sessionStorage.getItem("street.ride") ?? "null") as LeftRide | null;
    } catch {
      return null;
    }
  },
};

/** The Hindi front page links to /play/?ui=hi-IN. It counts only until the player picks a language, and it is not kept. */
export function firstUi(): Lang {
  const kept = storage.load<Lang>("ui"), asked = new URLSearchParams(location.search).get("ui");
  return uiLangs.find((l) => l === kept) ?? uiLangs.find((l) => l === asked) ?? guessUi();
}

/** "Hmm" and "haa" in the voice of the character, made once by web/scripts/hums.py. */
export const humsOf = (scene: string): string[] => [0, 1, 2].map((n) => `${import.meta.env.BASE_URL}hums/${scene}/${n}.mp3`);

/** `other` puts something else in the place of a part: a recorded voice for the microphone, for example. */
export function openGame(net: Transport, ui: Lang, other: Partial<Deps> = {}): Game {
  const game: Game = createGame(
    {
      net,
      recorder: createRecorder(),
      speaker: createSpeaker(() => game.get().turn?.session),
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      onLevel: pushLevel,
      onMouth(level) {
        const mic = game.get().mic;
        street.mouth(mic === "opening" || mic === "listening" ? 0 : level);
      },
      onStreet: street.npc,
      buzz(kind) {
        navigator.vibrate?.(BUZZ[kind]);
        chime(kind);
      },
      async clipOf(sound) {
        const file = typeof sound === "string" ? await fetchSound(sound, game.get().turn?.session) : sound;
        return clipFromFile(file, FILE_SECONDS.line);
      },
      loadUi,
      ...storage,
      // A ride that plays by itself brings its own microphone, and it must not be offered as the ride of the player.
      ...(other.recorder ? {} : { ride: rideInTab, micWorks, goals: __DARES__, react: { nod: street.nod, hums: humsOf } }),
      ...other,
    },
    ui,
  );
  // The street follows the game.
  let celebrated = false;
  game.watch(() => {
    const s = game.get();
    if (s.scene) street.setScene(s.scene.id);
    if (s.mic === "opening" || s.mic === "listening") street.mouth(0);
    street.prop(s.prop);
    street.fare(s.turn?.money.asked || null);
    street.sound((s.screen === "street" || s.screen === "receipt") && s.mic === "off" && !document.hidden);
    const won = s.screen === "receipt" && s.turn?.stage === "won";
    // The song is for the ride of a player. It loads while he says his last line, and a ride never waits for it.
    if (s.scene && s.turn?.stage === "won" && !other.recorder && street.dances(s.scene.city)) loadShow(s.scene.id);
    if (won && !celebrated) {
      celebrated = true;
      // The player taps his last words to hear them again: then that is what they hear, and the bill comes without a song.
      const song = !other.recorder && s.scene && !s.playing && !document.hidden && street.dances(s.scene.city) ? songOf(s.scene.id) : null;
      if (song) startShow(game, song); else street.win();
    } else if (!won && celebrated) { celebrated = false; forgetFilm(); }
  });
  // A locked phone or another tab: let go of the microphone.
  if (!other.recorder) document.addEventListener("visibilitychange", () => {
    if (document.hidden && (game.get().mic === "listening" || game.get().mic === "opening")) game.cancelTalk();
  });
  return game;
}

export const GameContext = createContext<Game | null>(null);

export function useGame(): { game: Game; state: State } {
  const game = use(GameContext);
  if (!game) throw new Error("No game above this component");
  return { game, state: useSyncExternalStore(game.watch, game.get) };
}
