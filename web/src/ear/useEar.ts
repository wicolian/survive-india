import { useState } from "react";
import type { EarReport, Lang } from "../contract";
import { LINE, WORD, type EndpointOptions } from "../audio/endpoint";
import { FILE_SECONDS } from "../audio/file";
import type { Clip } from "../audio/recorder";
import { useGame } from "../game/live";
import { SETTLE } from "../game/store";
import { t } from "../i18n";
import { decide, firstOpen, inDoubt } from "./doubt";
import { useTalk, type Got } from "./useTalk";

const PAD = 0.12;

export interface Answer {
  report: EarReport;
  clip: Clip | null;
  /** The answer from the day the sample was made. Shown when the ear cannot be reached. */
  saved: boolean;
  /** Words that were said once more, and the ear still cannot tell. */
  dropped?: number[];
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
    setOpen(firstOpen(words));
    const tiles = words.reduce((n, w) => n + Math.max(1, w.aksharas.length), 0);
    setTimeout(() => mine === turn.current && setSettled(true), SETTLE.base + tiles * SETTLE.tile + SETTLE.flip);
  };

  /** `sample`: a computer voice from a file of this page. A kept answer will do for it, and never for a person. */
  const ask = (clip: Clip, text: string, lang: Lang, sample = false) =>
    game.net.ear({ audio: clip.wav, text: text.trim(), lang, ui: state.ui, ...(sample ? { fixed: "yes" } : {}) });
  const check =
    (text: string, lang: Lang): Got =>
    async (clip, live) => {
      const report = await ask(clip, text, lang);
      if (live()) show({ report, clip, saved: false, ...(clip.cut ? { cut: true } : {}) });
    };

  /** The word that the ear asks for once more, alone. The talk button then takes this word and not the line. */
  const opened = answer?.report.words[open];
  const asks = opened && inDoubt(opened) ? opened : null;
  const checkWord: Got = async (clip, live) => {
    if (!answer || !asks) return;
    const { report } = answer;
    const again = await ask(clip, asks.meant, report.lang);
    const heard = again.words[0] && { ...again.words[0], listens: again.listens ?? [] };
    if (!live()) return;
    // No word at all in the answer: nobody can tell.
    const { word, end } = decide(heard ?? asks);
    const words = report.words.map((w, i) => (i === open ? { ...word, start: w.start, end: w.end } : w));
    setAnswer({ ...answer, report: { ...report, words }, dropped: end === "open" ? [...(answer.dropped ?? []), open] : (answer.dropped ?? []) });
  };

  const ready = (text: string) => {
    clear();
    if (!text.trim()) setWrong(t("lab.empty"));
    return !!text.trim();
  };
  const tap = (text: string, lang: Lang, endpoint: EndpointOptions = LINE) => {
    if (talk.mic === "listening") game.recorder.finish();
    else if (talk.mic === "off" && asks) talk.tap(checkWord, WORD);
    else if (talk.mic === "off" && ready(text)) talk.tap(check(text, lang), endpoint);
  };
  const file = (sound: File, text: string, lang: Lang) => {
    if (asks) talk.file(sound, checkWord);
    else if (ready(text)) talk.file(sound, check(text, lang), FILE_SECONDS.ear);
  };

  const word = answer?.report.words[open];
  const playWord = () => {
    if (!answer?.clip) return;
    const part = word && word.end > word.start ? { from: Math.max(0, word.start - PAD), to: word.end + PAD } : {};
    void game.speaker.play(answer.clip.wav, part);
  };

  const { mic, wrong, noMic, rest, fail } = talk;
  return { mic, wrong, noMic, rest, turn, fail, answer, asks, open, setOpen, settled, word, clear, show, ask, tap, file, playWord };
}
