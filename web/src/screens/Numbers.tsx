import type { Lang } from "../contract";
import { useGame } from "../game/live";
import { languageName, t } from "../i18n";

/** What lab/bench/measure.py --write leaves behind. Shares are 0 to 1. */
interface Tally {
  spoken: number;
  caughtByLine: number | null;
  caughtByEar: number | null;
  wordsSaidRight: number;
  falseAlarmsByEar: number | null;
}
interface Bench {
  made: string;
  languages: (Tally & { lang: Lang })[];
  all: Tally;
}

const BENCH = Object.values(import.meta.glob<Bench>("../../../lab/bench/report.json", { eager: true, import: "default" }))[0];

/** The first test, 25 Dec, for the time before the bench has a report. Its limits are in lab/strict-ear/RESULTS.md. */
const DAY_ONE = { slips: 24, forgiven: 17, alone: [11, 14] as const };

const whole = (share: number | null) => Math.round((share ?? 0) * 100);

export function Numbers() {
  const { state } = useGame();
  if (!BENCH) {
    const { slips, forgiven, alone } = DAY_ONE;
    return (
      <section>
        <h2>{t("numbers.title")}</h2>
        <p><a href="https://github.com/wicolian/survive-india/blob/main/lab/strict-ear/RESULTS.md">First Kannada test with computer voices</a></p>
        <dl className="bars">
          <Bar label={t("numbers.whole")} share={(slips - forgiven) / slips} says={t("numbers.of", { a: slips - forgiven, of: slips })} />
          <Bar
            label={t("numbers.alone")}
            share={alone[0] / slips}
            upTo={alone[1] / slips}
            says={t("numbers.range", { a: alone[0], b: alone[1], of: slips })}
          />
        </dl>
        <p className="note">{t("numbers.limits")}</p>
      </section>
    );
  }
  const { all, languages, made } = BENCH;
  return (
    <section>
      <h2>{t("numbers.title")}</h2>
      <p><a href="https://github.com/wicolian/survive-india/blob/main/lab/bench/REPORT.md">Computer voice test</a> ({made})</p>
      <p>{t("numbers.what", { n: all.spoken })}</p>
      <dl className="bars">
        <Bar label={t("numbers.plain")} share={all.caughtByLine ?? 0} says={`${whole(all.caughtByLine)}%`} quiet />
        <Bar label={t("numbers.ear")} share={all.caughtByEar ?? 0} says={`${whole(all.caughtByEar)}%`} />
      </dl>
      <p>{t("numbers.alarms", { n: all.wordsSaidRight, p: ((all.falseAlarmsByEar ?? 0) * 100).toFixed(1) })}</p>
      {languages.length > 1 && (
        <dl className="bars by-language">
          {languages.map((l) => (
            <Bar key={l.lang} label={languageName(l.lang, state.ui)} share={l.caughtByEar ?? 0} says={`${whole(l.caughtByEar)}%`} />
          ))}
        </dl>
      )}
      <p className="note">{t("numbers.bench", { made })}</p>
    </section>
  );
}

interface BarProps {
  label: string;
  /** 0 to 1. */
  share: number;
  /** The best case, when the result is a range. */
  upTo?: number;
  says: string;
  lang?: string;
  /** The thing we compare with. */
  quiet?: boolean;
}

function Bar({ label, share, upTo, says, lang, quiet }: BarProps) {
  return (
    <div className="bar" data-quiet={quiet || undefined}>
      <dt lang={lang}>{label}</dt>
      <dd>
        <span className="bar-track" aria-hidden="true">
          {upTo && <span className="bar-maybe" style={{ width: `${upTo * 100}%` }} />}
          <span className="bar-fill" style={{ width: `${share * 100}%` }} />
        </span>
        <span className="bar-says">{says}</span>
      </dd>
    </div>
  );
}
