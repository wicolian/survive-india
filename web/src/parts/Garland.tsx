/** Jasmine on a string, one flower for each phrase. It opens when the phrase was tried, whatever was heard. */
export type Bud = "bud" | "now" | "open";

/** The string hangs: lowest in the middle. */
const drop = (x: number) => 1 - (2 * x - 1) ** 2;

export function Garland({ buds }: { buds: Bud[] }) {
  return (
    <span className="garland" aria-hidden="true">
      <svg className="garland-string" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0 0Q50 200 100 0" vectorEffect="non-scaling-stroke" />
      </svg>
      {buds.map((bud, i) => {
        const x = (i + 0.5) / buds.length;
        return (
          <svg key={i} data-bud={bud} viewBox="-10 -10 20 20" style={{ left: `${x * 100}%`, top: `${drop(x) * 100}%` }}>
            <g className="flower">
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cy="-5" rx="3" ry="4.6" transform={`rotate(${a})`} />
              ))}
              <circle r="1.8" />
            </g>
            <path className="closed" d="M0-6.5C3.2-3 3.2 2 0 4.5-3.2 2-3.2-3 0-6.5Z" />
          </svg>
        );
      })}
    </span>
  );
}
