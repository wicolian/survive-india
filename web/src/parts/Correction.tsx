import { useEffect, useRef, useState } from "react";
import { PAD } from "../audio/wav";
import { useGame } from "../game/live";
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
  const { game } = useGame();
  const { ear, step } = turn;
  const slip = ear?.words.find((w) => w.meant === word.text);
  const unsure = step === "ask" || (slip && inDoubt(slip));
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const proof = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (open) proof.current?.scrollIntoView({ block: "start" });
  }, [open]);
  // On short phones the mic stays at the bottom while the page scrolls. Keep the tip above it.
  useEffect(() => {
    const panel = card.current;
    if (!panel) return;
    const dock = panel.closest(".sheet")?.querySelector(".dock");
    if (dock && getComputedStyle(dock).position === "sticky") {
      panel.style.scrollMarginBottom = `${dock.clientHeight + 8}px`;
      panel.scrollIntoView({ block: "nearest" });
    }
  }, [word]);
  // The player hears just the word here, and can still replay the whole sentence inside the proof.
  const part = ear && ear.words.length > 1 && slip && slip.end > slip.start
    ? { from: Math.max(0, slip.start - PAD), to: slip.end + PAD }
    : undefined;
  const play = (label: string, tone: string, onClick: () => void) => (
    <button type="button" className="ab-button" data-tone={tone} disabled={busy} onClick={onClick}>
      <Icon name="play" size={20} />
      {label}
    </button>
  );
  return (
    <div ref={card} className="own-word">
      <div className="hint">
        <p className="say">{word.roman} <span className="say-own" lang={htmlLang(own.lang)}>{word.text}</span></p>
        <CapitalHint text={word.roman} />
      </div>
      <div className="ab">
        {clip && play(t(typeof clip === "string" ? "sound.learner" : "ear.playYours"), unsure ? "unsure" : "wrong",
          () => void (part ? game.speaker.play(clip, part) : hear(clip)))}
        {word.audio && play(t("sound.need"), "right", () => void hear(word.audio))}
        {!clip && word.audio && play(t("say.slow"), "unsure", () => void hear(word.audio, "helper", 0.72))}
      </div>
      <p className="tip">{slip?.slip?.tip ?? (step === "repeat" ? t("slip.notYet") : t("ask.line", { meant: word.roman }))}</p>
      {ear && (
        <details ref={proof} className="why how" onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary>{t("sound.proof")}</summary>
          {open && (
            <div className="how-body">
              {unsure && <p>{t("ask.because")}</p>}
              {clip && part && (
                <button type="button" className="link" disabled={busy} onClick={() => void hear(clip)}>
                  <Icon name="play" size={18} />
                  {t("how.whole")}
                </button>
              )}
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
