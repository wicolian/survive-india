import { t } from "../i18n";

/** The first test, 25 Dec. The numbers and their limits are in lab/strict-ear/RESULTS.md.
 *  lab/bench/report.json replaces them when it exists. */
const DAY_ONE = { slips: 24, forgiven: 17, alone: [11, 14] as const };

export function Numbers() {
  const { slips, forgiven, alone } = DAY_ONE;
  return (
    <section>
      <h2>{t("numbers.title")}</h2>
      <dl className="bars">
        <Bar label={t("numbers.whole")} caught={slips - forgiven} of={slips} />
        <Bar label={t("numbers.alone")} caught={alone[0]} upTo={alone[1]} of={slips} />
      </dl>
      <p className="note">{t("numbers.limits")}</p>
    </section>
  );
}

export function Bar({ label, caught, upTo, of }: { label: string; caught: number; upTo?: number; of: number }) {
  return (
    <div className="bar">
      <dt>{label}</dt>
      <dd>
        <span className="bar-track" aria-hidden="true">
          {upTo && <span className="bar-maybe" style={{ width: `${(upTo / of) * 100}%` }} />}
          <span className="bar-fill" style={{ width: `${(caught / of) * 100}%` }} />
        </span>
        <span className="bar-says">{upTo ? t("numbers.range", { a: caught, b: upTo, of }) : t("numbers.of", { a: caught, of })}</span>
      </dd>
    </div>
  );
}
