import { useEffect, useState, type ReactNode } from "react";
import { t } from "../i18n";

/** The meter, and under it how much the price moved. Both take room at the top, so the words of the driver start below them. */
export const MeterBox = ({ children, less }: { children: ReactNode; less?: ReactNode }) => (
  <div className="meter-box">
    <div className="meter">{children}</div>
    {less}
  </div>
);

/** The fare meter. The number rolls to the new price, and says how much it moved. */
export function Meter({ asked, who, saved }: { asked: number; who: string; saved: number }) {
  const [shown, setShown] = useState(asked);
  useEffect(() => {
    if (shown === asked) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = Math.sign(asked - shown) * Math.max(1, Math.round(Math.abs(asked - shown) / 6));
    const timer = setTimeout(() => setShown(still ? asked : shown + step), 45);
    return () => clearTimeout(timer);
  }, [shown, asked]);
  if (!asked) return null;
  return (
    <MeterBox
      less={saved !== 0 && (
        <span className="meter-less" data-more={saved > 0 || undefined} key={asked}>
          {t(saved < 0 ? "meter.less" : "meter.more", { n: Math.abs(saved) })}
        </span>
      )}
    >
      <span className="meter-who">{t("meter.asks", { who })}</span>
      <span className="meter-digits">
        <span aria-hidden="true">₹{shown}</span>
        <span className="sr">{t("meter.rupees", { n: asked })}</span>
      </span>
    </MeterBox>
  );
}
