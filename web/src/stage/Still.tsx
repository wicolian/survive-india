import { createContext, use, useId, type CSSProperties } from "react";
import type { RideDay } from "../contract";
import { PEOPLE, Person, type Looks } from "./Person";
import { Thing } from "./Thing";

/** Marigold: where each petal lands, and when. */
const PETALS = Array.from({ length: 22 }, (_, i) => ({ x: 392 + ((i * 97) % 430), y: 470 + ((i * 53) % 130), at: (i * 0.137) % 1.6, turn: 180 + ((i * 71) % 420) }));

/** What stands against the last light in each city, and the colour of its air. Drawn for this page. */
const PLACES: Record<string, { air: string; landmark: string }> = {
  // Vidhana Soudha: a long front, a dome in the middle, two small ones
  bengaluru: {
    air: "rgb(120 40 120 / 0)",
    landmark:
      "M560 470V330h28v-14h22v14h70v-34h34v-16c0-34 22-52 46-56v-20h4v20c24 4 46 22 46 56v16h34v34h70v-14h22v14h28v140ZM596 316c0-12 6-18 10-20v-8h2v8c4 2 10 8 10 20ZM908 316c0-12 6-18 10-20v-8h2v8c4 2 10 8 10 20Z",
  },
  // A temple tower, step on step, and the lighthouse of the Marina
  chennai: {
    air: "rgb(20 110 130 / 0.3)",
    landmark:
      "M600 470V400h12v-38h12v-34h12v-32h12v-30h12v-28h10c0-14 8-20 12-22v-12h4v12c4 2 12 8 12 22h10v28h12v30h12v32h12v34h12v38h12v70ZM946 470l10-210h-8v-12h8v-26l18-14 18 14v26h8v12h-8l10 210Z",
  },
  // Charminar: four towers and an arch between them
  hyderabad: {
    air: "rgb(190 110 30 / 0.26)",
    landmark:
      "M590 470V250h-6v-12h8c0-18 6-26 12-30v-12h4v12c6 4 12 12 12 30h8v12h-6v56h38c4-30 26-46 46-52 20 6 42 22 46 52h38v-56h-6v-12h8c0-18 6-26 12-30v-12h4v12c6 4 12 12 12 30h8v12h-6v220ZM672 470h68v-62c0-22-14-40-34-52-20 12-34 30-34 52Z",
  },
  // The Gateway, and the sea behind it
  mumbai: {
    air: "rgb(30 60 140 / 0.3)",
    landmark:
      "M560 470V320h16v-22h20v-12h20v12h22v-14h10c2-26 20-40 38-44v-12h4v12c18 4 36 18 38 44h10v14h22v-12h20v12h20v22h16v150ZM650 470h72V384c0-24-18-38-36-46-18 8-36 22-36 46ZM590 470h32v-68c0-10-8-16-16-20-8 4-16 10-16 20ZM750 470h32v-68c0-10-8-16-16-20-8 4-16 10-16 20Z",
  },
  // India Gate
  delhi: {
    air: "rgb(170 90 40 / 0.3)",
    landmark: "M610 470V262h-8v-14h12v-20h30v-16h92v16h30v20h12v14h-8v208ZM652 470h76V340c0-24-18-40-38-46-20 6-38 22-38 46Z",
  },
  // The Golden Temple: a low ribbed dome between four small ones
  amritsar: {
    air: "rgb(200 120 20 / 0.3)",
    landmark:
      "M576 470V376h22v-56h204v56h22v94ZM656 320c0-12-14-20-14-38 0-28 32-42 56-48v-20h4v20c24 6 56 20 56 48 0 18-14 26-14 38ZM598 322v-20h5c0-14 8-20 13-22v-12h4v12c5 2 13 8 13 22h5v20ZM762 322v-20h5c0-14 8-20 13-22v-12h4v12c5 2 13 8 13 22h5v20ZM682 470h36v-62c0-12-8-20-18-26-10 6-18 14-18 26Z",
  },
  // Two tall minarets over three arches
  ahmedabad: {
    air: "rgb(180 80 60 / 0.28)",
    landmark:
      "M566 470V344h52V236h-6v-12h8v-42h-4v-8h6c0-12 6-18 10-20v-12h4v12c4 2 10 8 10 20h6v8h-4v42h8v12h-6v108h100V236h-6v-12h8v-42h-4v-8h6c0-12 6-18 10-20v-12h4v12c4 2 10 8 10 20h6v8h-4v42h8v12h-6v108h52v126ZM588 470h46v-60c0-18-10-30-23-38-13 8-23 20-23 38ZM662 470h76v-72c0-24-18-38-38-48-20 10-38 24-38 48ZM766 470h46v-60c0-18-10-30-23-38-13 8-23 20-23 38Z",
  },
  // The big nets at the mouth of the harbour, and a palm
  kochi: {
    air: "rgb(10 120 110 / 0.3)",
    landmark:
      "M812 470 634 236l10-8 188 242ZM826 470l78-172 9 4-70 168ZM640 226l268 74-1 5-267-71ZM636 228c-62 32-96 92-108 172l7 1c14-78 48-134 106-166ZM640 228c42 38 80 98 92 172l-7 1c-14-72-50-130-90-166ZM530 398c52 46 146 46 200 0l-10 30c-52 36-130 36-182 0ZM952 470c6-70 2-130-16-180l9-3c20 52 26 112 21 183ZM940 290c-30-24-62-22-80 6 26-10 52-8 80-1ZM942 288c-14-34-44-46-72-36 28 5 50 16 66 38ZM942 288c6-36 32-54 62-48-24 11-44 26-56 50ZM944 290c28-22 58-18 76 8-24-8-50-9-76-3Z",
  },
  // The curved tower of a stone temple, and its stepped hall
  bhubaneswar: {
    air: "rgb(150 60 70 / 0.3)",
    landmark:
      "M610 470v-72c0-72 10-126 36-160h-10v-15h12c4-13 12-18 20-20v-22h4v22c8 2 16 7 20 20h12v15h-10c26 34 36 88 36 160v72ZM742 470v-72h8v-14h10v-14h10v-14h10v-14h12v-12h14v-14h4v14h14v12h12v14h10v14h10v14h10v14h8v72Z",
  },
  // Howrah bridge
  kolkata: {
    air: "rgb(150 80 20 / 0.3)",
    landmark:
      "M430 402l170-128 14-34h12l6 40 100 56 100-56 6-40h12l14 34 170 128v14H430ZM470 402h120v-90ZM612 402h112v-52l-112-62ZM740 402h112V288l-112 62ZM874 402h120l-120-90Z",
  },
};

