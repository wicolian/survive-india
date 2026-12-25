import { useEffect, useState } from "react";
import { t } from "../i18n";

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
    <div className="meter">
      <span className="meter-who">{t("meter.asks", { who })}</span>
      <span className="meter-digits">
        <span aria-hidden="true">₹{shown}</span>
        <span className="sr">{t("meter.rupees", { n: asked })}</span>
      </span>
      {saved !== 0 && (
        <span className="meter-less" data-more={saved > 0 || undefined} key={asked}>
          {t(saved < 0 ? "meter.less" : "meter.more", { n: Math.abs(saved) })}
        </span>
      )}
    </div>
  );
}
