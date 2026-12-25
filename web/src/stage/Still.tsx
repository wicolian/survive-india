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
  // Howrah bridge
  kolkata: {
    air: "rgb(150 80 20 / 0.3)",
    landmark:
      "M430 402l170-128 14-34h12l6 40 100 56 100-56 6-40h12l14 34 170 128v14H430ZM470 402h120v-90ZM612 402h112v-52l-112-62ZM740 402h112V288l-112 62ZM874 402h120l-120-90Z",
  },
};

/** The street as a still picture, drawn by hand: an auto at the kerb, a sodium lamp, the last light.
 *  Shown first on every phone, and kept on phones that cannot run the 3D street. */
export function Still({ city = "bengaluru" }: { city?: string | undefined }) {
  const place = PLACES[city] ?? PLACES.bengaluru!;
  return (
    <svg className="still" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1430" />
          <stop offset="0.45" stopColor="#57294f" />
          <stop offset="0.78" stopColor="#c05a3c" />
          <stop offset="1" stopColor="#f2a24e" />
        </linearGradient>
        <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d2c33" />
          <stop offset="0.35" stopColor="#241a21" />
          <stop offset="1" stopColor="#130e15" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#ffcf7d" stopOpacity="0.95" />
          <stop offset="0.25" stopColor="#ffa845" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ff9430" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb658" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffb658" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
        <linearGradient id="tub" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f7d4c" />
          <stop offset="1" stopColor="#0c3d27" />
        </linearGradient>
      </defs>

      <rect width="1200" height="560" fill="url(#sky)" />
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

      <rect y="500" width="1200" height="400" fill="url(#road)" />
      <path d="M0 500h1200v10H0z" fill="#8d5b41" opacity="0.55" />
      <g fill="#c79a5a" opacity="0.4">
        <path d="M60 640h150l-14 12H40zM330 640h150l-6 12H322zM720 640h150l8 12H726zM990 640h150l20 12H1002z" />
      </g>

      <path d="M0 214C240 268 420 262 748 176M0 236c260 46 440 32 748-40M1200 232C1060 214 900 196 748 176" fill="none" stroke="#1a1020" strokeWidth="2.500" />

      <path d="M690 152 540 604h340L720 152Z" fill="url(#cone)" />
      <g>
        <path d="M744 160h9v352h-9z" fill="#150d18" />
        <path d="M748 164c-4-20-18-26-44-24" fill="none" stroke="#150d18" strokeWidth="8" />
        <circle cx="706" cy="148" r="78" fill="url(#glow)" />
        <ellipse cx="704" cy="146" rx="17" ry="7" fill="#fff0cb" />
      </g>

      <g className="still-auto">
        {city === "kolkata" ? <Taxi /> : <Auto />}
      </g>
    </svg>
  );
}

