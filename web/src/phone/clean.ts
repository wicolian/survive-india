/** Samples on each side of a point. More gives a steeper edge, and this much waits for the next piece: 1 ms. */
const HALF = 24;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Changes the rate of a voice that comes in pieces. The web SDK (0.0.42) draws straight lines between the samples,
 *  and that adds a faint mirror of the voice above it, which sounds like metal. */
export function cleanRate() {
  let rates = "";
  let table: Float32Array[] = [];
  let step = 1;
  let kept = new Float32Array(0);
  /** Where the next sample is, in parts of a source sample. */
  let at = 0;

  const start = (from: number, to: number) => {
    rates = `${from}/${to}`;
    const common = gcd(from, to);
    const parts = to / common;
    step = from / common;
    // Just under half of the lower rate, so that nothing folds back.
    const edge = 0.94 * Math.min(1, to / from);
    table = Array.from({ length: parts }, (_, part) => {
      const row = Float32Array.from({ length: 2 * HALF }, (_, i) => {
        const x = i - HALF + 1 - part / parts;
        const wave = x === 0 ? edge : Math.sin(Math.PI * edge * x) / (Math.PI * x);
        return wave * (0.5 + 0.5 * Math.cos((Math.PI * x) / (HALF + 1)));
      });
      const sum = row.reduce((a, b) => a + b, 0);
      return row.map((v) => v / sum);
    });
    clear();
  };
  const clear = () => {
    kept = new Float32Array(HALF - 1);
    at = 0;
  };

  return {
    clear,
    change(input: Float32Array, from: number, to: number): Float32Array {
      if (!input.length || from === to) return input;
      if (rates !== `${from}/${to}`) start(from, to);
      const all = new Float32Array(kept.length + input.length);
      all.set(kept);
      all.set(input, kept.length);
      const parts = table.length;
      const out: number[] = [];
      for (; Math.floor(at / parts) + 2 * HALF <= all.length; at += step) {
        const first = Math.floor(at / parts);
        const row = table[at % parts]!;
        let sum = 0;
        for (let i = 0; i < 2 * HALF; i++) sum += all[first + i]! * row[i]!;
        out.push(sum);
      }
      const used = Math.min(Math.floor(at / parts), all.length);
      kept = all.slice(used);
      at -= used * parts;
      // The SDK cannot play a piece without a sample.
      return Float32Array.from(out.length ? out : [0]);
    },
  };
}
