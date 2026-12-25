import { useState } from "react";

/** These run away along the kerb. The rest turn once and go up. The same list as the 3D street. */
const RUNS = new Set(["lizard", "rat", "cat", "tiger", "cow", "bull", "horse", "bird", "peacock", "snake", "beetle", "car", "crowd", "stool", "tooth", "tyre"]);

/** The thing that the street heard, for the still picture: it lands in front of the driver, and it leaves when the word
 *  is right. The pictures are the things of the 3D street, made by scripts/things.html. One loads when it is needed. */
export function Thing({ kind }: { kind: string | null }) {
  const [here, setHere] = useState(kind);
  const [seen, setSeen] = useState(false);
  if (kind && kind !== here) {
    setHere(kind);
    setSeen(false);
  }
  if (!here) return null;
  const how = kind ? (seen ? "in" : "wait") : seen ? (RUNS.has(here) ? "run" : "up") : "wait";
  return (
    <g className="thing" data-how={how} onAnimationEnd={(e) => e.target === e.currentTarget && !kind && setHere(null)}>
      <ellipse cx="418" cy="606" rx="112" ry="11" fill="#0b070d" opacity="0.6" />
      <path className="thing-lines" d="M286 452l-28-16M306 386l-22-26M372 344l-8-32M466 344l8-32M532 386l22-26M552 452l28-16" />
      <image key={here} href={`/things/${here}.webp`} x="288" y="348" width="260" height="260" onLoad={() => setSeen(true)} onError={() => setHere(null)} />
    </g>
  );
}
