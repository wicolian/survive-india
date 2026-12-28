import type { ReactNode } from "react";
import type { Lang, Line } from "../contract";
import { cuesOf, gapAt } from "../game/store";
import { htmlLang, t } from "../i18n";

/** `word`: a gap with sounds in it is as wide as the word, so that one more sound does not move the line. */
const gap = (inGap: string, word = "", onTap?: () => void) => (
  <mark key="gap" className="gap" style={inGap === "?" ? undefined : { minWidth: `${word.length * 0.56 + 1}em` }}>
    {onTap ? <button type="button" onClick={onTap} aria-label={`${inGap} ${t("back.more")}`}>{inGap}</button> : inGap}
  </mark>
);

/** Words of a line, with a gap where the player finds the word alone. */
export function withGap(line: Line, text: string, inGap = "?", onTap?: () => void): ReactNode[] {
  const at = gapAt(line);
  return text.split(" ").flatMap((w, i) => [i ? " " : "", i === at ? gap(inGap, w, onTap) : w]);
}

/** The first sound of the word in the gap, and one more for each tap: a cue for who has no meaning to go by. */
export const cueOf = (line: Line, taps = 0) => `${cuesOf(line)[taps] ?? ""}…`;

/** What the line means. The meaning of the word in the gap is marked, and the word itself is never given away here. */
export function meansWithGap(line: Line, word: string | undefined): ReactNode {
  const { meaning } = line, roman = line.roman.split(" ")[gapAt(line)]!.replace(/[,.?!]+$/, "");
  const cut = (what: string, put: ReactNode) => {
    const at = meaning.toLowerCase().indexOf(what.toLowerCase());
    return at < 0 ? null : <>{meaning.slice(0, at)}{put}{meaning.slice(at + what.length)}</>;
  };
  const at = word ? meaning.toLowerCase().indexOf(word.toLowerCase()) : -1;
  return cut(roman, gap("?")) ?? (word && cut(word, <mark key="word">{meaning.slice(at, at + word.length)}</mark>)) ?? meaning;
}

interface Props {
  say: Line[];
  at: number;
  lang: Lang;
  /** The app is in the language of the street: a meaning would say the same thing twice. */
  native: boolean;
  gapped: (line: Line) => boolean;
  onPick: (i: number) => void;
}

/** All the answers at once, by what they mean. The next tap picks one. */
export const Choices = ({ say, at, lang, native, gapped, onPick }: Props) => (
  <ul className="choices" aria-label={t("street.youCanSay")}>
    {say.map((line, i) => (
      <li key={line.id}>
        <button type="button" aria-pressed={i === at} onClick={() => onPick(i)}>
          {native ? <b lang={htmlLang(lang)}>{line.text}</b> : <b>{gapped(line) ? meansWithGap(line, undefined) : line.meaning}</b>}
          <span>{gapped(line) ? withGap(line, line.roman, cueOf(line)) : line.roman}</span>
        </button>
      </li>
    ))}
  </ul>
);
