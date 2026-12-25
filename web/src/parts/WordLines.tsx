import type { ReactNode } from "react";
import type { EarWord, Lang } from "../contract";
import { htmlLang, rich, t } from "../i18n";

interface Props {
  word: EarWord;
  lang: Lang;
  who: string;
  /** The player just fixed this word. */
  fixed?: boolean;
  /** Tries on this word. After two the advice changes. */
  tries?: number;
}

/** One word in plain sentences: what was heard, what you meant, how to fix it. */
export function WordLines({ word, lang, who, fixed = false, tries = 0 }: Props) {
  const say = (roman: string, text: string, tone: "wrong" | "right" | "unsure"): ReactNode => (
    <strong className={tone}>
      {roman} <span lang={htmlLang(lang)}>{text}</span>
    </strong>
  );
  const meant = say(word.meantRoman, word.meant, word.verdict === "unsure" ? "unsure" : "right");
  if (word.verdict === "slip") {
    const heard = say(word.heardRoman, word.heard, "wrong");
    const { heardMeaning, meantMeaning, tip } = word.slip ?? {};
    return (
      <>
        <p>{heardMeaning ? rich("ear.heardMeaning", { who, heard, meaning: heardMeaning }) : rich("ear.heard", { who, heard })}</p>
        <p>{meantMeaning ? rich("ear.meantMeaning", { meant, meaning: meantMeaning }) : rich("ear.meant", { meant })}</p>
        {tries >= 2 ? <p className="tip">{t("ear.takesTime")}</p> : tip && <p className="tip">{tip}</p>}
      </>
    );
  }
  if (word.verdict === "missing")
    return (
      <>
        <p>{rich("ear.missing", { who, meant })}</p>
        <p className="tip">{t("ear.missingTip")}</p>
      </>
    );
  if (word.verdict === "unsure")
    return (
      <>
        <p>{rich("ear.unsure", { meant })}</p>
        <p className="tip">{t("ear.unsureTip")}</p>
      </>
    );
  return <p>{rich(fixed ? "ear.fixed" : "ear.clear", { meant })}</p>;
}
