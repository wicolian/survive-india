import type { RefObject } from "react";
import type { NpcState } from "../street/api";
import type { Lang } from "../contract";
import { PEOPLE, Person } from "./Person";

const HOME: Partial<Record<Lang, string>> = {
  "kn-IN": "bengaluru", "ta-IN": "chennai", "te-IN": "hyderabad", "hi-IN": "delhi", "bn-IN": "kolkata",
  "mr-IN": "mumbai", "ml-IN": "kochi", "gu-IN": "ahmedabad", "pa-IN": "amritsar", "od-IN": "bhubaneswar",
};

/** Someone from the street of this language, close by, on a page that has no street: they listen, say the line, and
 *  show with the face what the ear found. `--mouth` on `at` moves the mouth. */
export function Friend({ lang, npc, at }: { lang: Lang; npc: NpcState; at?: RefObject<HTMLDivElement | null> }) {
  const city = HOME[lang] ?? "bengaluru";
  return (
    <div ref={at} className="friend" data-npc={npc} aria-hidden="true">
      <svg viewBox="0 0 360 128" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="friend-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a1a3c" />
            <stop offset="0.7" stopColor="#a34d42" />
            <stop offset="1" stopColor="#e08a48" />
          </linearGradient>
          <radialGradient id="friend-glow">
            <stop offset="0" stopColor="#ffcf7d" stopOpacity="0.8" />
            <stop offset="1" stopColor="#ff9430" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* The picture goes on past its frame, so a flat or a tall box never cuts the head. */}
        <rect x="-300" y="-160" width="960" height="161" fill="#2a1a3c" />
        <rect x="-300" width="960" height="128" fill="url(#friend-sky)" />
        <path d="M-300 74h70V48h40v20h60V38h40v44h50V56h44v24h56v-22h40v16h30M210 128V70h34V44h40v24h36V54h34v20h50V46h44v30h60V60h52v68Z" fill="#3a1d3c" />
        <path d="M-300 128V86h360v-8h240v10h360v40Z" fill="#22142a" />
        <g fill="#ffc061" opacity="0.85">
          <path d="M66 92h7v9h-7zM82 92h7v9h-7zM262 80h7v9h-7zM296 94h7v9h-7zM312 94h7v9h-7z" />
        </g>
        <g className="still-lamp">
          <circle cx="252" cy="16" r="34" fill="url(#friend-glow)" />
          <ellipse cx="252" cy="14" rx="8" ry="3.500" fill="#fff0cb" />
        </g>
        <path d="M272 128V20c-2-8-8-10-18-9" fill="none" stroke="#150d18" strokeWidth="4" />
        <g transform="translate(180 86) scale(1.18)">
          <Person key={city} looks={PEOPLE[city]!} />
        </g>
      </svg>
    </div>
  );
}
