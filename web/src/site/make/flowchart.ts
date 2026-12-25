// A mermaid "flowchart TD" as an SVG, made at build time. The mermaid package is bigger than the whole site.
// It draws boxes, arrows and the words on arrows: what the docs use. Anything else in the chart is an error at build time.

interface Box { id: string; text: string; ask: boolean; level: number; x: number; y: number; w: number; h: number }
interface Arrow { from: string; to: string; says: string }

const FONT = 15;
const LINE = 20;
const GAP = { x: 24, y: 52 };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const wide = (s: string) => s.length * FONT * 0.535;

function wrap(text: string, most: number): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (wide(next) > most && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

export function flowchart(source: string): string {
  const boxes = new Map<string, Box>();
  const arrows: Arrow[] = [];
  const NODE = String.raw`(\w+)(?:\["([^"]*)"\]|\{"([^"]*)"\}|\("([^"]*)"\))?`;
  const EDGE = new RegExp(`^${NODE}\\s*-->\\s*(?:\\|"?([^"|]*)"?\\|\\s*)?${NODE}$`);
  const seen = (id: string, box?: string, ask?: string, round?: string) => {
    const text = box ?? ask ?? round;
    const old = boxes.get(id);
    if (!old) boxes.set(id, { id, text: text ?? id, ask: ask !== undefined, level: 0, x: 0, y: 0, w: 0, h: 0 });
    else if (text) Object.assign(old, { text, ask: ask !== undefined });
  };
  for (const raw of source.split("\n").slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(EDGE);
    if (!m) throw new Error(`docs: this line of the chart cannot be drawn: ${line}`);
    seen(m[1]!, m[2], m[3], m[4]);
    seen(m[6]!, m[7], m[8], m[9]);
    arrows.push({ from: m[1]!, to: m[6]!, says: m[5] ?? "" });
  }

  // Each box stands below everything that leads to it.
  for (let n = 0; n < boxes.size; n++)
    for (const a of arrows) {
      const to = boxes.get(a.to)!;
      to.level = Math.max(to.level, boxes.get(a.from)!.level + 1);
    }
  const rows: Box[][] = [];
  for (const b of boxes.values()) (rows[b.level] ??= []).push(b);
  const widest = Math.max(...rows.map((r) => r.length));
  const most = widest > 3 ? 132 : 220;
  for (const b of boxes.values()) {
    const lines = wrap(b.text, rows[b.level]!.length > 3 ? most : 230);
    b.w = Math.max(...lines.map(wide)) + 32;
    b.h = lines.length * LINE + 22;
    b.text = lines.join("\n");
  }
  const rowWidth = (r: Box[]) => r.reduce((n, b) => n + b.w, 0) + GAP.x * (r.length - 1);
  const width = Math.ceil(Math.max(...rows.map(rowWidth)) + 130);
  let y = 2;
  for (const r of rows) {
    const h = Math.max(...r.map((b) => b.h));
    let x = (width - rowWidth(r)) / 2;
    for (const b of r) {
      Object.assign(b, { x, y: y + (h - b.h) / 2 });
      x += b.w + GAP.x;
    }
    y += h + GAP.y;
  }
  const height = y - GAP.y + 2;

  const lines = arrows.map((a) => {
    const f = boxes.get(a.from)!;
    const t = boxes.get(a.to)!;
    const x1 = f.x + f.w / 2, y1 = f.y + f.h, x2 = t.x + t.w / 2, y2 = t.y - 5;
    const far = t.level - f.level > 1;
    const side = Math.max(...[...boxes.values()].filter((b) => b.level > f.level && b.level < t.level).map((b) => b.x + b.w), 0) + 26;
    const path = far
      ? `M${x1 + f.w / 4} ${y1}C${side} ${y1 + 24} ${side} ${y1 + 30} ${side} ${(y1 + y2) / 2}S${side} ${y2 - 28} ${x2 + t.w / 4} ${y2}`
      : `M${x1} ${y1}C${x1} ${y1 + 22} ${x2} ${y2 - 24} ${x2} ${y2}`;
    const mid = far ? { x: side + 6, y: (y1 + y2) / 2, at: "start" } : { x: (x1 + x2) / 2 + 8, y: (y1 + y2) / 2 + 4, at: "start" };
    return `<path d="${path}"/>${a.says ? `<text x="${mid.x}" y="${mid.y}" text-anchor="${mid.at}">${esc(a.says)}</text>` : ""}`;
  });
  const shapes = [...boxes.values()].map((b) => {
    const text = b.text.split("\n");
    const tone = /^slip/.test(b.text) ? "wrong" : /^ok/.test(b.text) ? "right" : /^unsure/.test(b.text) ? "unsure" : b.ask ? "ask" : "";
    return `<g data-tone="${tone}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.ask ? b.h / 2 : 8}"/>${text
      .map((s, n) => `<text x="${b.x + b.w / 2}" y="${b.y + 11 + LINE * n + 15}" text-anchor="middle">${esc(s)}</text>`)
      .join("")}</g>`;
  });
  // A person who cannot see the picture gets the same steps as a list.
  const spoken = arrows.map((a) => `${flat(boxes.get(a.from)!)}${a.says ? `, ${a.says}` : ""}, then ${flat(boxes.get(a.to)!)}.`).join(" ");
  return `<figure class="chart" tabindex="0"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(spoken).replace(/"/g, "&quot;")}"><defs><marker id="tip" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 8 4 0 8Z"/></marker></defs><g class="arrows">${lines.join("")}</g>${shapes.join("")}</svg></figure>`;
}

const flat = (b: Box) => b.text.replace(/\n/g, " ");