function Auto() {
  return (
    <g transform="translate(430 318)">
      <ellipse cx="176" cy="254" rx="190" ry="15" fill="#0b070d" opacity="0.7" />
      <path d="M66 126 104 40h204l12 90-16 60H92Z" fill="#170f18" />
      {/* the driver, one hand on the bar */}
      <path d="M121 98a17 17 0 1 1 34 0 17 17 0 0 1-34 0Zm-9 72c0-34 10-50 30-50 22 0 32 18 32 56Z" fill="#6b4a38" />
      <path d="M112 172c0-34 10-51 30-51 22 0 32 18 32 58Z" fill="#a9713a" />
      <path d="m122 134-44 18 4 9 48-12Z" fill="#6b4a38" />
      <path d="M121 94c2-16 32-18 34-1l-4-3c-9 3-19 3-26 0Z" fill="#1a1114" />
      <path d="M206 120h88v64h-88z" fill="#7a2f2a" />

      <path d="M96 36C104 16 118 8 142 8h136c30 0 44 14 46 46l4 74h-24l-6-62c-1-10-6-14-16-14H190l-4 76h-9l1-76h-64L80 128l-12-2Z" fill="url(#hood)" />
      <path d="M100 32h222" stroke="#a66d08" strokeWidth="3" opacity="0.55" />
      <path d="M66 124c-20 10-32 34-34 62 0 14 8 20 20 20l20 4h34c-2-22 4-34 18-34h54c16 0 20-10 20-26v-22h130l4 62c0 10-6 16-16 16h-24a30 30 0 0 0-60 0H104l-38-6Z" fill="url(#tub)" />
      <path d="M36 170c34 6 62 8 88 6M200 150h126" stroke="#f7c51e" strokeWidth="5" fill="none" />
      <circle cx="42" cy="156" r="9" fill="#fff3cf" />
      <circle cx="42" cy="156" r="56" fill="url(#glow)" opacity="0.75" />
      <g fill="#0d090d">
        <circle cx="66" cy="224" r="28" />
        <circle cx="262" cy="224" r="28" />
      </g>
      <g fill="#8f8478">
        <circle cx="66" cy="224" r="11" />
        <circle cx="262" cy="224" r="11" />
      </g>
      <path d="M34 208c4-22 18-32 36-32 16 0 28 10 32 28l-12 2c-4-12-12-18-22-18-12 0-20 8-22 22Z" fill="#14563a" />
    </g>
  );
}

/** The round yellow taxi of Kolkata. */
function Taxi() {
  return (
    <g transform="translate(396 318)">
      <ellipse cx="204" cy="254" rx="230" ry="15" fill="#0b070d" opacity="0.7" />
      <path d="M128 132 160 70c6-10 14-14 26-14h92c14 0 22 4 30 14l38 60Z" fill="#170f18" />
      {/* the driver, one hand on the wheel */}
      <path d="M176 100a15 15 0 1 1 30 0 15 15 0 0 1-30 0Z" fill="#6b4a38" />
      <path d="M166 150c0-24 8-34 26-34 20 0 30 12 30 34Z" fill="#a9713a" />
      <path d="m174 128-26 12 4 8 30-8Z" fill="#6b4a38" />
      <path d="M176 97c2-16 28-18 30-1l-4-3c-8 3-16 3-22 0Z" fill="#1a1114" />

      <path d="M16 216c-8-2-10-10-9-22 1-22 8-38 26-46 22-10 54-16 86-18l30-60c8-16 20-24 40-24h92c20 0 34 8 44 22l42 58c30 4 48 14 54 34 5 16 6 34 4 48 0 6-4 8-10 8h-36a34 34 0 0 0-68 0H122a34 34 0 0 0-68 0Zm118-86h98V62h-42c-14 0-22 4-28 14Zm110 0h96l-36-52c-8-12-16-16-30-16h-30Z" fill="url(#hood)" fillRule="evenodd" />
      <path d="M10 184c60-8 330-10 424 0M238 134v76M134 134c-8 24-8 50-4 76" fill="none" stroke="#a66d08" strokeWidth="3" opacity="0.6" />
      <path d="M252 152h18M144 152h16" stroke="#8a5a06" strokeWidth="5" strokeLinecap="round" />
      <path d="M196 46v-12c0-4 2-6 6-6h52c4 0 6 2 6 6v12Z" fill="#fff0cb" />
      <path d="M2 206c0-5 4-8 9-8h34v14H11c-5 0-9-1-9-6ZM400 198h34c5 0 8 3 8 8s-3 6-8 6h-34Z" fill="#c9bfae" />
      <circle cx="26" cy="168" r="11" fill="#fff3cf" />
      <circle cx="26" cy="168" r="56" fill="url(#glow)" opacity="0.75" />
      <path d="M430 160h8v18h-8z" fill="#b8322a" />
      <g fill="#0d090d">
        <circle cx="88" cy="222" r="30" />
        <circle cx="352" cy="222" r="30" />
      </g>
      <g fill="#c9bfae">
        <circle cx="88" cy="222" r="14" />
        <circle cx="352" cy="222" r="14" />
      </g>
    </g>
  );
}
