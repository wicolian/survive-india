import { useEffect, useRef, useState } from "react";
import type { Lang, SayOut } from "../contract";
import { LINE, WORD } from "../audio/endpoint";
import { useEar } from "../ear/useEar";
import { useTalk } from "../ear/useTalk";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";
import { EarStrip } from "../parts/EarStrip";
import { useDrop } from "../parts/FilePick";
import { Icon } from "../parts/Icon";
import { Letters } from "../parts/Letters";
import { Rest } from "../parts/Rest";
import { SayLine } from "../parts/SayLine";
import { FileTalk, TalkButton } from "../parts/TalkButton";
import { Friend } from "../stage/Friend";
import { EarSays } from "./EarSays";
import { keepLines } from "../talk/lines";
import { PageTop } from "./EarPage";

/** "How do I say this?" Speak any language, get the line for the street, hear it, and say it to the ear. With a line the
 *  microphone is the one big button, and the two sounds stand at its sides. */
export function Say() {
  const { game, state } = useGame();
  // By a direct link the city comes after the page.
  const [picked, setLang] = useState<Lang | null>(null);
  const lang = picked ?? state.scene?.lang ?? "kn-IN";
  const [line, setLine] = useState<SayOut | null>(null);
  const wish = useTalk();
  const ear = useEar();
  const now = line ? ear : wish;
  const { mic, wrong } = now;
  const noMic = wish.noMic || ear.noMic;
  const rest = wish.rest ?? ear.rest;

  /** On a short phone the answer would stand behind the microphone. */
  const answered = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ear.settled) answered.current?.scrollIntoView?.({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest" });
  }, [ear.settled]);

  const play = (sound: string) => void game.speaker.play(sound);

  const fresh = () => {
    wish.clear();
    ear.clear();
    setLine(null);
  };

  const find = async (clip: { wav: Blob }, live: () => boolean) => {
    const found = await game.net.say({ audio: clip.wav, lang, ui: state.ui });
    if (!live()) return;
    if (!found.sure) return wish.setWrong(found.advice ?? t("trouble.server.title"));
    setLine(found);
    keepLines(lang, [found]);
    if (found.audio) play(found.audio);
  };

  const onFile = (f: File) => (line ? ear.file(f, line.text, lang) : wish.file(f, find));
  useDrop(mic === "off" && !rest ? onFile : null);
  const sending = line ? {} : { sending: t("say.translating") };
  const open = mic === "listening" || mic === "opening";
  const sound = (url: string | null | undefined, key: "say.hear" | "say.slow") =>
    url && (
      <button type="button" className="side" disabled={mic !== "off"} onClick={() => play(url)}>
        <Icon name="sound" />
        {t(key)}
      </button>
    );
  const label = t(line ? (ear.answer ? "lab.again" : "say.now") : "say.tap");

  return (
    <main className="page sayit">
      <PageTop title={t("page.say")} />
      {!line && <h1>{t("say.title", { language: languageName(lang, state.ui) })}</h1>}
      <div className="lab">
        {line ? (
          <>
            <SayLine line={line} lang={lang} busy={mic !== "off"} silent />
            {ear.answer && (
              <div ref={answered} role="status" className="lab-answer">
                <EarStrip report={ear.answer.report} open={ear.settled ? ear.open : -1} onOpen={ear.setOpen} ready={ear.settled} />
                {ear.settled && <EarSays ear={ear} />}
              </div>
            )}
          </>
        ) : (
          <>
            <Friend lang={lang} npc={mic === "listening" ? "listening" : wrong ? "confused" : "idle"} />
            {!rest && <Letters lang={lang} label={t("say.to")} onPick={(l) => (wish.clear(), setLang(l))} />}
          </>
        )}
        {wrong && (
          <p className="note" role="alert">
            {wrong}
          </p>
        )}
        {rest ? (
          <Rest {...rest} />
        ) : (
          <div className="controls">
            <span>{line && sound(line.audio, "say.hear")}</span>
            {noMic ? (
              <FileTalk mic={mic} onFile={onFile} {...sending} />
            ) : (
              <TalkButton
                key={line ? "line" : "wish"}
                mic={mic}
                {...sending}
                max={ear.asks ? WORD.maxMs : LINE.maxMs}
                label={ear.asks ? t("street.sayAgain", { word: ear.asks.meantRoman }) : label}
                onTap={() => (line ? ear.tap(line.text, lang) : wish.tap(find))}
              />
            )}
            <span>
              {open ? (
                <button type="button" className="side" onClick={now.clear}>
                  <Icon name="close" />
                  {t("street.cancel")}
                </button>
              ) : (
                line && sound(line.slow, "say.slow")
              )}
            </span>
          </div>
        )}
        {line && (
          <button type="button" className="link say-other" disabled={mic !== "off"} onClick={fresh}>
            {t("say.other")}
          </button>
        )}
      </div>
    </main>
  );
}
