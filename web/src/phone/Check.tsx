import { useEffect, useRef, useState, type ReactNode } from "react";
import { LINE, WORD } from "../audio/endpoint";
import type { Clip } from "../audio/recorder";
import type { PlayOptions } from "../audio/speaker";
import { PAD } from "../audio/wav";
import type { EarReport } from "../contract";
import { useTalk, type Got } from "../ear/useTalk";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { CorrectionCard, Sounds, type Sound } from "../parts/Correction";
import { Icon } from "../parts/Icon";
import { SayAgain } from "../parts/SayAgain";
import { Proof } from "../parts/WordLines";
import { helpWord, resultOf, wordPart } from "./verdict";
import type { Tongue } from "./tongues";
import type { Take } from "./turns";

interface Props {
  take: Take | null;
  tongue: Tongue;
  roman: (text: string) => string;
  again: () => void;
  summary: (reviewing: boolean) => ReactNode;
}

interface Answer {
  clip: Clip;
  report: EarReport;
  text: string;
}

/** The live call is over. Only the check button or a new recording sends sound. */
export function Check({ take, tongue, roman, again, summary }: Props) {
  const { game, state } = useGame();
  const talk = useTalk();
  const { mic, wrong, rest } = talk;
  const busy = mic !== "off";
  const [practice, setPractice] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const { lang } = tongue;
  const line = take?.line ?? tongue.lines[1]!;
  const result = answer && resultOf(answer.report, answer.text);
  const word = result?.word;
  const target = word?.meant ?? answer?.text ?? take?.text ?? line.own;
  const spelling = word?.meantRoman ?? roman(target);
  const check: Got = async (clip, live) => {
    const controller = new AbortController();
    request.current = controller;
    const report = await game.net.ear({ audio: clip.wav, text: target, lang, ui: state.ui }, controller.signal);
    if (live()) setAnswer({ clip, report, text: target });
  };

  const sound = (label: string, tone: Sound["tone"], source: Blob | string, part?: PlayOptions): Sound => ({
    label, tone, on: playing === label,
    onTap: () => {
      if (playing === label) return game.speaker.stop();
      if (wrong === t("listen.failed")) talk.setWrong(null);
      game.speaker.unlock();
      setPlaying(label);
      void game.speaker.play(source, part).then((how) => {
        setPlaying((was) => was === label ? null : was);
        if (how === "failed" || how === "blocked") talk.setWrong(t("listen.failed"));
      });
    },
  });
  const sounds: Sound[] = [];
  const firm = result?.verdict === "slip";
  if (answer) {
    const part = word && wordPart(word, answer.clip.seconds, PAD);
    sounds.push(sound(t(part || result?.verdict === "ok" || !answer.text.includes(" ") ? "manju.yours" : "how.whole"), firm ? "wrong" : "unsure", answer.clip.wav, part ?? undefined));
  }
  const help = helpWord(lang, line, target);
  if (help) sounds.push(sound(t("manju.model"), "right", line.sound, help));
  else sounds.push(sound(t("manju.hearLine"), "right", line.sound));

  const meaning = firm && result.word.heardRoman
    ? `${t("proof.street")} ${result.word.heardRoman}`
    : !word && target === line.own ? t(line.means) : undefined;
  const tip = !answer ? t("manju.noLine") : firm ? result.word.slip?.tip ?? t("slip.notYet") : t("lab.unsure");
  const right = result?.verdict === "ok";
  return (
    <>
      <div className="sheet-body centre">
        {summary(practice || !!answer)}
        {right ? (
          <>
            <p className="lead" role="status">{t("manju.clear")}</p>
            <Sounds sounds={sounds} busy={busy} />
          </>
        ) : (practice || answer) && (
          <CorrectionCard
            lang={lang} roman={spelling} text={target} busy={busy} sounds={sounds}
            capital={false} meaning={meaning}
            tip={<span role="status">{tip}</span>}
            proof={firm && !!answer && (() => <Proof word={result.word} report={answer.report} />)}
          />
        )}
      </div>
      <div className="dock stack">
        {wrong && <p className="note" role="alert">{wrong}</p>}
        {rest ? (
          <p className="note" role="status">{t(rest.full === "ever" ? "trouble.budget.ever" : rest.full === "you" ? "trouble.budget.you" : rest.full ? "trouble.budget.body" : "trouble.budget.title")}</p>
        ) : !practice && !answer ? (
          <button type="button" className="btn main wide" disabled={busy} aria-live="polite"
            onClick={() => take ? talk.send(take.clip, check) : setPractice(true)}>
            {t(busy ? "talk.sending" : wrong ? "trouble.again" : "manju.check")}
          </button>
        ) : !right && (
          <SayAgain word={spelling} mic={mic} byFile={talk.noMic}
            onTap={() => talk.tap(check, target.includes(" ") ? LINE : WORD)}
            onFile={(file) => talk.file(file, check)} />
        )}
        <button type="button" className="link" disabled={busy} onClick={again}>
          <Icon name="phone" />
          {t("call.again")}
        </button>
      </div>
    </>
  );
}
