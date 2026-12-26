import { PEOPLE, Person } from "../stage/Person";
import { Still } from "../stage/Still";
import type { Scene } from "./scene";

/** Where the person of an own talk stands. The same flat style as the street, in the last light of the day, and few things: the
 *  person and the words are what counts. Which scene it is, scene.ts says. */
export function Place({ place, market = false, city = "bengaluru" }: { place: Scene; market?: boolean; city?: string | undefined }) {
  if (place === "ride") return <Still city={city} />;
  const looks = PEOPLE[city] ?? PEOPLE.bengaluru!;
  const { towel: _, ...plain } = looks;
  const { wall, low, floor } = ROOMS[place];
  return (
    <svg className="still place" viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="place-cam">
        {/* Wider than the picture, so that a wide screen can move the person to the side */}
        <rect x="-800" width="2800" height="900" fill={wall} />
        <rect x="-800" y="430" width="2800" height="470" fill={low} />
        <rect x="-800" y="600" width="2800" height="300" fill={floor} />
        {place === "home" ? <Door /> : place === "clinic" ? <Clinic /> : place === "bus" ? <Bus /> : place === "room" ? <Room /> : null}
        <g transform="translate(600 254) scale(2.12)">
          {place !== "counter" && <ellipse cy="163" rx="46" ry="6" fill="#0b070d" opacity="0.3" />}
          <path d="M-28 54h56l4 108H8L0 84l-8 78h-24Z" fill={looks.sari?.[0] ?? "#2c2430"} />
          <Person key={city} looks={place === "home" ? looks : place === "clinic" ? { ...plain, shirt: "#f4efe4" } : plain} />
          {place === "clinic" && <path d="M-11 8c0 14 4 20 11 24 7-4 11-10 11-24M0 32v10" fill="none" stroke="#2c2430" strokeWidth="2.600" strokeLinecap="round" />}
        </g>
        {place === "counter" && <Counter market={market} />}
      </g>
    </svg>
  );
}

const ROOMS = {
  home: { wall: "#b9694a", low: "#a65a40", floor: "#6b3c33" },
  counter: { wall: "#7d4a55", low: "#6f404c", floor: "#4a2c38" },
  clinic: { wall: "#5f8f86", low: "#4d7b74", floor: "#36534f" },
  bus: { wall: "#d8c9a4", low: "#2f6f78", floor: "#33414a" },
  room: { wall: "#6c6582", low: "#5d5673", floor: "#3d374c" },
} as const;

/** A front door with mango leaves and marigold over it, a lit window and a plant */
function Door() {
  return (
    <>
      <path d="M392 600h416l26 34H366Z" fill="#8d5546" />
      <path d="M424 56h352v544H424Z" fill="#f0d9ae" />
      <path d="M448 80h304v520H448Z" fill="#1c5f57" />
      <path d="M600 80v520" stroke="#0f423d" strokeWidth="5" />
      <path d="M472 108h104v150H472ZM624 108h104v150H624ZM472 288h104v278H472ZM624 288h104v278H624Z" fill="#247168" />
      <path d="M424 62c60 26 116 26 176 6 60 20 116 20 176-6" fill="none" stroke="#5a3a22" strokeWidth="3" />
      <path d="M438 70l10 42 10-38ZM478 80l10 42 10-40ZM518 82l10 42 10-42ZM558 78l10 42 10-44ZM622 76l10 44 10-42ZM662 82l10 42 10-42ZM702 82l10 40 10-42ZM742 74l10 38 10-42Z" fill="#3f8a4d" />
      <g fill="#f7a21e">
        <circle cx="428" cy="66" r="9" /><circle cx="468" cy="78" r="9" /><circle cx="508" cy="83" r="9" /><circle cx="548" cy="80" r="9" /><circle cx="600" cy="70" r="11" />
        <circle cx="652" cy="80" r="9" /><circle cx="692" cy="83" r="9" /><circle cx="732" cy="78" r="9" /><circle cx="772" cy="66" r="9" />
      </g>
      {/* the window */}
      <path d="M150 170h190v210H150Z" fill="#f0d9ae" />
      <path d="M166 186h158v178H166Z" fill="#ffcf7d" />
      <path d="M206 186v178M245 186v178M284 186v178M166 275h158" stroke="#8a4a35" strokeWidth="7" />
      {/* tulsi in its pot */}
      <path d="M900 520h104l-14 84h-76Z" fill="#c9764a" />
      <path d="M892 506h120v22H892Z" fill="#d98a5b" />
      <path d="M952 508c-8-40-6-70 0-104M952 470c-26-6-40-22-44-46 26 2 42 18 44 46ZM952 446c24-6 38-20 42-44-24 2-40 16-42 44ZM952 412c-18-10-24-26-20-46 16 10 24 26 20 46ZM952 410c14-10 20-24 18-42-14 8-20 24-18 42ZM952 496c26-2 42-12 52-32-26-2-44 10-52 32Z" fill="#3f8a4d" stroke="#2f6d3c" strokeWidth="3" />
    </>
  );
}

