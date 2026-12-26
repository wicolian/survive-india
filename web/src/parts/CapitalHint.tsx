import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";

const key = "street.capitals";
let seen = false;

function alreadySeen() {
  try {
    return seen || localStorage.getItem(key) === "1";
  } catch {
    return seen;
  }
}

/** Only a capital inside a word is a pronunciation cue. Keep it for this line, including rerenders. */
export function CapitalHint({ text }: { text: string }) {
  const letter = text.match(/[a-z]([LTDN])/)?.[1];
  return letter ? <Hint key={text} letter={letter} /> : null;
}

function Hint({ letter }: { letter: string }) {
  const [hidden] = useState(alreadySeen);
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!line.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      seen = true;
      try {
        localStorage.setItem(key, "1");
      } catch {
        // Storage is blocked. Remember it for this visit.
      }
    });
    observer.observe(line.current);
    return () => observer.disconnect();
  }, []);
  return hidden ? null : <p ref={line} className="note">{t("sound.capital", { letter })}</p>;
}