/** Two of these pictures can be on one page, and one of them hidden. A shared name would then point at the hidden colours,
 *  and those paint nothing. So each picture has colours of its own. */
const Own = createContext("");

/** The street as a still picture, drawn by hand: an auto at the kerb, a sodium lamp, the last light.
 *  Shown first on every phone, and kept on phones that cannot run the 3D street. */
export function Still({ city = "bengaluru", scene, day, thing = null }: { city?: string; scene?: string; day?: RideDay; thing?: string | null }) {
  const stall = scene?.match(/-(fruit|flowers)$/)?.[1] as "fruit" | "flowers" | undefined;
  // The drawing shows through when the driver steps out or leaves.
  const sky = day === "first" ? ["#5687a6", "#f1b885", "#ffce7d", "#ffd888"]
    : day === "home" ? ["#060821", "#10183c", "#223666", "#3c5078"]
    : day === "rain" ? ["#142841", "#536f81", "#7195a2", "#92b3bb"]
    : day === "queue" ? ["#3f8fd8", "#8cc4ee", "#c9deeb", "#f3e6cc"]
    : ["#1b1430", "#57294f", "#c05a3c", "#f2a24e"];
  const place = PLACES[city] ?? PLACES.bengaluru!;
  const own = useId();
  return (
    <Own value={own}>
    <svg className="still" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${own}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="0.45" stopColor={sky[1]} />
          <stop offset="0.78" stopColor={sky[2]} />
          <stop offset="1" stopColor={sky[3]} />
        </linearGradient>
        <linearGradient id={`${own}road`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d2c33" />
          <stop offset="0.35" stopColor="#241a21" />
          <stop offset="1" stopColor="#130e15" />
        </linearGradient>
        <radialGradient id={`${own}glow`}>
          <stop offset="0" stopColor="#ffcf7d" stopOpacity="0.95" />
          <stop offset="0.25" stopColor="#ffa845" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ff9430" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${own}cone`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb658" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffb658" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${own}hood`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
        <linearGradient id={`${own}tub`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f7d4c" />
          <stop offset="1" stopColor="#0c3d27" />
        </linearGradient>
      </defs>

      <g className="still-cam" data-wide={city === "kolkata" || undefined}>
      <rect width="1200" height="560" fill={`url(#${own}sky)`} />
      <rect className="still-air" width="1200" height="560" fill={place.air} />
      {/* left of the lamp, where a narrow phone still shows it */}
      <g transform="translate(-372 -92) scale(1.06)">
        <path key={city} className="still-landmark" d={place.landmark} fill="#32193a" fillRule="evenodd" />
      </g>

      <g fill="#3a1d3c">
        <path d="M0 330h120v-46h70v80h60v-120h96v150h64v-58h84v84h110v-40h60v-90h92v110h70v-62h88v40h66v-108h104v130h56v-52h60v210H0Z" />
      </g>
      <g fill="#22142a">
        <path d="M0 400h150v-70h110v96h120v-44h70v70h300v-50h110v-84h130v90h90v-46h120v190H0Z" />
        <path d="M884 392c-46-14-66-60-38-90 6-40 66-58 92-24 44-8 66 44 40 74 10 34-40 58-66 38l2 112h-22Z" />
      </g>
      <g fill="#ffc061" opacity="0.85">
        <path d="M176 352h16v20h-16zM206 352h16v20h-16zM206 388h16v20h-16zM398 402h14v18h-14zM770 420h15v18h-15zM800 420h15v18h-15zM1010 346h16v20h-16zM1040 346h16v20h-16zM1040 384h16v20h-16zM1122 420h14v18h-14z" />
      </g>

      <rect y="500" width="1200" height="400" fill={`url(#${own}road)`} />
      <path d="M0 500h1200v10H0z" fill="#8d5b41" opacity="0.55" />
      <g fill="#c79a5a" opacity="0.4">
        <path d="M60 640h150l-14 12H40zM330 640h150l-6 12H322zM720 640h150l8 12H726zM990 640h150l20 12H1002z" />
      </g>

      <path d="M0 214C240 268 420 262 748 176M0 236c260 46 440 32 748-40M1200 232C1060 214 900 196 748 176" fill="none" stroke="#1a1020" strokeWidth="2.500" />

      <g className="still-bike">
        <path d="M0 506c0-9 7-16 16-16M50 506c0-9 7-16 16-16" fill="none" stroke="#120b14" strokeWidth="5" />
        <circle cx="12" cy="502" r="10" fill="#120b14" />
        <circle cx="62" cy="502" r="10" fill="#120b14" />
        <path d="M10 494 22 476l30 2 14 18-30 4ZM34 478c-2-18 4-28 14-28s12 10 10 28ZM38 440a8 8 0 1 1 16 0 8 8 0 0 1-16 0Z" fill="#1c1120" />
        <circle cx="8" cy="484" r="30" fill={`url(#${own}glow)`} />
      </g>
      <g className="still-folk" fill="#1b1022">
        <g transform="translate(418 516)">
          <g className="folk-come"><g>
            <circle cy="-66" r="9" />
            <path d="M-13 0v-38c0-12 5-17 13-17s13 5 13 17V0Z" />
            <path className="folk-eyes" d="M0-68h.1M6-68h.1" />
          </g></g>
        </g>
        <g transform="translate(790 514)">
          <g className="folk-come"><g>
            <circle cy="-60" r="8.500" />
            <path d="M-11 0l3-36c1-10 4-14 8-14s8 4 9 14l6 36Z" />
            <path className="folk-eyes" d="M-6-62h.1M0-62h.1" />
          </g></g>
        </g>
      </g>

      <path className="still-lamp" d="M690 152 540 604h340L720 152Z" fill={`url(#${own}cone)`} />
      <g>
        <path d="M744 160h9v352h-9z" fill="#150d18" />
        <path d="M748 164c-4-20-18-26-44-24" fill="none" stroke="#150d18" strokeWidth="8" />
        <circle className="still-lamp" cx="706" cy="148" r="78" fill={`url(#${own}glow)`} />
        <ellipse cx="704" cy="146" rx="17" ry="7" fill="#fff0cb" />
        <g className="still-moths" fill="#ffe9bf">
          <circle cx="690" cy="164" r="2" />
          <circle cx="722" cy="170" r="1.600" />
        </g>
      </g>

      <g className="still-dust" fill="#c79a7a">
        {[720, 660, 600].map((x, i) => (
          <circle key={x} cx={x} cy={566} r="15" style={{ "--at": `${i * 140}ms`, transformOrigin: `${x}px 566px` } as CSSProperties} />
        ))}
      </g>
      <g key={scene} className="still-auto">
        <g className="still-jolt" data-guest={thing ? true : undefined}>
          {stall ? <Cart kind={stall} /> : city === "kolkata" ? <Taxi /> : <Auto looks={PEOPLE[city] ?? PEOPLE.bengaluru!} />}
        </g>
      </g>
      {/* Rendered with street.html, idle and a blank meter. The fare still comes from the game.
          The drawing underneath covers missing images and the two actions that leave the seat. */}
      {scene && <image className="street-frame" href={`/street/stills/${encodeURIComponent(scene)}.webp`} width="1200" height="900" />}
      {scene && day && <image className="street-frame" href={`/street/days/${encodeURIComponent(scene)}-${encodeURIComponent(day)}.webp`} width="1200" height="900" />}
      <Thing kind={thing} />
      <g className="petals" fill="#f79a1e">
        {PETALS.map(({ x, y, at, turn }) => (
          <ellipse key={`${x}${y}`} cx={x} cy={y} rx="7" ry="4.500" fill={y % 3 ? undefined : "#ffd04a"} style={{ "--at": `${at}s`, "--turn": `${turn}deg`, transformOrigin: `${x}px ${y}px` } as CSSProperties} />
        ))}
      </g>
      </g>
      {/* The same person out of the seat and close to you: only when he is angry */}
      <g className="still-boss">
        <g className="boss-loop">
          <path d="M-29 54h58l5 110H8L0 82l-8 82h-26Z" fill={(PEOPLE[stall ?? city] ?? PEOPLE.bengaluru!).sari?.[0] ?? "#2c2430"} />
          <Person looks={PEOPLE[stall ?? city] ?? PEOPLE.bengaluru!} />
        </g>
      </g>
    </svg>
    </Own>
  );
}

function Auto({ looks }: { looks: Looks }) {
  const own = use(Own);
  return (
    <g transform="translate(430 318)">
      <ellipse cx="176" cy="254" rx="190" ry="15" fill="#0b070d" opacity="0.7" />
      <Smoke x={352} y={206} />
      <Wheel x={66} y={224} r={28} hub="#8f8478" />
      <Wheel x={262} y={224} r={28} hub="#8f8478" />
      <g className="still-putter">
      <path d="M66 126 104 40h204l12 90-16 60H92Z" fill="#170f18" />
      {/* the driver, one hand on the bar */}
      <g transform="translate(142 116)">
        <Person looks={looks} only="far" />
      </g>
      <path d="M206 120h88v64h-88z" fill="#7a2f2a" />

      <path d="M96 36C104 16 118 8 142 8h136c30 0 44 14 46 46l4 74h-24l-6-62c-1-10-6-14-16-14H190l-4 76h-9l1-76h-64L80 128l-12-2Z" fill={`url(#${own}hood)`} />
      <path d="M100 32h222" stroke="#a66d08" strokeWidth="3" opacity="0.55" />
      <path d="M66 124c-20 10-32 34-34 62 0 14 8 20 20 20l20 4h34c-2-22 4-34 18-34h54c16 0 20-10 20-26v-22h130l4 62c0 10-6 16-16 16h-24a30 30 0 0 0-60 0H104l-38-6Z" fill={`url(#${own}tub)`} />
      <path d="M36 170c34 6 62 8 88 6M200 150h126" stroke="#f7c51e" strokeWidth="5" fill="none" />
      <circle cx="42" cy="156" r="9" fill="#fff3cf" />
      <circle className="still-beam" cx="42" cy="156" r="56" fill={`url(#${own}glow)`} opacity="0.75" style={{ transformOrigin: "42px 156px" }} />
      <path d="M34 208c4-22 18-32 36-32 16 0 28 10 32 28l-12 2c-4-12-12-18-22-18-12 0-20 8-22 22Z" fill="#14563a" />
      <g transform="translate(142 116)">
        <Person looks={looks} only="near" />
      </g>
      </g>
    </g>
  );
}

/** Turns when the auto comes and when it leaves. */
function Wheel({ x, y, r, hub }: { x: number; y: number; r: number; hub: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="still-wheel">
        <circle r={r} fill="#0d090d" />
        <circle r={r * 0.4} fill={hub} />
        <path d={`M0 ${-r * 0.4}v${r * 0.8}M${-r * 0.4} 0h${r * 0.8}`} stroke="#0d090d" strokeWidth="2.500" />
      </g>
    </g>
  );
}

function Smoke({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="still-smoke" fill="#a89a9c">
        <circle r="7" />
        <circle r="7" />
        <circle r="7" />
      </g>
    </g>
  );
}

/** The round yellow taxi of Kolkata. */
function Taxi() {
  const own = use(Own);
  return (
    <g transform="translate(396 318)">
      <ellipse cx="204" cy="254" rx="230" ry="15" fill="#0b070d" opacity="0.7" />
      <Smoke x={446} y={210} />
      <Wheel x={88} y={222} r={30} hub="#c9bfae" />
      <Wheel x={352} y={222} r={30} hub="#c9bfae" />
      <g className="still-putter">
      <path d="M128 132 160 70c6-10 14-14 26-14h92c14 0 22 4 30 14l38 60Z" fill="#170f18" />
      <path d="M16 216c-8-2-10-10-9-22 1-22 8-38 26-46 22-10 54-16 86-18l30-60c8-16 20-24 40-24h92c20 0 34 8 44 22l42 58c30 4 48 14 54 34 5 16 6 34 4 48 0 6-4 8-10 8h-36a34 34 0 0 0-68 0H122a34 34 0 0 0-68 0Zm118-86h98V62h-42c-14 0-22 4-28 14Zm110 0h96l-36-52c-8-12-16-16-30-16h-30Z" fill={`url(#${own}hood)`} fillRule="evenodd" />
      <path d="M10 184c60-8 330-10 424 0M238 134v76M134 134c-8 24-8 50-4 76" fill="none" stroke="#a66d08" strokeWidth="3" opacity="0.6" />
      <path d="M252 152h18M144 152h16" stroke="#8a5a06" strokeWidth="5" strokeLinecap="round" />
      <path d="M196 46v-12c0-4 2-6 6-6h52c4 0 6 2 6 6v12Z" fill="#fff0cb" />
      <path d="M2 206c0-5 4-8 9-8h34v14H11c-5 0-9-1-9-6ZM400 198h34c5 0 8 3 8 8s-3 6-8 6h-34Z" fill="#c9bfae" />
      <circle cx="26" cy="168" r="11" fill="#fff3cf" />
      <circle className="still-beam" cx="26" cy="168" r="56" fill={`url(#${own}glow)`} opacity="0.75" style={{ transformOrigin: "26px 168px" }} />
      <path d="M430 160h8v18h-8z" fill="#b8322a" />
      {/* the driver, out of the window */}
      <g transform="translate(188 116)">
        <Person looks={PEOPLE.kolkata!} long={false} />
      </g>
      </g>
    </g>
  );
}

/** A push cart under one bulb, with the seller behind it: bananas, or strings of jasmine. */
function Cart({ kind }: { kind: "fruit" | "flowers" }) {
  const own = use(Own);
  const strings = [40, 64, 88, 112, 240, 264, 288, 312];
  return (
    <g transform="translate(424 318)">
      <ellipse cx="176" cy="254" rx="196" ry="15" fill="#0b070d" opacity="0.7" />
      <path d="M22 0h7v150h-7zM323 0h7v150h-7z" fill="#5a3a22" />
      {/* the cloth roof */}
      <path d="M8-34h336l14 38c-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-12 10-24 10-36 0-6 5-12 7-18 7Z" fill={`url(#${own}hood)`} />
      <path d="M52-34 42 4c12 10 24 10 36 0l8-38ZM120-34l-6 38c12 10 24 10 36 0l2-38ZM188-34l-2 38c12 10 24 10 36 0l-4-38ZM256-34l2 38c12 10 24 10 36 0l-8-38Z" fill="#1f7d4c" />
      <circle cx="176" cy="22" r="60" fill={`url(#${own}glow)`} opacity="0.8" />
      <circle cx="176" cy="20" r="6" fill="#fff3cf" />
      <g transform="translate(176 92)">
        <Person looks={PEOPLE[kind]!} />
      </g>
      {kind === "fruit" ? (
        <g className="still-goods" fill="none" strokeLinecap="round">
          {/* hands of bananas: two on hooks, and a pile */}
          <g stroke="#f7c51e" strokeWidth="9">
            <path d="M66 34c-22 8-28 26-24 44M68 34c-12 12-14 30-8 46M72 34c2 16 6 30 18 40M76 34c12 8 24 18 28 32M278 34c-22 8-28 26-24 44M280 34c-12 12-14 30-8 46M284 34c2 16 6 30 18 40M288 34c12 8 24 18 28 32" />
            <path d="M40 134c10 14 32 16 46 4M60 124c12 14 34 14 46 2M84 134c10 14 32 16 46 4M226 134c10 14 32 16 46 4M246 124c12 14 34 14 46 2M270 134c10 14 32 16 46 4" />
          </g>
          <path d="M70 12v24M282 12v24" stroke="#3d2a14" strokeWidth="4" />
          <path d="M44 128c10 12 28 13 42 4M230 128c10 12 28 13 42 4" stroke="#ffe27a" strokeWidth="3" />
        </g>
      ) : (
        <g className="still-goods">
          {/* strings of jasmine, and marigold in a basket */}
          {strings.map((x, i) => (
            <path key={x} d={`M${x} 6v${i % 2 ? 72 : 92}`} stroke="#fff6e2" strokeWidth="11" strokeDasharray="0 11" strokeLinecap="round" />
          ))}
          <path d="M52 144c0-20 16-30 40-30s40 10 40 30Z" fill="#f08a24" />
          <path d="M222 144c0-20 16-30 40-30s40 10 40 30Z" fill="#fff6e2" />
          <path d="M68 128h.1M84 120h.1M100 126h.1M116 132h.1" stroke="#ffc061" strokeWidth="9" strokeLinecap="round" />
        </g>
      )}
      {/* the cart */}
      <path d="M10 142h332l-8 40H18Z" fill={`url(#${own}tub)`} />
      <path d="M12 150h328" stroke="#f7c51e" strokeWidth="5" />
      <path d="M342 156h44" stroke="#5a3a22" strokeWidth="8" strokeLinecap="round" />
      {[84, 268].map((x) => (
        <g key={x} transform={`translate(${x} 214)`}>
          <g className="still-wheel">
            <circle r="36" fill="none" stroke="#0d090d" strokeWidth="8" />
            <path d="M0-36v72M-36 0h72M-25-25 25 25M25-25-25 25" stroke="#8f8478" strokeWidth="3" />
          </g>
        </g>
      ))}
    </g>
  );
}
