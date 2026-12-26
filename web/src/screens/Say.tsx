import { useRef, useState } from "react";
import type { Lang, SayOut } from "../contract";
import { LINE, WORD } from "../audio/endpoint";
import { useEar } from "../ear/useEar";
import { useTalk } from "../ear/useTalk";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";
import { EarRule } from "../parts/EarRule";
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

/** "How do I say this?" Speak any language, get the line for the street, hear it, and say it to the ear. */
export function Say() {
  const { game, state } = useGame();
  const [lang, setLang] = useState<Lang>(state.scene?.lang ?? "kn-IN");
  const [line, setLine] = useState<SayOut | null>(null);
  const wish = useTalk();
  const ear = useEar();
  const now = line ? ear : wish;
  const { mic, wrong } = now;
  const noMic = wish.noMic || ear.noMic;
  const rest = wish.rest ?? ear.rest;
  const language = languageName(lang, state.ui);

  const friend = useRef<HTMLDivElement>(null);
  const [talking, setTalking] = useState(false);
  const plays = useRef(0);
  const play = async (sound: string) => {
    const mine = ++plays.current;
    setTalking(true);
    await game.speaker.play(sound, { onLevel: (l) => friend.current?.style.setProperty("--mouth", l.toFixed(2)) });
    if (mine !== plays.current) return;
    setTalking(false);
    friend.current?.style.setProperty("--mouth", "0");
  };
  const said = ear.settled ? ear.answer?.report : null;
  const npc = mic === "listening" ? "listening" : talking ? "talking" : wrong || ear.asks ? "confused" : !said ? "idle" : said.words.every((w) => w.verdict === "ok") ? "happy" : "confused";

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
    if (found.audio) void play(found.audio);
  };

  const onFile = (f: File) => (line ? ear.file(f, line.text, lang) : wish.file(f, find));
  useDrop(mic === "off" && !rest ? onFile : null);
  const label = t(line ? (ear.answer ? "lab.again" : "say.now") : "say.tap");

  return (
    <main className="page sayit">
      <PageTop title={t("page.say")} />
      {!line && (
        <>
          <h1>{t("say.title")}</h1>
          <p className="lead">{t("say.lead", { language })}</p>
        </>
      )}
      <div className="lab">
        <Friend lang={lang} npc={npc} at={friend} />
        {line ? (
          <>
            <SayLine line={line} lang={lang} busy={mic !== "off"} play={play} />
            {ear.answer && (
              <div role="status" className="lab-answer">
                <EarStrip report={ear.answer.report} open={ear.settled ? ear.open : -1} onOpen={ear.setOpen} ready={ear.settled} />
                {ear.settled && <EarSays ear={ear} />}
              </div>
            )}
          </>
        ) : !rest && (
          <>
            <Letters lang={lang} label={t("say.to")} onPick={(l) => (wish.clear(), setLang(l))} />
            <EarRule lang={lang} />
            <p className="wish">{t("say.example")}</p>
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
            <span />
            {noMic ? (
              <FileTalk mic={mic} onFile={onFile} />
            ) : (
              <TalkButton
                key={line ? "line" : "wish"}
                mic={mic}
                max={ear.asks ? WORD.maxMs : LINE.maxMs}
                label={ear.asks ? t("street.sayAgain", { word: ear.asks.meantRoman }) : label}
                onTap={() => (line ? ear.tap(line.text, lang) : wish.tap(find))}
              />
            )}
            <span>
              {mic === "listening" || mic === "opening" ? (
                <button type="button" className="side" onClick={now.clear}>
                  <Icon name="close" />
                  {t("street.cancel")}
                </button>
              ) : (
                line && (
                  <button type="button" className="side" disabled={mic !== "off"} onClick={fresh}>
                    <Icon name="next" />
                    {t("say.other")}
                  </button>
                )
              )}
            </span>
          </div>
        )}
      </div>
    </main>
  );
}
