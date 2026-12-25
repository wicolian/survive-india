import { useState } from "react";
import type { EarReport, Lang } from "../contract";
import { LINE, type EndpointOptions } from "../audio/endpoint";
import { FILE_SECONDS } from "../audio/file";
import type { Clip } from "../audio/recorder";
import { useGame } from "../game/live";
import { SETTLE } from "../game/store";
import { t } from "../i18n";
import { useTalk, type Got } from "./useTalk";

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
  const talk = useTalk();
  const { turn, setWrong } = talk;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [open, setOpen] = useState(-1);
  const [settled, setSettled] = useState(false);

  const clear = () => {
    talk.clear();
    setAnswer(null);
    setSettled(false);
  };

  // The tiles settle first. Then the first word that did not land opens by itself.
  const show = (a: Answer) => {
    const mine = turn.current;
    setAnswer(a);
    const { words } = a.report;
    setOpen(words.findIndex((w) => w.verdict === "slip" || w.verdict === "missing"));
    const tiles = words.reduce((n, w) => n + Math.max(1, w.aksharas.length), 0);
    setTimeout(() => mine === turn.current && setSettled(true), SETTLE.base + tiles * SETTLE.tile + SETTLE.flip);
  };

  const ask = (clip: Clip, text: string, lang: Lang) => game.net.ear({ audio: clip.wav, text: text.trim(), lang, ui: state.ui });
  const check =
    (text: string, lang: Lang): Got =>
    async (clip, live) => {
      const report = await ask(clip, text, lang);
      if (live()) show({ report, clip, saved: false, ...(clip.cut ? { cut: true } : {}) });
    };

  const ready = (text: string) => {
    clear();
    if (!text.trim()) setWrong(t("lab.empty"));
    return !!text.trim();
  };
  const tap = (text: string, lang: Lang, endpoint: EndpointOptions = LINE) => {
    if (talk.mic === "listening") game.recorder.finish();
    else if (talk.mic === "off" && ready(text)) talk.tap(check(text, lang), endpoint);
  };
  const file = (sound: File, text: string, lang: Lang) => {
    if (ready(text)) talk.file(sound, check(text, lang), FILE_SECONDS.ear);
  };

  const word = answer?.report.words[open];
  const playWord = () => {
    if (!answer?.clip) return;
    const part = word && word.end > word.start ? { from: Math.max(0, word.start - PAD), to: word.end + PAD } : {};
    void game.speaker.play(answer.clip.wav, part);
  };

  const { mic, wrong, noMic, fail } = talk;
  return { mic, wrong, noMic, turn, fail, answer, open, setOpen, settled, word, clear, show, ask, tap, file, playWord };
}
