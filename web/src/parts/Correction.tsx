import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAD } from "../audio/wav";
import { useGame } from "../game/live";
import type { Lang, OwnTalk, OwnTurn, OwnWord } from "../contract";
import type { Marked } from "../ear/aim";
import { inDoubt } from "../ear/doubt";
import { htmlLang, t } from "../i18n";
import { CapitalHint } from "./CapitalHint";
import { EarStrip } from "./EarStrip";
import { Heard } from "./HowHeard";
import { Icon } from "./Icon";
import { Proof } from "./WordLines";

export interface Sound {
  label: string;
  tone: "wrong" | "right" | "unsure";
  /** It plays now. A tap stops it. */
  on?: boolean;
  onTap: () => void;
}
interface CardProps {
  lang: Lang;
  roman: string;
  text: string;
  /** The word in its own letters stands next to it. Without it, it is in the fold only. */
  script?: boolean;
  prompt?: ReactNode;
  /** The part of `roman` to change now. */
  mark?: Marked | null | undefined;
  /** What the last try was. It takes the place of the meaning. */
  tried?: ReactNode;
  /** The hint about capital letters. A tip about the same sound says it better. */
  capital?: boolean;
  meaning?: string | undefined;
  sounds: Sound[];
  busy: boolean;
  tip: ReactNode;
  /** Everything else, folded under "How we know". It is made when it opens. */
  proof?: (() => ReactNode) | false | undefined;
  /** The name of the fold, when it holds more than the proof. */
  fold?: string;
  onOpen?: (() => void) | undefined;
}

export const Sounds = ({ sounds, busy }: Pick<CardProps, "sounds" | "busy">) => (
  <div className="ab">
    {sounds.map(({ label, tone, on, onTap }) => (
      <button key={label} type="button" className="ab-button" data-tone={tone} aria-pressed={on} disabled={busy} onClick={onTap}>
        <Icon name={on ? "stop" : "play"} size={20} />
        {label}
      </button>
    ))}
  </div>
);

/** A word with one part marked. */
export const MarkedWord = ({ parts: [before, part, after] }: { parts: Marked }) => <>{before}<mark>{part}</mark>{after}</>;

/** The one look of a correction, in the ride and in the own talk: the word, both sounds, one tip, and one fold. */
export function CorrectionCard({ lang, roman, text, script = true, capital = true, prompt, mark, tried, meaning, sounds, busy, ...rest }: CardProps) {
  return (
    <CorrectionFrame text={text} {...rest}>
      {prompt ?? <div className="hint">
        <p className="say">{mark ? <MarkedWord parts={mark} /> : roman}{script && <> <span className="say-own" lang={htmlLang(lang)}>{text}</span></>}</p>
        {tried ? <div className="this-try">{tried}</div> : meaning && <p className="say-means">{meaning}</p>}
        {capital && <CapitalHint text={roman} />}
      </div>}
      <Sounds sounds={sounds} busy={busy} />
    </CorrectionFrame>
  );
}

/** On the receipt the two tries take the place of the prompt and its recordings. */
export function CorrectionFrame({ text, tip, proof, fold: name, onOpen, children }: Pick<CardProps, "text" | "tip" | "proof" | "fold" | "onOpen"> & { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const fold = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (open) fold.current?.scrollIntoView({ block: "start" });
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
  }, [text]);
  return (
    <div ref={card} className="fix-card">
      {children}
      <p className="tip">{tip}</p>
      {proof && (
        <details ref={fold} className="why how" onToggle={(event) => {
          setOpen(event.currentTarget.open);
          if (event.currentTarget.open) onOpen?.();
        }}>
          <summary>{name ?? t("sound.proof")}</summary>
          {open && <div className="how-body">{proof()}</div>}
        </details>
      )}
    </div>
  );
}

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
  // The player hears just the word here, and can still replay the whole sentence inside the proof.
  const part = ear && ear.words.length > 1 && slip && slip.end > slip.start
    ? { from: Math.max(0, slip.start - PAD), to: slip.end + PAD }
    : undefined;
  const sounds: Sound[] = [];
  if (clip) sounds.push({ label: t(typeof clip === "string" ? "sound.learner" : "ear.playYours"), tone: unsure ? "unsure" : "wrong",
    onTap: () => void (part ? game.speaker.play(clip, part) : hear(clip)) });
  if (word.audio) sounds.push({ label: t("sound.need"), tone: "right", onTap: () => void hear(word.audio) });
  if (!clip && word.audio) sounds.push({ label: t("say.slow"), tone: "unsure", onTap: () => void hear(word.audio, "helper", 0.72) });
  return (
    <CorrectionCard
      lang={own.lang} roman={word.roman} text={word.text} meaning={word.meaning ?? slip?.slip?.meantMeaning} sounds={sounds} busy={busy}
      tip={slip?.slip?.tip ?? (step === "repeat" ? t("slip.notYet") : t("ask.line", { meant: word.roman }))}
      proof={ear && (() => (
        <>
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
        </>
      ))}
    />
  );
}
