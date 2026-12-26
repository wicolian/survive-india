import { useEffect, useRef, useState, type ReactNode } from "react";
import type { EarReport, EarWord, SarvamReceipt } from "../contract";
import { canMishear } from "../ear/doubt";
import { checkLike, checkOf, type SavedCheck } from "../ear/listens";
import { htmlLang, t } from "../i18n";
import { Icon } from "./Icon";
import { rupees } from "./Made";

type Timed = { roman: string; start: number; end: number };
const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(2)}%`;

interface LaneProps {
  /** All words of the line. */
  words: Timed[];
  seconds: number;
  at: number;
  from: number;
  to: number;
  held: number[];
  text: string;
  roman: string | undefined;
  lang: string;
  /** The whole clip, and not a piece of it. */
  whole?: boolean;
  /** The word that stands in the text. */
  mark?: { text: string; tone: "right" | "wrong" | "unsure" | "none" } | undefined;
}

/** One listen: the piece of the line that was sent, at its place in the line, and what Saaras wrote for it. */
function Lane({ words, seconds, at, from, to, held, text, roman, lang, whole, mark }: LaneProps) {
  const time = whole ? t("how.whole") : t("how.from", { from: from.toFixed(2), to: to.toFixed(2) });
  return (
    <li>
      <span className="sr">{time}: {held.map((i) => words[i]!.roman).join(" ")}. </span>
      <span className="listen-line" aria-hidden="true">
        <span className="listen-piece" style={{ left: pct(from, seconds), width: pct(to - from, seconds) }} />
        {held.map((i) => {
          const w = words[i]!;
          return (
            <span key={i} data-at={i === at || undefined} style={{ left: pct(w.start, seconds), width: pct(w.end - w.start, seconds) }}>
              {w.roman}
            </span>
          );
        })}
      </span>
      <span className="listen-wrote">
        <small aria-hidden="true">{time}</small>
        <span>
          {roman && <b>{roman}</b>} <span lang={lang}>{text}</span>
        </span>
        {mark && <em data-tone={mark.tone}>{mark.text}</em>}
      </span>
    </li>
  );
}

/** Every listen of a saved check that holds the word. One that disagrees looks the same as one that agrees. */
function Listens({ check, onPlay }: { check: SavedCheck; onPlay?: ((clip: string) => void) | undefined }) {
  const { words, at, near, seconds, whole, short, verdict } = check;
  const word = words[at]!;
  const lang = htmlLang(check.lang);
  const other = verdict === "unsure" || canMishear(check) ? "unsure" : "wrong";
  const mark = (wrote: SavedCheck["whole"]["wrote"]) =>
    wrote === "meant" ? ({ text: word.roman, tone: "right" } as const)
    : wrote === "near" ? ({ text: near.roman, tone: other } as const)
    : ({ text: t("how.neither"), tone: "none" } as const);
  const line = { words, seconds, at, lang };
  return (
    <>
      <ol className="listens">
        <Lane {...line} whole from={0} to={seconds} held={words.map((_, i) => i)} text={whole.text} roman={whole.roman} mark={mark(whole.wrote)} />
        {short.map((p, i) => <Lane key={i} {...line} from={p.from} to={p.to} held={p.words} text={p.text} roman={p.roman} mark={mark(p.wrote)} />)}
      </ol>
      <p>
        {t("how.count", { n: check.count, k: short.length + 1 })}{" "}
        {verdict === "ok" ? t("ear.clear", { meant: word.roman }) : verdict === "slip" ? t("strip.slip", { meant: word.roman, heard: near.roman }) : t("ear.notHeard", { word: word.roman })}
      </p>
      {onPlay && (
        <button type="button" className="link" onClick={() => onPlay(check.clip)}>
          <Icon name="play" size={18} />
          {t("lab.said")}
        </button>
      )}
    </>
  );
}

function Quiet({ onOpen, children }: { onOpen?: (() => void) | undefined; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (open && onOpen) box.current?.scrollIntoView({ block: "start" });
  }, [open]);
  return (
    <details ref={box} className="why how" onToggle={(e) => {
      setOpen(e.currentTarget.open);
      if (e.currentTarget.open) onOpen?.();
    }}>
      <summary>{t("how.title")}</summary>
      {open && <div className="how-body">{children}</div>}
    </details>
  );
}

function useCheck(find: () => Promise<SavedCheck | null>, key: string) {
  const [check, setCheck] = useState<SavedCheck | null>(null);
  useEffect(() => {
    let gone = false;
    find().then((c) => !gone && setCheck(c), () => {});
    return () => {
      gone = true;
    };
  }, [key]);
  return check;
}

/** The evidence of a clip that is in the app, listen by listen. */
export function HowSaved({ clip, onOpen }: { clip: string; onOpen?: () => void }) {
  return <Quiet onOpen={onOpen}><Saved clip={clip} /></Quiet>;
}
function Saved({ clip }: { clip: string }) {
  const check = useCheck(() => checkOf(clip), clip);
  return check && <><p>{t("how.lead")}</p><Listens check={check} /></>;
}

interface Props {
  word: EarWord;
  report: EarReport;
  /** In a ride the receipt is with the turn, and not with the report. */
  sarvam?: SarvamReceipt | undefined;
  onOpen?: () => void;
  onPlay?: (clip: string) => void;
}

/** The evidence that an answer holds: the whole line, the place of the word, and what the check took. The answer has no text
 *  of its short listens, so it says so, and a saved check shows what they look like. */
export function HowHeard({ onOpen, ...answer }: Props) {
  return <Quiet onOpen={onOpen}><Answer {...answer} /></Quiet>;
}
function Answer({ word, report, sarvam = report.sarvam, onPlay }: Omit<Props, "onOpen">) {
  const check = useCheck(() => checkLike(report.lang, word), `${report.lang} ${word.meant} ${word.verdict}`);
  const words = report.words.map((w) => ({ roman: w.meantRoman, start: w.start, end: w.end }));
  const seconds = Math.max(...words.map((w) => w.end));
  const saaras = sarvam?.cached ? undefined : sarvam?.used.find((u) => u.product === "Saaras");
  const other = word.verdict === "unsure" || canMishear(report) ? "unsure" : "wrong";
  return (
    <>
      <p>{t("how.lead")}</p>
      {seconds > 0 && (
        <ol className="listens">
          <Lane
            whole words={words} seconds={seconds} at={report.words.indexOf(word)} from={0} to={seconds} held={words.map((_, i) => i)} lang={htmlLang(report.lang)}
            text={report.plain ?? report.heard} roman={report.plainRoman}
            mark={word.plainRoman ? { text: word.plainRoman, tone: word.plain === word.meant ? "right" : other } : undefined}
          />
        </ol>
      )}
      {saaras && <p>{t("how.took", { n: saaras.calls, s: (report.ms / 1000).toFixed(1), rupees: rupees(saaras.rupees) })}</p>}
      {check && (
        <>
          <p className="how-saved">{t("how.notKept")}</p>
          <Listens check={check} onPlay={onPlay} />
        </>
      )}
    </>
  );
}
