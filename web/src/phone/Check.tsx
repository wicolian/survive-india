import { useEffect, useRef, useState, type ReactNode } from "react";
import { LINE, WORD } from "../audio/endpoint";
import type { Clip } from "../audio/recorder";
import type { PlayOptions } from "../audio/speaker";
import { PAD } from "../audio/wav";
import type { EarReport } from "../contract";
import { useTalk, type Got } from "../ear/useTalk";
import { useGame } from "../game/live";
import { rich, t } from "../i18n";
import { CorrectionCard, Sounds, type Sound } from "../parts/Correction";
import { Icon } from "../parts/Icon";
import { SayAgain } from "../parts/SayAgain";
import { Proof } from "../parts/WordLines";
import { helpWord, resultOf, wordPart } from "./verdict";
import type { Tongue } from "./tongues";
import type { Trip } from "./trip";
import type { Take } from "./turns";

interface Props {
  take: Take | null;
  route: Trip;
  tongue: Tongue;
  roman: (text: string) => string;
  again: () => void;
  summary: (stage: "call" | "practice" | "clear", examples?: ReactNode) => ReactNode;
}

interface Answer {
  clip: Clip;
  line: Take["line"];
  report: EarReport;
  text: string;
}

/** The live call is over. Only the check button or a new recording sends sound. */
export function Check({ take, route, tongue, roman, again, summary }: Props) {
  const { game, state } = useGame();
  const talk = useTalk();
  const { mic, wrong, rest } = talk;
  const busy = mic !== "off";
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const { lang } = tongue;
  const turn = route.attempts.length > 0 || route.path.includes("pump") || route.understood.some((x) => x.kind === "left");
  const place = route.understood.some((x) => x.kind === "place");
  const repeat = turn ? tongue.ways.left : place ? tongue.boards.bakery : take?.text;
  const spell = (text: string) => roman(text) || text;
  const result = answer && resultOf(answer.report, answer.text);
  const word = result?.word;
  const target = word?.meant ?? answer?.text ?? repeat ?? "";
  const line = answer?.line ?? (turn ? tongue.lines[1]! : place ? tongue.lines[0]! : take?.line ?? tongue.lines[0]!);
  const spelling = word?.meantRoman ?? spell(target);
  const checkFor = (text: string, model: Take["line"]): Got => async (clip, live) => {
    const controller = new AbortController();
    request.current = controller;
    const report = await game.net.ear({ audio: clip.wav, text, lang, ui: state.ui }, controller.signal);
    if (live()) setAnswer({ clip, report, text, line: model });
  };

  const check = checkFor(target, line);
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
  sounds.push(sound(t(help && !target.includes(" ") ? "manju.model" : "manju.hearLine"), "right", line.sound, help ?? undefined));

  const meaning = firm && result.word.heardRoman
    ? `${t("proof.street")} ${result.word.heardRoman}`
    : !word && target === line.own ? t(line.means) : undefined;
  const tip = firm ? result.word.slip?.tip ?? t("slip.notYet") : t("lab.unsure");
  const right = result?.verdict === "ok";
  return (
    <>
      <div className="sheet-body centre">
        {summary(right ? "clear" : answer ? "practice" : "call", !answer && route.understood.length > 0 && (
          <>
            <p className="line-sub line-columns"><strong>{t("manju.understood")}</strong> <span>{t("manju.example")}</span></p>
            <ul className="line-help">
              {route.understood.map(({ kind, text, sound: src, part }) => {
                const example = sound(kind, "right", src, part);
                return (
                  <li key={kind}>
                    <button type="button" disabled={busy} aria-pressed={example.on} onClick={example.onTap}>
                      <Icon name={example.on ? "stop" : "sound"} />
                      {kind === "left" && route.attempts.length > 0 ? (
                        <span className="line-attempts">{rich("manju.attempts", {
                          tries: route.attempts.map((s) => spell(s).replace(/[.!।]+$/u, "")).join(", "),
                          word: <strong>{spell(text).replace(/[.!।]+$/u, "")}</strong>,
                        })}</span>
                      ) : <b>{spell(text)}</b>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ))}
        {right ? (
          <>
            <p className="say">{spelling}</p>
            <Sounds sounds={sounds} busy={busy} />
          </>
        ) : answer && (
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
        ) : !right && repeat && (
          <>
            {!answer && <p className="line-retry">{spelling}</p>}
            <SayAgain word={spelling} mic={mic} byFile={talk.noMic}
              onTap={() => talk.tap(check, target.includes(" ") ? LINE : WORD)}
              onFile={(file) => talk.file(file, check)} />
          </>
        )}
        <div className="links">
          {!answer && !rest && take && (
            <button type="button" className="link" disabled={busy} onClick={() => talk.send(take.clip, checkFor(take.text, take.line))}>
              {t("manju.check")}
            </button>
          )}
          <button type="button" className={right || rest || !repeat ? "btn main wide" : "link"} disabled={busy} onClick={again}>
            <Icon name="phone" />
            {t("call.again")}
          </button>
        </div>
      </div>
    </>
  );
}
