import { useEffect, useRef, useState } from "react";
import { LINE, type EndpointOptions } from "../audio/endpoint";
import { clipFromFile, FILE_SECONDS } from "../audio/file";
import { MicError, type Clip } from "../audio/recorder";
import { useGame } from "../game/live";
import type { Mic } from "../game/store";
import { t } from "../i18n";
import { NetError } from "../net/transport";
import { useRest } from "./rest";

/** What to do with the clip. `live` turns false when the page has moved on. */
export type Got = (clip: Clip & { cut?: boolean }, live: () => boolean) => Promise<void>;

/** One recording outside a ride, from the microphone or from a file. The page says what happens with it. */
export function useTalk() {
  const { game } = useGame();
  const [mic, setMic] = useState<Mic>("off");
  const [wrong, setWrong] = useState<string | null>(null);
  /** There is no microphone, or it stays closed. The page then asks for a recording. */
  const [noMic, setNoMic] = useState(false);
  /** Live voice is at a limit. The page then offers the recorded ride in the place of the talk button. */
  const [rest, setRest] = useRest();
  const turn = useRef(0);

  const clear = () => {
    turn.current++;
    game.recorder.cancel();
    game.speaker.stop();
    setMic("off");
    setWrong(null);
  };

  useEffect(
    () => () => {
      turn.current++;
      game.recorder.cancel();
      game.speaker.stop();
    },
    [game],
  );

  // A locked phone or another tab: let go of the microphone. Nothing is sent, and the talk button waits.
  useEffect(() => {
    if (mic !== "opening" && mic !== "listening") return;
    const away = (e: Event) => {
      if (e.type === "pagehide" || document.hidden) clear();
    };
    document.addEventListener("visibilitychange", away);
    addEventListener("pagehide", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      removeEventListener("pagehide", away);
    };
  }, [mic]);

  const fail = (e: unknown) => {
    if (e instanceof MicError) {
      setNoMic(true);
      setWrong(t(`trouble.${e.problem}.title`));
    } else if (e instanceof NetError && e.failure === "budget") setRest({ full: e.full, retryAfter: e.retryAfter });
    else if (e instanceof NetError) setWrong(e.advice ?? t(`trouble.${e.failure}.title`));
    else if (!(e instanceof DOMException && e.name === "AbortError")) setWrong(t("trouble.server.title"));
  };

  const run = async (first: Mic, take: (live: () => boolean) => Promise<(Clip & { cut?: boolean }) | null>, got: Got) => {
    clear();
    const mine = turn.current;
    const live = () => mine === turn.current;
    game.speaker.unlock();
    setMic(first);
    try {
      const clip = await take(live);
      if (!live()) return;
      if (!clip) return setWrong(t("file.bad"));
      if (!clip.spoke) return setWrong(t("street.quiet"));
      setMic("sending");
      await got(clip, live);
    } catch (e) {
      if (live()) fail(e);
    } finally {
      if (live()) setMic("off");
    }
  };

  /** The talk button: start, or stop early. */
  const tap = (got: Got, endpoint: EndpointOptions = LINE) => {
    if (mic === "listening") return game.recorder.finish();
    if (mic !== "off") return;
    void run("opening", (live) => game.recorder.record({ endpoint, onOpen: () => live() && setMic("listening"), onLevel: game.level }), got);
  };

  /** A recording of the player, in the place of the microphone. */
  const file = (sound: File, got: Got, seconds = FILE_SECONDS.line) =>
    void run("sending", () => clipFromFile(sound, seconds).catch(() => null), got);

  /** A turn already captured by a call. Use the same sending, cancellation and error states. */
  const send = (clip: Clip, got: Got) => void run("sending", async () => clip, got);

  return { mic, wrong, setWrong, noMic, rest, turn, clear, fail, tap, file, send };
}
