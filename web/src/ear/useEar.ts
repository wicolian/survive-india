import { useEffect, useRef, useState } from "react";
import type { EarReport, Lang } from "../contract";
import { LINE, type EndpointOptions } from "../audio/endpoint";
import { clipFromFile, FILE_SECONDS } from "../audio/file";
import { MicError, type Clip } from "../audio/recorder";
import { useGame } from "../game/live";
import { SETTLE, type Mic } from "../game/store";
import { t } from "../i18n";
import { NetError } from "../net/transport";

const PAD = 0.12;

export interface Answer {
  report: EarReport;
  clip: Clip | null;
  /** The answer from the day the sample was made. Shown when the ear cannot be reached. */
  saved: boolean;
  /** The recording was longer than the ear takes. */
  cut?: boolean;
}

/** One line outside a ride: record it, ask the ear, show the words, play one word back. */
export function useEar() {
  const { game, state } = useGame();
  const [mic, setMic] = useState<Mic>("off");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [open, setOpen] = useState(-1);
  const [settled, setSettled] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  /** Goes up when the page moves on, so an old answer cannot land on a new line. */
  const turn = useRef(0);

  const clear = () => {
    turn.current++;
    game.recorder.cancel();
    game.speaker.stop();
    setMic("off");
    setAnswer(null);
    setWrong(null);
    setSettled(false);
  };

  useEffect(
    () => () => {
      turn.current++;
      game.recorder.cancel();
      game.speaker.stop();
    },
    [game],
  );

  // The tiles settle first. Then the first word that did not land opens by itself.
  const show = (a: Answer) => {
    const mine = turn.current;
    setAnswer(a);
    const { words } = a.report;
    setOpen(words.findIndex((w) => w.verdict === "slip" || w.verdict === "missing"));
    const tiles = words.reduce((n, w) => n + Math.max(1, w.aksharas.length), 0);
    setTimeout(() => mine === turn.current && setSettled(true), SETTLE.base + tiles * SETTLE.tile + SETTLE.flip);
  };

  const fail = (e: unknown) => {
    if (e instanceof MicError) setWrong(t(`trouble.${e.problem}.title`));
    else if (e instanceof NetError) setWrong(t(`trouble.${e.failure}.title`));
    else if (!(e instanceof DOMException && e.name === "AbortError")) setWrong(t("trouble.server.title"));
  };

  const ask = (clip: Clip, text: string, lang: Lang) => game.net.ear({ audio: clip.wav, text: text.trim(), lang, ui: state.ui });

  /** The talk button: start, or stop early. */
  const tap = async (text: string, lang: Lang, endpoint: EndpointOptions = LINE) => {
    if (mic === "listening") return game.recorder.finish();
    if (mic !== "off") return;
    clear();
    if (!text.trim()) return setWrong(t("lab.empty"));
    const mine = turn.current;
    game.speaker.unlock();
    setMic("opening");
    try {
      const clip = await game.recorder.record({
        endpoint,
        onOpen: () => mine === turn.current && setMic("listening"),
        onLevel: game.level,
      });
      if (mine !== turn.current) return;
      if (!clip.spoke) return setWrong(t("street.quiet"));
      setMic("sending");
      const report = await ask(clip, text, lang);
      if (mine === turn.current) show({ report, clip, saved: false });
    } catch (e) {
      if (mine === turn.current) fail(e);
    } finally {
      if (mine === turn.current) setMic("off");
    }
  };

  /** A recording of the player, in the place of the microphone. */
  const file = async (sound: File, text: string, lang: Lang) => {
    clear();
    if (!text.trim()) return setWrong(t("lab.empty"));
    const mine = turn.current;
    game.speaker.unlock();
    setMic("sending");
    try {
      const clip = await clipFromFile(sound, FILE_SECONDS.ear).catch(() => null);
      if (mine !== turn.current) return;
      if (!clip) return setWrong(t("file.bad"));
      if (!clip.spoke) return setWrong(t("street.quiet"));
      const report = await ask(clip, text, lang);
      if (mine === turn.current) show({ report, clip, saved: false, cut: clip.cut });
    } catch (e) {
      if (mine === turn.current) fail(e);
    } finally {
      if (mine === turn.current) setMic("off");
    }
  };

  const word = answer?.report.words[open];
  const playWord = () => {
    if (!answer?.clip) return;
    const part = word && word.end > word.start ? { from: Math.max(0, word.start - PAD), to: word.end + PAD } : {};
    void game.speaker.play(answer.clip.wav, part);
  };

  return { mic, answer, open, setOpen, settled, wrong, word, turn, clear, show, fail, ask, tap, file, playWord };
}
