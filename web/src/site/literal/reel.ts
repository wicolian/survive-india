// A film of a canvas with its sound, recorded on this phone. Nothing leaves it. The clip of the front page and the song of a good
// deal are both made here.
export const WIDE = 720, TALL = 1280;
export const ADDRESS = "survive.kelashik.in";
const TYPES = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
export const INK = "#15101a", CREAM = "#fff8ea", YELLOW = "#f8c51f";

/** What this browser can record, or undefined. */
export const filmType = () =>
  typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t));

/** The tools that both films paint with. */
export function brush(g: CanvasRenderingContext2D, board: string) {
  const font = (size: number, weight = 700, family = board) => { g.font = `${weight} ${size}px ${family}`; };
  return {
    font,
    /** Smaller letters when the text is too wide. */
    fit(text: string, size: number, wide: number, weight = 700, family = board) {
      font(size, weight, family);
      const w = g.measureText(text).width;
      if (w > wide) font(Math.floor((size * wide) / w), weight, family);
    },
    box(x: number, y: number, w: number, h: number, fill: string, r = 22) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); },
    lines(text: string, wide: number) {
      const out: string[] = [];
      for (const word of text.split(" ")) {
        const last = out.at(-1);
        if (last !== undefined && g.measureText(`${last} ${word}`).width <= wide) out[out.length - 1] = `${last} ${word}`;
        else out.push(word);
      }
      return out;
    },
    /** The picture fills the film, and what is too wide is cut off on both sides. */
    cover(from: CanvasImageSource, w: number, h: number) {
      if (!w || !h) return;
      const k = Math.max(WIDE / w, TALL / h), cw = WIDE / k, ch = TALL / k;
      g.drawImage(from, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, WIDE, TALL);
    },
  };
}

/** WebKit gives the last picture of a film a length below zero, which every player reads as 82 days. This writes 1 there.
 *  Only the lengths of pictures in `moof > traf > trun` are looked at, and a film without that mistake stays as it is. */
export function mendFilm(film: ArrayBuffer): ArrayBuffer {
  const v = new DataView(film);
  const walk = (from: number, to: number): void => {
    for (let at = from; at + 8 <= to;) {
      const size = v.getUint32(at), end = at + size, name = String.fromCharCode(v.getUint8(at + 4), v.getUint8(at + 5), v.getUint8(at + 6), v.getUint8(at + 7));
      if (size < 8 || end > to) return;
      if (name === "moof" || name === "traf") walk(at + 8, end);
      if (name === "trun" && size >= 16) {
        const flags = v.getUint32(at + 8) & 0xffffff, count = v.getUint32(at + 12);
        const first = at + 16 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0), step = [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length * 4;
        if (flags & 0x100) for (let i = 0, o = first; i < count && o + 4 <= end; i++, o += step) if (v.getUint32(o) > 0x7fffffff) v.setUint32(o, 1);
      }
      at = end;
    }
  };
  walk(0, film.byteLength);
  return film;
}

export interface Tape {
  /** The film, or null when this browser made none. */
  stop(): Promise<File | null>;
  drop(): void;
}

/** `connect` leads the sound into the film and gives back how to undo that. */
export function tape(canvas: HTMLCanvasElement, ctx: () => AudioContext, connect: (into: MediaStreamAudioDestinationNode) => () => void): Tape | null {
  const type = filmType();
  if (!type) return null;
  let undo = () => {};
  const parts: Blob[] = [];
  try {
    const mix = ctx().createMediaStreamDestination();
    undo = connect(mix);
    const rec = new MediaRecorder(new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...mix.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 });
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.start(500);
    return {
      async stop() {
        if (rec.state !== "inactive") await new Promise<void>((done) => { rec.onstop = () => done(); rec.onerror = () => done(); rec.stop(); });
        undo();
        const kind = rec.mimeType.split(";")[0] ?? "", raw = new Blob(parts, { type: kind });
        const film = kind.includes("mp4") ? new Blob([mendFilm(await raw.arrayBuffer())], { type: kind }) : raw;
        return film.size > 20_000 ? new File([film], `survive-india.${kind.includes("mp4") ? "mp4" : "webm"}`, { type: kind }) : null;
      },
      drop() { if (rec.state !== "inactive") rec.stop(); undo(); },
    };
  } catch (why) {
    console.warn("This browser records no clip. It gives a picture.", why);
    undo();
    return null;
  }
}
