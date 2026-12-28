// The song of a good deal as a film to share: the street, the words in time, and what the player saved.
import { ADDRESS, brush, CREAM, INK, tape, TALL, WIDE, YELLOW, type Tape } from "../site/literal/reel";
import { hitAt, type Song } from "../game/song";

export interface FilmText {
  /** The words as the player sees them on the screen, line by line. */
  lines: { words: string[]; means: string; lang: string }[];
  was: number;
  paid: number;
  saved: string;
  name: string;
}
export interface Film { tape: Tape; paint(): void; /** The last picture once more: a film takes only what is painted. */ hold(): void }

/** Null: this browser records nothing. `ctx` must run already. */
export function filmOf(street: HTMLCanvasElement, song: Song, text: FilmText, ctx: AudioContext): Film | null {
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDE, height: TALL }), g = canvas.getContext("2d", { alpha: false })!;
  const family = getComputedStyle(document.body).fontFamily, { font, fit, cover } = brush(g, family), mid = WIDE / 2, HIT_AT = hitAt(song.sheet);
  g.lineJoin = "round";
  const shade = g.createLinearGradient(0, TALL * 0.6, 0, TALL);
  shade.addColorStop(0, "rgb(21 16 26 / 0)");
  shade.addColorStop(0.55, "rgb(21 16 26 / 0.72)");
  shade.addColorStop(1, INK);

  /** Letters with a dark edge, so that they can be read on any street. */
  const write = (what: string, x: number, y: number, fill: string, edge = 10) => {
    g.lineWidth = edge;
    g.strokeStyle = INK;
    g.strokeText(what, x, y);
    g.fillStyle = fill;
    g.fillText(what, x, y);
  };
  const words = (at: number) => {
    const n = song.sheet.lines.findLastIndex((l) => at >= l.at[0]! - 0.06);
    const line = song.sheet.lines[n], own = text.lines[n];
    if (!line || !own) return;
    let size = 92;
    const width = (w: string) => g.measureText(w).width, wide = WIDE - 72;
    font(size, 800);
    const longest = Math.max(...own.words.map(width));
    if (longest > wide) size = Math.floor((size * wide) / longest);
    // one row, or two rows of about the same length
    let rows: number[][] = [own.words.map((_, i) => i)], gap = 0;
    const long = (row: number[]) => row.reduce((s, i) => s + width(own.words[i]!) + gap, -gap);
    const measure = () => { font(size, 800); gap = size * 0.36; };
    measure();
    if (long(rows[0]!) > wide && own.words.length > 1) {
      const cuts = own.words.slice(1).map((_, i) => [rows[0]!.slice(0, i + 1), rows[0]!.slice(i + 1)]);
      rows = cuts.sort((a, b) => Math.max(...a.map(long)) - Math.max(...b.map(long)))[0]!;
      const most = Math.max(...rows.map(long));
      if (most > wide) { size = Math.floor((size * wide) / most); measure(); }
    }
    const step = size * 1.08, last = 1088, top = last - (rows.length - 1) * step;
    g.textAlign = "left";
    rows.forEach((row, r) => {
      let x = (WIDE - long(row)) / 2;
      for (const i of row) {
        const w = own.words[i]!, since = at - line.at[i]!, sung = since >= -0.04, wide = width(w);
        // It jumps and grows, a long word less, so that it never touches the next one.
        const jump = sung ? Math.exp(-Math.max(0, since) * 9) : 0, pop = 1 + Math.min(0.16, (gap * 0.5) / wide) * jump;
        g.save();
        g.translate(x + wide / 2, top + r * step - size * 0.1 * jump);
        g.scale(pop, pop);
        write(w, -wide / 2, 0, sung ? YELLOW : CREAM, 14);
        g.restore();
        x += wide + gap;
      }
    });
    if (own.means) {
      g.textAlign = "center";
      fit(own.means, 38, wide, 600);
      write(own.means, mid, 1146, CREAM, 8);
    }
  };
  const price = (at: number) => {
    const big = at >= HIT_AT, k = big ? 1 + 0.35 * Math.exp(-(at - HIT_AT) * 10) : 1;
    g.textAlign = "center";
    g.save();
    g.translate(mid, big ? 1050 : 76);
    g.scale(k, k);
    const now = `₹${text.paid}`, was = text.was > text.paid ? `₹${text.was}` : "";
    const a = big ? 76 : 38, b = big ? 168 : 68;
    font(a, 600);
    const wa = was ? g.measureText(was).width : 0;
    font(b, 800);
    const wb = g.measureText(now).width, gap = was ? b * 0.24 : 0, x = -(wa + gap + wb) / 2;
    if (!big) {
      // A quiet plate, so that no shop sign stands behind the price.
      g.fillStyle = "rgb(21 16 26 / 0.78)";
      g.beginPath(); g.roundRect(x - 30, -48, wa + gap + wb + 60, 96, 48); g.fill();
    }
    g.textAlign = "left";
    write(now, x + wa + gap, b * 0.36, YELLOW, 14);
    if (was) {
      font(a, 600);
      write(was, x, b * 0.28, CREAM, 10);
      g.strokeStyle = "#e2432f";
      g.lineWidth = big ? 9 : 6;
      g.beginPath(); g.moveTo(x - 8, b * 0.28 - a * 0.28); g.lineTo(x + wa + 8, b * 0.28 - a * 0.42); g.stroke();
    }
    g.restore();
    g.textAlign = "center";
    if (big) { fit(text.saved, 46, WIDE - 96, 700); write(text.saved, mid, 1172, CREAM, 9); }
  };

  const paint = () => {
    const at = song.at();
    g.fillStyle = INK;
    g.fillRect(0, 0, WIDE, TALL);
    cover(street, street.width, street.height);
    g.fillStyle = shade;
    g.fillRect(0, TALL * 0.6, WIDE, TALL * 0.4);
    if (at < HIT_AT) words(at);
    price(at);
    g.textAlign = "center";
    g.fillStyle = CREAM;
    font(34, 700);
    g.fillText(ADDRESS, mid, 1240);
  };
  paint();
  const made = tape(canvas, () => ctx, (mix) => {
    const src = ctx.createBufferSource();
    let over = false;
    void song.sound.arrayBuffer().then((b) => ctx.decodeAudioData(b)).then((b) => {
      if (over) return;
      src.buffer = b;
      src.connect(mix);
      src.start(0, song.at());
    }).catch(() => {});
    return () => { over = true; try { src.stop(); } catch { /* it never started */ } src.disconnect(); };
  }, 1);
  return made && { tape: made, paint, hold: () => g.drawImage(canvas, 0, 0) };
}
