import { use, useEffect, useState } from "react";
import type { SarvamReceipt, SarvamUse } from "../contract";
import { useGame } from "../game/live";
import { t } from "../i18n";
import { WatchContext } from "../watch/context";
import { Icon } from "./Icon";

const COUNT: Partial<Record<SarvamUse["product"], "made.listens" | "made.lines" | "made.answers">> = {
  Saaras: "made.listens",
  Bulbul: "made.lines",
  "Sarvam 105B": "made.answers",
};

const rupees = (n: number) => (n < 0.005 ? "< ₹0.01" : `₹${n.toFixed(2)}`);

/** What an answer used at Sarvam: one quiet line that opens. */
export function Made({ of, title }: { of: SarvamReceipt; title: "made.ride" | "made.line" }) {
  if (of.cached) return <p className="made kept">{t("made.kept")}</p>;
  if (!of.used.length && !of.voice) return null;
  return (
    <details className="made">
      <summary>
        {t(title, { rupees: rupees(of.rupees) })}
        <Icon name="down" size={16} />
      </summary>
      {of.voice && <p>{t("file.voice")} / {of.voice}</p>}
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
    </details>
  );
}

/** The whole ride. No answer, no line. */
export function RideMade() {
  const { game, state } = useGame();
  const watching = use(WatchContext) !== null;
  const session = state.turn?.session;
  const [of, setOf] = useState<SarvamReceipt | null>(null);
  useEffect(() => {
    if (watching || !session) return;
    let gone = false;
    game.net.receipt(session).then((r) => !gone && setOf(r), () => {});
    return () => {
      gone = true;
    };
  }, [game, session, watching]);
  return of && <Made of={of} title="made.ride" />;
}
