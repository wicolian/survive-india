import type { Lang } from "../contract";
import { canMishear } from "../ear/doubt";
import { htmlLang } from "../i18n";
import { Icon } from "../parts/Icon";
import type { Kept } from "./box";
import "./moment.css";

interface Row {
  label: string;
  roman: string;
  text: string;
  meaning?: string | undefined;
}
type Which = "first" | "last";
interface Rows {
  lang: Lang;
  first: Row & { tone: "wrong" | "unsure" };
  last: Row & { tone?: "wrong" | "unsure" | "right" };
}

/** One word, said two times, in the order of the tries. Each button plays its own sound: the proof is what the player hears. */
export function TwoTakes({ lang, first, last, title, playing, onPlay, busy = false }: Rows & { title?: string; busy?: boolean; playing: Which | null; onPlay: (which: Which) => void }) {
  const row = (which: Which, { label, roman, text, meaning }: Row, tone: string) => {
    const on = playing === which;
    return (
      <button type="button" data-tone={tone} disabled={busy} aria-pressed={on} onClick={() => onPlay(which)}>
        <Icon name={on ? "stop" : "play"} size={20} />
        <span>
          <small>{label}</small>
          <b>{roman}</b> <span lang={htmlLang(lang)}>{text}</span> {meaning && <i>{meaning}</i>}
        </span>
      </button>
    );
  };
  return (
    <div className="moment" {...(title && { role: "group", "aria-label": title })}>
      {row("first", first, first.tone)}
      {row("last", last, last.tone ?? "right")}
    </div>
  );
}

/** "26 December", like the days of the account. */
export const dayName = (ms: number, ui: Lang) =>
  new Intl.DateTimeFormat(`${htmlLang(ui)}-IN-u-nu-latn`, { day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(ms);

/** The two takes of a kept word. Where one word alone can be misheard, the first one only "sounded like" the other word. */
export function rowsOf(k: Kept, ui: Lang, last: string, sounded: (day: string) => string): Rows {
  const soft = canMishear(k);
  const day = dayName(k.missed.at, ui);
  return {
    lang: k.lang,
    first: { label: soft ? sounded(day) : day, roman: k.heardRoman, text: k.heard, meaning: k.heardMeaning, tone: soft ? "unsure" : "wrong" },
    last: { label: last, roman: k.meantRoman, text: k.meant, meaning: k.meantMeaning },
  };
}
