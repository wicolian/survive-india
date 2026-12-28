import { useEffect, useRef, type Ref } from "react";
import { t } from "../i18n";
import type { Spot } from "./read";
import type { Tongue } from "./tongues";

type Point = readonly [x: number, y: number];
const CORNER: Point = [180, 146];
const AT: Record<Spot, Point> = { gate: [180, 236], temple: [180, 178], pump: [288, 146], turned: [132, 146], bakery: [78, 146] };
const onRoad = (p: Point) => p[1] === CORNER[1];

/** Around the corner, never across the houses. */
function route(from: Point, to: Point): Point[] {
  return onRoad(from) === onRoad(to) ? [from, to] : [from, CORNER, to];
}
const heading = ([x, y]: Point, [toX, toY]: Point) => (toX < x ? -90 : toX > x ? 90 : toY > y ? 180 : 0);
const css = ([x, y]: Point, turn: number) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;

/** Roofs around the two streets. The drawing goes on past its own frame, so a wide window has no edge. */
const ROOFS = [
  [-640, -60, 150, 176], [-470, -60, 190, 176], [-260, -60, 120, 176], [-120, -60, 118, 176], [362, -60, 130, 176], [512, -60, 190, 176], [722, -60, 150, 176], [892, -60, 180, 176],
  [-640, 176, 210, 150], [-410, 176, 130, 150], [-260, 176, 180, 150], [-60, 176, 88, 150], [214, 176, 140, 150], [374, 176, 180, 150], [574, 176, 120, 150], [714, 176, 200, 150],
  [-640, 346, 260, 220], [-360, 346, 200, 220], [-140, 346, 300, 220], [200, 346, 220, 220], [440, 346, 260, 220], [720, 346, 300, 220],
  [-640, -300, 240, 220], [-380, -300, 170, 220], [-190, -300, 260, 220], [90, -300, 200, 220], [310, -300, 240, 220], [570, -300, 200, 220], [790, -300, 280, 220],
] as const;

function Board({ x, y, own, said, lang }: { x: number; y: number; own: string; said: string; lang: string }) {
  return (
    <g transform={`translate(${x} ${y})`} textAnchor="middle">
      <rect x="-52" y="0" width="104" height="39" rx="6" className="line-board" />
      {/* The page can be in the language of the call. Then one word is enough. */}
      <text y={own === said ? 25 : 16} className="line-own" lang={lang}>
        {own}
      </text>
      {own !== said && (
        <text y="32" className="line-said">
          {said}
        </text>
      )}
    </g>
  );
}

/** Keep the detour visible even when the return trip retraces the same street. */
function Trail({ path }: { path: Spot[] }) {
  const points = path.flatMap((spot, i) => i ? route(AT[path[i - 1]!], AT[spot]).slice(1) : [AT[spot]]);
  const [x, y] = points[0]!;
  return (
    <g className="line-trail">
      <polyline points={points.map((p) => p.join(",")).join(" ")} />
      <circle cx={x} cy={y} r="5" />
      {path.includes("pump") && (
        <>
          <path d="M180 146H288" className="line-detour" />
          <path d="M282 140l12 12m0-12-12 12" />
        </>
      )}
    </g>
  );
}

