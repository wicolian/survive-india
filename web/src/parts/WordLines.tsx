import type { ReactNode } from "react";
import type { EarReport, EarWord } from "../contract";
import { inDoubt, canMishear } from "../ear/doubt";
import { plainFor } from "../ear/plain";
import { htmlLang, rich, t } from "../i18n";

interface Props {
  word: EarWord;
  /** The line that the word is from. */
  report: EarReport;
  /** The player just fixed this word. */
  fixed?: boolean;
  /** Tries on this word. After two the advice changes. */
  tries?: number;
  /** One more try told nothing either. The word does not count. */
  dropped?: boolean;
}

/** Whose ear it was. Where it is not proven, the program has the name and the blame, and not the street or the player. */
const heardBy = (report: EarReport, asks: boolean) => t(canMishear(report) ? "try.heard" : asks ? "proof.alone" : "proof.street");

/** The proof for one slip, in three short lines: what was meant, what a normal ear wrote, what the street heard. A normal
 *  ear repairs the word, so nobody tells the learner. The line is not there when the answer does not hold it. */
export function Proof({ word, report }: Pick<Props, "word" | "report">) {
  const lang = htmlLang(report.lang);
  const plain = plainFor(report, word);
  const asks = inDoubt(word);
  const row = (label: string, roman: string | undefined, text: string, meaning: string | undefined, tone: string) => (
    <div data-tone={tone}>
      <dt>{label}</dt>
      <dd>
        {roman && <b>{roman}</b>} <span lang={lang}>{text}</span>{" "}
        {meaning && <i>{meaning}</i>}
      </dd>
    </div>
  );
  return (
    <dl className="proof">
      {row(t("proof.meant"), word.meantRoman, word.meant, word.slip?.meantMeaning, "right")}
      {plain && row(t("proof.plain"), plain.roman, plain.text, plain.repaired && !asks ? t("proof.repaired") : undefined, "plain")}
      {row(heardBy(report, asks), word.heardRoman, word.heard, word.slip?.heardMeaning, asks ? "unsure" : "wrong")}
    </dl>
  );
}

/** A try that did not pass, in a language where the ear can be wrong: what came out, and the player's own ear. */
export function Compare({ word, report }: Pick<Props, "word" | "report">) {
  return (
    <>
      <p>{t("try.compare")}</p>
      {word.heard && word.heard !== word.meant && (
        <p className="tip">
          {t("try.heard")} <b>{word.heardRoman}</b> <span lang={htmlLang(report.lang)}>{word.heard}</span>
        </p>
      )}
    </>
  );
}

/** Why a word is asked for once more. It stands last, under the sounds. */
export const Why = () => (
  <details className="why">
    <summary>{t("ask.why")}</summary>
    <p>{t("ask.because")}</p>
  </details>
);

/** One word and what to do about it. A word in doubt gets no blame. */
export function WordLines({ word, report, fixed = false, tries = 0, dropped = false }: Props) {
  const { lang } = report;
  const say = (roman: string, text: string, tone: "wrong" | "right" | "unsure"): ReactNode => (
    <strong className={tone}>
      {roman} <span lang={htmlLang(lang)}>{text}</span>
    </strong>
  );
  const meant = say(word.meantRoman, word.meant, word.verdict === "unsure" ? "unsure" : "right");
  if (inDoubt(word)) {
    return (
      <>
        <p className="ask">{t("ask.line", { meant: word.meantRoman })}</p>
        {word.slip?.tip && <p className="tip">{word.slip.tip}</p>}
        <Proof word={word} report={report} />
      </>
    );
  }
  if (word.verdict === "slip") {
    const tip = word.slip?.tip;
    return (
      <>
        <Proof word={word} report={report} />
        {tries > 0 ? <p className="tip">{t(tries > 1 ? "ear.takesTime" : "slip.notYet")}</p> : tip && <p className="tip">{tip}</p>}
      </>
    );
  }
  if (word.verdict === "missing")
    return (
      <>
        <p>{rich("ear.missing", { meant })}</p>
        <p className="tip">{t("ear.missingTip")}</p>
      </>
    );
  if (dropped) return <p>{t("ask.dropped")}</p>;
  if (word.verdict === "unsure")
    return (
      <>
        <p>{rich("ear.unsure", { meant })}</p>
        <p className="tip">{t("ear.unsureTip", { meant: word.meantRoman })}</p>
      </>
    );
  return <p>{rich(fixed ? "ear.fixed" : "ear.clear", { meant })}</p>;
}
