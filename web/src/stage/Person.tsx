/** How each character looks without 3D. The same colours as the 3D people. */
export interface Looks {
  skin: string;
  shirt: string;
  hair?: string;
  /** 0: no moustache */
  tache?: number;
  towel?: string;
  turban?: string;
  glasses?: boolean;
  sari?: [string, string];
}

/** The people of the 3D street, in the same colours. */
const KHAKI = "#c2a05c";
export const PEOPLE: Record<string, Looks> = {
  bengaluru: { skin: "#b57549", shirt: KHAKI, towel: "#f0e6d6" },
  chennai: { skin: "#9a5f3a", shirt: "#b99a58", tache: 1.2, towel: "#faf6ea" },
  hyderabad: { skin: "#a96c42", shirt: "#b8a06a", tache: 0.8, towel: "#eadfca" },
  delhi: { skin: "#c0845a", shirt: "#8f9aa8", tache: 1.3, towel: "#b8402a" },
  kolkata: { skin: "#b47c54", shirt: "#b9a57a", hair: "#8e8a86", glasses: true },
  mumbai: { skin: "#ad7046", shirt: KHAKI, tache: 0.9 },
  kochi: { skin: "#a26a44", shirt: KHAKI, tache: 1.25, towel: "#faf6ea" },
  ahmedabad: { skin: "#b87c50", shirt: KHAKI, tache: 1.1, towel: "#c8264a" },
  amritsar: { skin: "#c58a60", shirt: "#b8a878", tache: 1.2, turban: "#e07a1e" },
  bhubaneswar: { skin: "#a66e48", shirt: KHAKI, tache: 0.9, towel: "#c8262e" },
  fruit: { skin: "#a8683f", shirt: "#b5203c", tache: 0, sari: ["#1f8f7a", "#f2b63a"] },
  flowers: { skin: "#9c6238", shirt: "#2f7fb0", tache: 0.75, towel: "#fff3dc" },
};

const DARK = "#17100e";

/** One character that the whole still street shares: drawn from the neck (0, 0), and moved by the state on the stage
 *  (`data-npc`, `--mouth`) in stage.css. A pose turns the outer group
 *  and a loop moves the group in it: Chrome drops one of the two when they are on the same group. `only` draws one half, so that a car door can stand between the two. */