/** What Manju sees: four places, two streets, and his auto. It moves only when he has understood something. */
export function Map({ at, spot, talks, tongue, path }: { path?: Spot[]; at: Ref<HTMLDivElement>; spot: Spot; talks: "manju" | "you" | null; tongue: Tongue }) {
  const lang = tongue.lang.slice(0, 2);
  const auto = useRef<SVGGElement>(null);
  const last = useRef<{ spot: Spot; turn: number }>({ spot: "gate", turn: 0 });

  useEffect(() => {
    const from = last.current;
    if (!auto.current || from.spot === spot) return;
    const points = route(AT[from.spot], AT[spot]);
    const frames = [{ transform: css(points[0]!, from.turn), offset: 0 }];
    const legs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]));
    const all = legs.reduce((a, b) => a + b, 0);
    let gone = 0;
    let turn = from.turn;
    legs.forEach((leg, i) => {
      turn = heading(points[i]!, points[i + 1]!);
      frames.push({ transform: css(points[i]!, turn), offset: Math.min(0.96, gone / all + 0.08) });
      gone += leg;
      frames.push({ transform: css(points[i + 1]!, turn), offset: gone / all });
    });
    last.current = { spot, turn };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    auto.current.animate(frames, { duration: still ? 0 : 500 + all * 9, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" });
  }, [spot]);

  return (
    <div ref={at} className="line-map" data-talks={talks ?? undefined} data-found={spot === "bakery" || undefined} aria-hidden="true">
      <svg viewBox="0 0 360 262">
        <defs>
          <linearGradient id="line-beam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.75" />
            <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ROOFS.map(([x, y, w, h], i) => (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} rx="10" className="line-roof" />
            <rect x={x + 14 + ((i * 37) % 50)} y={y + 22 + ((i * 53) % 80)} width="16" height="12" rx="2" className="line-tank" />
          </g>
        ))}
        <path d="M-640 146H1080M180 146V600" className="line-road" />
        <path d="M-640 146H156M204 146H1080M180 176V600" className="line-dash" />

        {path && <Trail path={path} />}

        {/* Temple, straight ahead: the tower, tier on tier */}
        <g transform="translate(180 70)">
          <path d="M-34 0h68l-7-16h-54ZM-25-18h50l-6-14h-38ZM-17-34h34l-5-12h-24ZM-10-48h20l-4-10h-12Z" className="line-temple" />
          <path d="M-7 0v-12a7 7 0 0 1 14 0V0Z" fill="#ffd98a" />
          <circle cy="-62" r="4" fill="#f7c51e" />
        </g>
        <Board x={180} y={74} lang={lang} own={tongue.boards.temple} said={t("manju.temple")} />

        {/* Bakery, to the left: a striped awning, and light under it */}
        <g transform="translate(58 70)">
          <rect x="-36" y="-30" width="72" height="30" rx="3" fill="#ffd98a" />
          <path d="M-30 0v-12h16V0M-8 0v-16H8V0M14 0v-12h16V0" fill="#b9702f" />
          <path d="M-42-30h14v10a7 7 0 0 1-14 0ZM-14-30H0v10a7 7 0 0 1-14 0ZM14-30h14v10a7 7 0 0 1-14 0Z" fill="#bb2a1c" />
          <path d="M-28-30h14v10a7 7 0 0 1-14 0ZM0-30h14v10a7 7 0 0 1-14 0ZM28-30h14v10a7 7 0 0 1-14 0Z" fill="#fdf8ec" />
          <rect x="-42" y="-42" width="84" height="12" rx="3" fill="#7a2f22" />
        </g>
        <Board x={58} y={74} lang={lang} own={tongue.boards.bakery} said={t("manju.bakery")} />

        {/* Petrol pump, to the right: a flat roof with cold light. Nobody there */}
        <g transform="translate(302 70)">
          <rect x="-40" y="-44" width="80" height="12" rx="3" fill="#3f7fae" />
          <path d="M-32-32h4V0h-4ZM28-32h4V0h-4Z" fill="#8f8399" />
          <rect x="-11" y="-24" width="22" height="24" rx="3" fill="#d8e6ee" />
          <rect x="-7" y="-20" width="14" height="8" rx="1" fill="#274b63" />
        </g>
        <Board x={302} y={74} lang={lang} own={tongue.boards.pump} said={t("manju.pump")} />

        {/* The metro gate, where he waits */}
        <g transform="translate(98 212)">
          <rect x="-21" y="-28" width="42" height="24" rx="6" fill="#6a4a9a" />
          <path d="M-9-10v-12l9 8 9-8v12" fill="none" stroke="#fdf8ec" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <Board x={98} y={212} lang={lang} own={tongue.boards.metro} said={t("manju.metro")} />

        {/* You */}
        <g transform="translate(34 138)" className="line-you">
          <circle r="9" cy="6" className="line-pulse" />
          <circle r="9" cy="6" className="line-pulse late" />
          <path d="M0 10C-10-2-11-6-11-10a11 11 0 0 1 22 0C11-6 10-2 0 10Z" />
          <circle r="4" cy="-10" fill="#fdf8ec" />
        </g>

        <g ref={auto} style={{ transform: css(AT.gate, 0) }}>
          <path d="M-7-15-30-74h60L7-15Z" fill="url(#line-beam)" className="line-beam" />
          <g className="line-auto">
            <rect x="-12" y="-17" width="24" height="35" rx="8" fill="#17120c" />
            <path d="M-12-2h24v12a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8Z" fill="#17693f" />
            <rect x="-9" y="-8" width="18" height="22" rx="4" fill="#f7c51e" />
            <path d="M-8-12a9 9 0 0 1 16 0" fill="none" stroke="#bfe0ee" strokeWidth="2.500" strokeLinecap="round" />
          </g>
          <g className="line-voice">
            <circle r="26" />
            <circle r="34" />
          </g>
        </g>
      </svg>
    </div>
  );
}
