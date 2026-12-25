import { type CSSProperties, type RefObject, useEffect } from "react";
import type { NpcState } from "../street/api";
import { Person } from "./Person";

const SHADE = { skin: "#2a1523", shirt: "#35192b", hair: "#1c0f1a", tache: 0, sari: ["#40203a", "#6a3450"] as [string, string] };

/** The other end of the phone call: a flat in the evening, and the landlord against the light of the room.
 *  Only a shape, since a phone call has no face. `dark`: the light goes off, the call is over without a deal. `keys`: the deal. */
export function Flat({ npc, at, mode }: { npc: NpcState; at: RefObject<HTMLDivElement | null>; mode?: "board" | "rings" | "dark" | "keys" | undefined }) {
  // The picture ends where the words begin, the same as the street.
  useEffect(() => {
    const sheet = document.querySelector<HTMLElement>(".phone .sheet");
    if (!sheet) return;
    const look = () => at.current?.style.setProperty("--road-end", `${Math.round(sheet.getBoundingClientRect().top + scrollY)}px`);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(sheet);
    return () => watch.disconnect();
  });
  return (
    <div ref={at} className="stage flat" data-npc={npc} data-mode={mode} aria-hidden="true">
      <svg viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="flat-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#17102a" />
            <stop offset="1" stopColor="#6d3350" />
          </linearGradient>
          <linearGradient id="flat-room" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd98f" />
            <stop offset="1" stopColor="#f0a04a" />
          </linearGradient>
          <radialGradient id="flat-glow">
            <stop offset="0" stopColor="#ffb658" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ff9430" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1200" height="900" fill="url(#flat-sky)" />
        <path d="M0 330h150v-70h90v110h90v-60h80v590H0ZM1200 280h-120v90h-100v-50h-90v580h310Z" fill="#2a1836" />
        <g fill="#ffc061">
          <path className="flat-neighbour" d="M60 420h26v34H60zM300 400h26v34h-26z" opacity="0.7" />
          <path className="flat-neighbour late" d="M1010 430h26v34h-26zM1100 360h26v34h-26z" opacity="0.7" />
        </g>
        <path d="M330 40h540v860H330z" fill="#4a2a48" />
        <path d="M310 22h580v26H310zM330 556h540v8H330z" fill="#38203a" />

        <g className="flat-light">
          <circle cx="600" cy="300" r="380" fill="url(#flat-glow)" />
          <rect x="424" y="120" width="352" height="352" rx="6" fill="url(#flat-room)" />
          {/* the fan of the room */}
          <path d="M600 120v30" stroke="#6b3a22" strokeWidth="6" />
          <g transform="translate(600 154)">
            <g className="flat-fan">
              <path d="M-96-5h84v10h-84zM12-5h84v10H12z" fill="#6b3a22" />
              <circle r="11" fill="#5a2f1c" />
            </g>
          </g>
        </g>
        <svg x="424" y="120" width="352" height="352" viewBox="424 120 352 352">
          {/* thin curtains, moved by the fan, and she stands before them */}
          <g fill="#fff0cb" opacity="0.5">
            <path className="flat-curtain" d="M424 120h92c-8 90-34 190-62 352h-30Z" />
            <path className="flat-curtain other" d="M776 120h-92c8 90 34 190 62 352h30Z" />
          </g>
          <g className="flat-who" transform="translate(600 334) scale(2.900)">
            <Person looks={SHADE} phone={mode !== "board" && mode !== "rings"} />
          </g>
        </svg>
        <path d="M416 112h368v368H416ZM424 120v352h352V120ZM597 120h6v0h-6z" fill="#2f1a30" fillRule="evenodd" />
        <path d="M400 480h400v14H400z" fill="#6a4060" />

        {/* the phone on the sill, while it rings */}
        <g className="flat-phone" transform="translate(690 480)">
          <g className="flat-bell">
            <rect x="-22" y="-40" width="24" height="40" rx="5" fill="#1a1020" />
            <rect x="-19" y="-36" width="18" height="29" rx="2" fill="#8ff0c0" />
          </g>
          <path className="flat-waves" d="M12-34q10 14 0 28M24-42q16 22 0 44M-32-34q-10 14 0 28M-44-42q-16 22 0 44" fill="none" stroke="#ffe08a" strokeWidth="5" strokeLinecap="round" />
        </g>

        {/* the balcony */}
        <path d="M340 560h520v16H340z" fill="#6a4060" />
        <path d="M352 500h496M352 500v60M848 500v60" stroke="#1f1226" strokeWidth="8" />
        <path d="M372 500v60M396 500v60M420 500v60M444 500v60M468 500v60M492 500v60M516 500v60M540 500v60M564 500v60M588 500v60M612 500v60M636 500v60M660 500v60M684 500v60M708 500v60M732 500v60M756 500v60M780 500v60M804 500v60M828 500v60" stroke="#1f1226" strokeWidth="4" />
        <g transform="translate(396 500)">
          <g className="flat-plant" fill="#1f6b45">
            <path d="M0 0c-6-30-34-34-38-60 24 4 34 22 38 40 0-30-8-50 6-76 14 28 6 50 2 76 6-22 18-34 38-38-4 28-32 30-38 58Z" />
          </g>
          <path d="M-22-4h46l-6 38h-34Z" fill="#b8532e" />
        </g>
        <g transform="translate(800 500)">
          <g className="flat-plant late" fill="#2a7d4f">
            <path d="M0 0c-4-26-28-24-34-48 22 0 30 14 34 30 2-24 0-38 12-56 8 24 0 40-4 56 8-16 18-24 34-26-6 24-28 22-34 44Z" />
          </g>
          <path d="M-20-4h42l-6 34h-30Z" fill="#8a3a24" />
        </g>

        {/* the deal: the key of the flat */}
        <g className="flat-key" transform="translate(704 124) scale(0.9)">
          <g className="flat-key-swing">
            <path d="M0 0v34" stroke="#fff0cb" strokeWidth="4" />
            <path d="M0 34a22 22 0 1 1 0 44 22 22 0 0 1 0-44Zm0 12a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM-6 76H6v52h14v12H6v10h10v12H-6Z" fill="#ffcf4a" stroke="#7a4a08" strokeWidth="3" fillRule="evenodd" />
          </g>
        </g>
        <g className="petals" fill="#f79a1e">
          {Array.from({ length: 18 }, (_, i) => ({ x: 400 + ((i * 97) % 400), y: 500 + ((i * 53) % 90) })).map(({ x, y }, i) => (
            <ellipse key={x} cx={x} cy={y} rx="9" ry="6" fill={i % 3 ? undefined : "#ffd04a"} style={{ "--at": `${(i * 0.137) % 1.6}s`, "--turn": `${180 + i * 31}deg`, transformOrigin: `${x}px ${y}px` } as CSSProperties} />
          ))}
        </g>
      </svg>
    </div>
  );
}