export function Person({ looks, only, long = true, phone }: { looks: Looks; only?: "far" | "near"; long?: boolean; phone?: boolean }) {
  const { skin, shirt, hair = DARK, tache = 1, towel, turban, glasses, sari } = looks;
  const arm = (side: "far" | "near", x: number) => (
    <g transform={`translate(${x} 15)`}>
      <g className={`who-arm ${side}`}>
        <path d="M0 0v25" stroke={shirt} strokeWidth="15" strokeLinecap="round" />
        <g transform="translate(0 26)">
          <g className={`who-fore ${side}`}><g className={`fore-loop ${side}`}>
            <path d="M0 0v20" stroke={skin} strokeWidth="9" strokeLinecap="round" />
            {phone && side === "near" && <rect x="-7" y="14" width="9" height="24" rx="2.500" fill="#120a12" transform="rotate(24 0 24)" />}
            <circle cy="24" r="6.500" fill={skin} />
            {/* The first finger, at the edge of the hand, with the thumb beside it and three fingers folded. In the middle it is another sign. */}
            {side === "near" && (
              <g className="who-point" fill="none" strokeLinecap="round">
                <path d="M4.500 26v13" stroke={skin} strokeWidth="4.200" />
                <path d="M5 21l6 4.500" stroke={skin} strokeWidth="4" />
                <path d="M1.500 24v5M-1.800 24v5M-4.600 24.500v3" stroke="#0b070d" strokeOpacity="0.32" strokeWidth="1.100" />
              </g>
            )}
          </g></g>
        </g>
      </g>
    </g>
  );
  if (only === "far") return <g className="who"><g className="who-loop">{arm("far", -24)}</g></g>;
  return (
    <g className="who"><g className="who-loop">
      {!only && arm("far", -24)}
      <path d={long ? "M-31 60v-34c0-16 10-23 31-23s31 7 31 23v34Z" : "M-31 16C-28 7-18 3 0 3s28 4 31 13Z"} fill={shirt} />
      {sari ? (
        <path d={long ? "M-24 7C-6 16 14 34 24 60H-31V20Z" : "M-24 7-31 16Z"} fill={sari[0]} stroke={sari[1]} strokeWidth="2.500" />
      ) : (
        <path d="M-9 3 0 14 9 3" fill={skin} stroke="#0b070d" strokeOpacity="0.3" strokeWidth="1.500" />
      )}
      {towel && long && <path d="M-21 5c-3 14-3 26-1 40M20 5c3 12 3 22 1 34" fill="none" stroke={towel} strokeWidth="8" />}
      <g className="who-head"><g className="head-loop">
        <path d="M-7-8h14V6c-4 5-10 5-14 0Z" fill={skin} />
        <path d="M-7-3c4 4 10 4 14 0v5c-4 4-10 4-14 0Z" fill="#0b070d" opacity="0.28" />
        {sari && <circle cx="17" cy="-33" r="10" fill={hair} />}
        <circle cx="-19" cy="-23" r="4.500" fill={skin} />
        <circle cx="19" cy="-23" r="4.500" fill={skin} />
        <path d="M-19-28C-19-42-11-47 0-47S19-42 19-28C19-10 11-1 0-1S-19-10-19-28Z" fill={skin} />
        {turban ? (
          <>
            <path d="M-19-19C-19-3-10 5 0 5S19-3 19-19C15-9 9-14 0-14S-15-9-19-19Z" fill={hair} />
            <path d="M-23-30C-24-58 24-58 23-30 12-40-10-40-23-30Z" fill={turban} />
            <path d="M-21-35C-9-52 9-51 21-46M-20-41C-8-55 6-55 15-51" fill="none" stroke="#0b070d" strokeOpacity="0.28" strokeWidth="2" />
          </>
        ) : (
          <path d={sari ? "M-20-24C-24-54 24-54 20-24 18-37 8-42 0-43-8-42-18-37-20-24Z" : "M-20-27C-24-56 24-56 20-27 18-37 11-40-1-39-12-38-18-36-20-27Z"} fill={hair} />
        )}
        <g className="who-brows" fill="none" stroke={hair} strokeWidth="3" strokeLinecap="round">
          <g transform="translate(-8 -33)">
            <path className="who-brow left" d="M-5 1q5-3 10 0" />
          </g>
          <g transform="translate(8 -33)">
            <path className="who-brow right" d="M-5 1q5-3 10 0" />
          </g>
        </g>
        <g transform="translate(0 -25)">
          <g className="who-eyes">
            <ellipse cx="-8" rx="5" ry="4.300" fill="#fff8ea" />
            <ellipse cx="8" rx="5" ry="4.300" fill="#fff8ea" />
            <g className="who-look" fill={DARK}>
              <circle cx="-8.500" r="2.500" />
              <circle cx="7.500" r="2.500" />
            </g>
          </g>
          <path className="who-smiling" d="M-13 1q5-6 10 0M3 1q5-6 10 0" fill="none" stroke={DARK} strokeWidth="2.600" strokeLinecap="round" />
        </g>
        {glasses && <path d="M-15-25a7 7 0 1 0 14 0 7 7 0 0 0-14 0ZM1-25a7 7 0 1 0 14 0 7 7 0 0 0-14 0ZM-1-26h2" fill="none" stroke={DARK} strokeWidth="1.800" />}
        {sari && <circle className="who-bindi" cy="-36" r="2" fill="#b8322a" />}
        <path d="M-1-22q-4 6 1.500 6.500" fill="none" stroke="#0b070d" strokeOpacity="0.4" strokeWidth="1.800" strokeLinecap="round" />
        <g transform="translate(0 -8)">
          <path className="who-line" d="M-5-1q5 3 10 0" fill="none" stroke="#5a1f1a" strokeWidth="2.200" strokeLinecap="round" />
          <path className="who-frown" d="M-6 2q6-6 12 0" fill="none" stroke="#5a1f1a" strokeWidth="2.600" strokeLinecap="round" />
          <path className="who-grin" d="M-9-3q9 3 18 0-2 9-9 9T-9-3Z" fill="#fff8ea" stroke="#5a1f1a" strokeWidth="1.200" />
          <ellipse className="who-mouth" rx="6" ry="6" fill="#4a1512" />
        </g>
        {tache > 0 && <path transform={`translate(0 -13) scale(${tache})`} d="M-12 2C-9-4-4-4 0-1.500 4-4 9-4 12 2 7 3 3 2.500 0 1-3 2.500-7 3-12 2Z" fill={hair} />}
        <g className="who-steam" fill="#fff3dc">
          <circle cx="-26" cy="-36" r="5" />
          <circle cx="-33" cy="-41" r="7" />
          <circle cx="26" cy="-36" r="5" />
          <circle cx="33" cy="-41" r="7" />
        </g>
        <g transform="translate(-31 -50)">
          <path className="who-ask" d="M-6-4c0-12 15-12 15-2 0 7-8 6-8 13M1 15v.1" fill="none" stroke="#ffe08a" strokeWidth="5" strokeLinecap="round" />
        </g>
      </g></g>
      {arm("near", 24)}
    </g></g>
  );
}