/** A shop, a bank and an office all have a plain counter. In the market a crate of vegetables stands on it. */
function Counter({ market }: { market: boolean }) {
  return (
    <>
      <path d="M-800 500h2800v34H-800Z" fill="#e0b47a" />
      <path d="M-800 534h2800v366H-800Z" fill="#94573f" />
      <path d="M-800 534h2800v12H-800Z" fill="#0b070d" opacity="0.18" />
      <path d="M210 580h230v210H210ZM485 580h230v210H485ZM760 580h230v210H760Z" fill="#a5654a" />
      {market ? (
        <Crate />
      ) : (
        <>
          {/* a bill book and a pen */}
          <path d="M770 486h112l10 14H760Z" fill="#fdf8ec" />
          <path d="M846 482l34-22" stroke="#1c5f57" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
    </>
  );
}

/** Tomatoes and two bunches of greens */
function Crate() {
  return (
    <g transform="translate(-34 40) scale(0.92 0.92)">
      <path d="M716 420c-14-34-8-58 6-74 14 18 18 44 10 74ZM738 420c-4-38 8-62 28-76 8 24 2 52-12 76Z" fill="#3f8a4d" stroke="#2f6d3c" strokeWidth="3" />
      <g fill="#d2452f">
        <circle cx="784" cy="408" r="22" /><circle cx="828" cy="404" r="23" /><circle cx="872" cy="408" r="22" /><circle cx="806" cy="382" r="21" /><circle cx="850" cy="380" r="21" />
      </g>
      <path d="M799 366l7-6 7 6M843 364l7-6 7 6M777 390l7-6 7 6M821 385l7-6 7 6M865 390l7-6 7 6" fill="none" stroke="#2f6d3c" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M692 416h214v84H692Z" fill="#a8733f" />
      <path d="M692 416h214v22H692ZM692 447h214v22H692ZM692 478h214v22H692Z" fill="#d9a866" />
      <path d="M692 416h14v84h-14ZM892 416h14v84h-14Z" fill="#c08d4e" />
    </g>
  );
}

/** A small clinic: the plus sign, a window with a curtain, and the bed with its sheet */
function Clinic() {
  return (
    <>
      <path d="M-800 426h2800v8H-800Z" fill="#dfe8dc" opacity="0.7" />
      <path d="M796 130h210v210H796Z" fill="#f2ede0" />
      <path d="M812 146h178v178H812Z" fill="#ffdf9e" />
      <path d="M901 146v178M812 235h178" stroke="#f2ede0" strokeWidth="8" />
      <path d="M780 122h242v14H780Z" fill="#c99a5c" />
      <path d="M786 136h54c6 80-4 150-30 214h-24ZM1016 136h-54c-6 80 4 150 30 214h24Z" fill="#dfe8dc" />
      <circle cx="316" cy="210" r="62" fill="#f2ede0" />
      <path d="M300 170h32v24h24v32h-24v24h-32v-24h-24v-32h24Z" fill="#2f7d5b" />
      <path d="M96 512h336v28H96Z" fill="#f2ede0" />
      <path d="M96 540h336v26H96Z" fill="#b8d0c8" />
      <path d="M110 566h12v66h-12ZM406 566h12v66h-12Z" fill="#dfe8dc" />
      <path d="M108 484h92c12 0 18 12 18 28H96c0-16 2-28 12-28Z" fill="#fdf8ec" />
    </>
  );
}

/** Inside a city bus: the windows with the last light, the rail with its straps, two poles and the backs of the seats */
function Bus() {
  return (
    <>
      <path d="M-800 0h2800v56H-800Z" fill="#c4b38a" />
      <g fill="#f0a35a">
        <path d="M-440 130h300v250h-300ZM-110 130h300v250h-300ZM220 130h300v250H220ZM550 130h300v250H550ZM880 130h300v250H880ZM1210 130h300v250h-300Z" />
      </g>
      <path d="M-440 300l60-30h70v-40h60v50h110v100h-300ZM-110 290h80v-40h70v60h150v70h-300ZM220 310h90v-60h60v40h150v90H220ZM550 280h70v40h110v-60h70v50h50v70H550ZM880 300h110v-50h70v40h120v90H880ZM1210 270h90v40h210v70h-300Z" fill="#8a4a52" />
      <path d="M-440 206h300M-110 206h300M220 206h300M550 206h300M880 206h300M1210 206h300" stroke="#d8c9a4" strokeWidth="8" />
      <path d="M-800 430h2800v12H-800Z" fill="#f7c51e" />
      <path d="M-800 88h2800" stroke="#7d8890" strokeWidth="10" />
      <g fill="none" stroke="#2c2430" strokeWidth="7">
        <path d="M150 92v44M370 92v44M830 92v44M1050 92v44" />
      </g>
      <g fill="none" stroke="#fdf8ec" strokeWidth="8" strokeLinejoin="round">
        <path d="M150 136l-24 42h48ZM370 136l-24 42h48ZM830 136l-24 42h48ZM1050 136l-24 42h48Z" />
      </g>
      <path d="M262 56v560M938 56v560" stroke="#f7c51e" strokeWidth="14" />
      <g fill="#1c4f57">
        <path d="M-60 640V500c0-20 12-32 32-32h176c20 0 32 12 32 32v140ZM1020 640V500c0-20 12-32 32-32h176c20 0 32 12 32 32v140Z" />
      </g>
      <path d="M-28 478h176M1052 478h176" stroke="#7d8890" strokeWidth="8" strokeLinecap="round" />
    </>
  );
}

/** A quiet room that can be any place: a window with the last light, and a plant */
function Room() {
  return (
    <>
      <path d="M-800 592h2800v8H-800Z" fill="#8a83a0" />
      <path d="M180 120h230v270H180Z" fill="#e6dcc8" />
      <path d="M196 136h198v238H196Z" fill="#f0b070" />
      <path d="M196 310c40-26 70-24 100-6 34 18 66 14 98-8v78H196Z" fill="#a8606a" />
      <path d="M295 136v238M196 236h198" stroke="#e6dcc8" strokeWidth="8" />
      <path d="M166 386h258v14H166Z" fill="#cdbfa6" />
      <path d="M886 520h108l-14 88h-80Z" fill="#d9c7a4" />
      <path d="M938 522c-10-60-8-110 2-160M938 470c-34-10-56-34-62-72 36 6 58 30 62 72ZM940 430c34-10 54-34 58-70-34 6-56 30-58 70ZM940 380c-22-18-28-42-20-70 24 18 30 42 20 70ZM940 500c30-2 52-16 66-42-32-4-56 12-66 42Z" fill="#4f8f5c" stroke="#3b7048" strokeWidth="3" />
    </>
  );
}
