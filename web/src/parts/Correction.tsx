import { useEffect, useRef, useState } from "react";
import type { OwnTalk, OwnTurn, OwnWord } from "../contract";
import { inDoubt } from "../ear/doubt";
import { htmlLang, t } from "../i18n";
import { CapitalHint } from "./CapitalHint";
import { EarStrip } from "./EarStrip";
import { Heard } from "./HowHeard";
import { Icon } from "./Icon";
import { Proof } from "./WordLines";

interface Props {
  own: OwnTalk;
  turn: OwnTurn;
  word: OwnWord;
  busy: boolean;
  hear: (sound: string | Blob | undefined, by?: "person" | "helper", rate?: number) => Promise<void>;
  clip: Blob | string | null;
}

/** A second listen to one word can disagree with the line. In that case ask, without blaming the speaker. */
export function OneWord({ own, turn, word, busy, hear, clip }: Props) {
  const { ear, step } = turn;
  const slip = ear?.words.find((w) => w.meant === word.text);
  const unsure = step === "ask" || (slip && inDoubt(slip));
  const [open, setOpen] = useState(false);
  const proof = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (open) proof.current?.scrollIntoView({ block: "start" });
  }, [open]);
  const play = (sound: string | Blob, label: string, tone: string) => (
    <button type="button" className="ab-button" data-tone={tone} disabled={busy} onClick={() => void hear(sound)}>
      <Icon name="play" size={20} />
      {label}
    </button>
  );
  return (
    <div className="own-word">
      <div className="hint">
        <p className="say">{word.roman} <span className="say-own" lang={htmlLang(own.lang)}>{word.text}</span></p>
        <CapitalHint text={word.roman} />
      </div>
      <div className="ab">
        {clip && play(clip, t(typeof clip === "string" ? "lab.said" : "ear.playYours"), unsure ? "unsure" : "wrong")}
        {word.audio && play(word.audio, t("sound.need"), "right")}
        {!clip && word.audio && (
          <button type="button" className="ab-button" data-tone="unsure" disabled={busy} onClick={() => void hear(word.audio, "helper", 0.72)}>
            <Icon name="play" size={20} />
            {t("say.slow")}
          </button>
        )}
      </div>
      <p className="tip">{slip?.slip?.tip ?? (step === "repeat" ? t("slip.notYet") : t("ask.line", { meant: word.roman }))}</p>
      {ear && (
        <details ref={proof} className="why how" onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary>{t("sound.proof")}</summary>
          {open && (
            <div className="how-body">
              {unsure && <p>{t("ask.because")}</p>}
              {slip && <Proof word={slip} report={ear} />}
              {/* A word replay has its own listens. Otherwise show every listen to the line, including disagreements. */}
              <Heard report={ear} word={ear.listens?.length && !slip?.listens ? undefined : slip} sarvam={turn.sarvam} />
              {ear.words.length > 1 && <EarStrip report={ear} open={slip ? ear.words.indexOf(slip) : -1} />}
            </div>
          )}
        </details>
      )}
    </div>
  );
}
