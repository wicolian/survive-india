import { use, useEffect, useState } from "react";
import type { SarvamReceipt, SarvamUse } from "../contract";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { WatchContext } from "../watch/context";
import { Icon } from "./Icon";
import { KeyLink } from "./OwnKey";

const COUNT: Partial<Record<SarvamUse["product"], "made.listens" | "made.lines" | "made.answers">> = {
  Saaras: "made.listens",
  Bulbul: "made.lines",
  "Sarvam 105B": "made.answers",
};

export const rupees = (n: number) => (n < 0.005 ? "< ₹0.01" : `₹${n.toFixed(2)}`);

/** What an answer used at Sarvam: one quiet line that opens. */
export function Made({ of, title }: { of: SarvamReceipt; title: "made.ride" | "made.line" }) {
  if (of.cached) return <p className="made kept">{t("made.kept")}</p>;
  if (!of.used.length) return null;
  return (
    <details className="made">
      <summary>
        {t(title, { rupees: rupees(of.rupees) })}
        <Icon name="down" size={16} />
      </summary>
      <Used of={of} />
    </details>
  );
}

function Used({ of }: { of: SarvamReceipt }) {
  return (
    <>
      <dl>
        {of.used.map((u) => (
          <div key={u.product}>
            <dt>{u.product}</dt>
            <dd>{t(COUNT[u.product] ?? "made.calls", { n: u.calls })}</dd>
            <dd>{rupees(u.rupees)}</dd>
          </div>
        ))}
      </dl>
      <p>{t("made.note")}</p>
    </>
  );
}

/** The receipt of the ride so far. It is read again after each answer. Reading it calls nothing at Sarvam. */
function useReceipt(): SarvamReceipt | null {
  const { game, state } = useGame();
  const watching = use(WatchContext) !== null;
  const session = state.turn?.session;
  const [of, setOf] = useState<SarvamReceipt | null>(null);
  useEffect(() => {
    if (watching || !session) return setOf(null);
    let gone = false;
    game.net.receipt(session).then((r) => !gone && setOf(r), () => {});
    return () => {
      gone = true;
    };
  }, [game, session, watching, state.turn, state.ear?.tries]);
  return of;
}

/** The whole ride. No answer, no line. */
export function RideMade() {
  const of = useReceipt();
  return of && <Made of={of} title="made.ride" />;
}

/** While you talk: what the ride has used at Sarvam so far. It opens to show each product. */
export function RideMeter() {
  const of = useReceipt();
  if (!of?.used.length) return null;
  return (
    // A new sum makes a new line, so an open list closes when the next answer comes.
    <details key={of.rupees} className="burn made">
      <summary aria-label={t("made.ride", { rupees: rupees(of.rupees) })}>
        Sarvam <b>{rupees(of.rupees)}</b>
      </summary>
      <div className="burn-list">
        <Used of={of} />
        <KeyLink />
      </div>
    </details>
  );
}
