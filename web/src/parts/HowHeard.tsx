import { use, useEffect, useRef, useState, type ReactNode } from "react";
import type { EarReport, EarWord, SarvamReceipt } from "../contract";
import { canMishear } from "../ear/doubt";
import { checkLike, checkOf, evidence, type Evidence, type SavedCheck } from "../ear/listens";
import { htmlLang, t } from "../i18n";
import { useGame } from "../game/live";
import { WatchContext } from "../watch/context";
import { Icon } from "./Icon";
import { rupees } from "./Made";

/** With more words than this, a phone has no room for them in a bar. The text under it has them all. */
const ROOM = 12;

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
  /** How Saaras was asked, in the words of its API. The same piece can be heard in both ways. */
  mode?: "transcribe" | "verbatim";
  /** No answer came for this piece. */
  failed?: boolean | undefined;
  /** The word that stands in the text. */
  mark?: { text: string; tone: "right" | "wrong" | "unsure" | "none"; lang?: string } | undefined;
}

/** One listen: the piece of the line that was sent, at its place in the line, and what Saaras wrote for it. */
function Lane({ words, seconds, at, from, to, held, text, roman, lang, whole, mode, failed, mark }: LaneProps) {
  const time = whole ? t("how.whole") : t("how.from", { from: from.toFixed(2), to: to.toFixed(2) }).replace(/(\d) (?=\S+$)/, "$1\u00a0");
  return (
    <li>
      <span className="listen-line" aria-hidden="true">
        <span className="listen-piece" data-failed={failed} style={{ left: pct(from, seconds), width: pct(to - from, seconds) }} />
        {held.map((i) => {
          const w = words[i]!;
          // A word that was not heard has no place in the clip.
          return w.end > w.start && (
            <span key={i} data-at={i === at || undefined} style={{ left: pct(w.start, seconds), width: pct(w.end - w.start, seconds) }}>
              {(i === at || words.length <= ROOM) && w.roman}
            </span>
          );
        })}
      </span>
      <span className="sr listen-summary">{time}: {held.map((i) => words[i]!.roman).join(" ")}. </span>
      <span className="listen-wrote">
        <small><span aria-hidden="true">{time}</span>{mode && <span>{t(`how.${mode}`)}</span>}</small>
        <span>
          {roman && <b>{roman}</b>} <span lang={lang}>{text}</span>
        </span>
        {mark && <em data-tone={mark.tone} lang={mark.lang}>{mark.text}</em>}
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

/** The listens of this recording. A listen that disagrees or failed stands there like the others. */
function Own({ found, word, report, took }: { found: Evidence; word?: EarWord | undefined; report: EarReport; took: string | null }) {
  const { words, seconds, at, count, shown } = found;
  const lang = htmlLang(report.lang);
  const other = word?.verdict !== "slip" || canMishear(report) ? "unsure" : "wrong";
  const mark = ({ says, own, words: held }: Evidence["shown"][number]) =>
    says === "meant" ? ({ text: word ? word.meantRoman : held.length > 1 ? t("how.all") : words[held[0]!]!.roman, tone: "right" } as const)
    : says === "near" ? ({ text: word!.heardRoman, tone: other } as const)
    : says === "other" ? ({ text: own!, tone: other, lang } as const)
    : says === "neither" ? ({ text: t(word?.verdict === "slip" ? "how.neither" : word || held.length < 2 ? "how.other" : "how.some"), tone: "none" } as const)
    : ({ text: t(says === "failed" ? "how.failed" : "how.nothing"), tone: "none" } as const);
  return (
    <>
      <ol className="listens">
        {shown.map((l, i) => (
          <Lane
            key={i} words={words} seconds={seconds} at={at} whole={l === shown[0]} from={l.from} to={l.to} held={l.words}
            text={l.text} roman={l.roman} lang={lang} mode={l.mode} failed={l.failed} mark={mark(l)}
          />
        ))}
      </ol>
      <p>
        {at < 0 ? t("how.countAll", { n: count }) : t("how.count", { n: count, k: shown.length })} {took}
      </p>
    </>
  );
}

interface Props {
  /** The word that the evidence is about. None: every listen of the line. */
  word?: EarWord | undefined;
  report: EarReport;
  /** In a ride the receipt is with the turn, and not with the report. */
  sarvam?: SarvamReceipt | undefined;
  onOpen?: () => void;
  onPlay?: (clip: string) => void;
}

/** The evidence that an answer holds: every listen, at its place, with what Saaras wrote. */
export function HowHeard({ onOpen, ...answer }: Props) {
  return <Quiet onOpen={onOpen}><Answer {...answer} /></Quiet>;
}
/** The same evidence, open, for an answer that is on the screen to show it. */
export const Heard = (answer: Omit<Props, "onOpen">) => <div className="how-body"><Answer {...answer} /></div>;
function Answer({ word, report, sarvam = report.sarvam, onPlay }: Omit<Props, "onOpen">) {
  const saaras = sarvam?.cached ? undefined : sarvam?.used.find((u) => u.product === "Saaras");
  const found = evidence(report, word);
  if (!found) return word ? <Older word={word} report={report} saaras={saaras} onPlay={onPlay} /> : null;
  // The time and the price are of the line. A word that was said once more is a check of its own.
  const took = saaras && !word?.listens ? t("how.cost", { s: (report.ms / 1000).toFixed(1), rupees: rupees(saaras.rupees) }) : null;
  return <><p>{t("how.lead")}</p><Own found={found} word={word} report={report} took={took} /></>;
}

/** An answer from before the listens were in it, for example one that was kept. It says so, and a saved check shows what they look like.
 *  Not in the recorded ride: there another recording would look like the reason for this answer. */
function Older({ word, report, saaras, onPlay }: { word: EarWord; report: EarReport; saaras: SarvamReceipt["used"][number] | undefined; onPlay: Props["onPlay"] }) {
  const { state } = useGame();
  const watching = use(WatchContext) !== null;
  const check = useCheck(async () => (watching ? null : checkLike(report.lang, word)), `${report.lang} ${word.meant} ${word.verdict}`);
  const words = report.words.map((w) => ({ roman: w.meantRoman, start: w.start, end: w.end }));
  const seconds = Math.max(...words.map((w) => w.end));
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
      {watching && <p>{t("watch.noCuts")} {state.screen === "street" && t("watch.cutsLater")}</p>}
      {check && (
        <>
          <p className="how-saved">{t("how.notKept")}</p>
          <Listens check={check} onPlay={onPlay} />
        </>
      )}
    </>
  );
}
