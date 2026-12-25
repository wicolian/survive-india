/** The street as a still picture, drawn by hand: an auto at the kerb, a sodium lamp, the last light.
 *  Shown first on every phone, and kept on phones that cannot run the 3D street. */
export function Still() {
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
    </svg>
  );
}
