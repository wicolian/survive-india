import { useState } from "react";
import type { ApiKey, Usage } from "./api";
import { dayName, many, rupees } from "./words";

const DAYS = 30;
interface Day {
  day: string;
  calls: number;
  seconds: number;
  rupees: number;
}

/** The last 30 days, all keys together. Days without a call are there too, with nothing in them. */
function fill(usage: Usage): Day[] {
  const last = new Date(`${usage.today}T00:00:00Z`).getTime();
  const days = Array.from({ length: DAYS }, (_, i) => ({ day: new Date(last - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10), calls: 0, seconds: 0, rupees: 0 }));
  const by = new Map(days.map((d) => [d.day, d]));
  for (const u of usage.days) {
    const d = by.get(u.day);
    if (!d) continue;
    d.calls += u.calls;
    d.seconds += u.seconds;
    d.rupees += u.rupees;
  }
  return days;
}

/** The next round number for the top of the scale: 5, 10, 20, 50, 100 and so on. */
function roof(n: number): number {
  const ten = 10 ** Math.floor(Math.log10(Math.max(n, 5)));
  return [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= n && k >= 5)!;
}

const said = (d: Day) => `${dayName(d.day)}: ${many(d.calls, "check")}, ${Math.round(d.seconds)} seconds of sound, ${rupees(d.rupees)}`;

export function UsageChart({ usage, keys }: { usage: Usage; keys: ApiKey[] }) {
  const days = fill(usage);
  const [at, setAt] = useState<number | null>(null);
  const total = days.reduce((n, d) => n + d.calls, 0);
  const top = roof(Math.max(...days.map((d) => d.calls)));
  const names = new Map(keys.map((k) => [k.id, k.name]));
  const several = new Set(usage.days.map((d) => d.key)).size > 1;
  const shown = at === null ? null : days[at]!;

  if (!total) return <p>No check yet. The first call with a key shows here.</p>;
  return (
    <>
      <figure className="use">
        <figcaption>
          Checks for each day, last 30 days. <b>{many(total, "check")}</b> together.
        </figcaption>
        <div className="use-plot" onPointerLeave={() => setAt(null)}>
          <span className="use-line" style={{ bottom: "100%" }}>{top}</span>
          <span className="use-line" style={{ bottom: "50%" }}>{top / 2}</span>
          <span className="use-line" style={{ bottom: 0 }}>0</span>
          <div className="use-bars" aria-hidden="true">
            {days.map((d, i) => (
              <span key={d.day} data-on={at === i || undefined} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
                <i style={{ height: `${(d.calls / top) * 100}%` }} />
              </span>
            ))}
          </div>
          {shown && at !== null && (
            <p className="use-tip" style={{ left: `clamp(5.5rem, ${((at + 0.5) / DAYS) * 100}%, calc(100% - 5.5rem))` }}>
              <b>{many(shown.calls, "check")}</b>
              {dayName(shown.day)}
              {shown.calls > 0 && (
                <span>
                  {Math.round(shown.seconds)} s of sound, {rupees(shown.rupees)}
                </span>
              )}
            </p>
          )}
        </div>
        <div className="use-ends" aria-hidden="true">
          <span>{dayName(days[0]!.day)}</span>
          <span>today</span>
        </div>
        <p className="sr">{days.filter((d) => d.calls).map(said).join(". ")}</p>
      </figure>
      <details className="use-table">
        <summary>Show as a table</summary>
        <div className="table" tabIndex={0} role="region" aria-label="Checks for each day and key">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {several && <th scope="col">Key</th>}
                <th scope="col">Checks</th>
                <th scope="col">Seconds</th>
                <th scope="col">Cost</th>
              </tr>
            </thead>
            <tbody>
              {usage.days.map((d) => (
                <tr key={d.day + d.key}>
                  <th scope="row">{dayName(d.day)}</th>
                  {several && <td>{names.get(d.key) ?? "A deleted key"}</td>}
                  <td>{d.calls}</td>
                  <td>{Math.round(d.seconds)}</td>
                  <td>{rupees(d.rupees)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
