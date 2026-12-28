import { useEffect, useState, type ReactNode } from "react";
import { t } from "../i18n";
import { Icon } from "./Icon";

/** The meter, and under it how much the price moved. Both take room at the top, so the words of the driver start below them. */
export const MeterBox = ({ children, less }: { children: ReactNode; less?: ReactNode }) => (
  <div className="meter-box">
    <div className="meter">{children}</div>
    {less}
  </div>
);

/** Why the fare is what it is, in a few words. `bad`: it cost something. */
export interface Cause { text: string; bad: boolean }

interface Props {
  asked: number;
  /** The price in his last words, when it is not the price any more. */
  was?: number | undefined;
  who: string;
  saved: number;
  /** These words stand there while he names no price. Without them there is no meter then. */
  none?: string | undefined;
  /** Takes the place of how much the price moved. */
  cause?: Cause | undefined;
  /** The dare: get him below this. */
  goal?: { below: number; done: boolean } | undefined;
}

/** The fare meter. The number rolls to the new price, and says how much it moved. */
export function Meter({ asked, was, who, saved, none, cause, goal }: Props) {
  const [shown, setShown] = useState(asked);
  useEffect(() => {
    if (shown === asked) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = Math.sign(asked - shown) * Math.max(1, Math.round(Math.abs(asked - shown) / 6));
    const timer = setTimeout(() => setShown(still ? asked : shown + step), 45);
    return () => clearTimeout(timer);
  }, [shown, asked]);
  if (!asked && !none) return null;
  return (
    <MeterBox
      less={cause ? (
        <span className="meter-less" data-more={cause.bad || undefined} key={`${asked} ${cause.text}`}>
          {cause.text}
        </span>
      ) : saved !== 0 && (
        <span className="meter-less" data-more={saved > 0 || undefined} key={asked}>
          {t(saved < 0 ? "meter.less" : "meter.more", { n: Math.abs(saved) })}
        </span>
      )}
    >
      <span className="meter-who">{t("meter.asks", { who })}</span>
      {asked ? (
        <span className="meter-digits">
          <span aria-hidden="true">{!!was && was !== asked && <s>₹{was}</s>}₹{shown}</span>
          <span className="sr">{t("meter.rupees", { n: asked })}</span>
        </span>
      ) : (
        <span className="meter-none">{none}</span>
      )}
      {goal && !!asked && (
        <span className="meter-goal" data-done={goal.done || undefined}>
          {goal.done && <><Icon name="check" size={14} />{"\u2060"}</>}
          {t(goal.done ? "meter.done" : "meter.goal", { n: goal.below })}
        </span>
      )}
    </MeterBox>
  );
}
