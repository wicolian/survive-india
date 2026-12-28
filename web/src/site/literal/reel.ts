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

/** Every box of an mp4, and what is inside the ones that hold others. */
function eachBox(v: DataView, visit: (name: string, at: number, end: number) => void, from = 0, to = v.byteLength): void {
  for (let at = from; at + 8 <= to;) {
    const end = at + v.getUint32(at), name = String.fromCharCode(v.getUint8(at + 4), v.getUint8(at + 5), v.getUint8(at + 6), v.getUint8(at + 7));
    if (end < at + 8 || end > to) return;
    visit(name, at + 8, end);
    if (/moov|trak|mdia|moof|traf/.test(name)) eachBox(v, visit, at + 8, end);
    at = end;
  }
}

/** Looks at how long each picture of an mp4 stays, and gives the longest in seconds.
 *  WebKit gives the last picture a length below zero, which every player reads as 82 days. This writes 1 there. */
export function mendFilm(film: ArrayBuffer): number {
  const v = new DataView(film);
  let clock = 0, track = 0, pictures = 0, scale = 0, usual = 0, now = 0, longest = 0;
  eachBox(v, (name, at, end) => {
    if (name === "tkhd") track = v.getUint32(at + (v.getUint8(at) ? 20 : 12));
    if (name === "mdhd") clock = v.getUint32(at + (v.getUint8(at) ? 20 : 12));
    if (name === "hdlr" && v.getUint32(at + 8) === 0x76696465) [pictures, scale] = [track, clock]; // "vide"
    if (name === "tfhd") {
      const flags = v.getUint32(at) & 0xffffff;
      now = v.getUint32(at + 4);
      usual = flags & 8 ? v.getUint32(at + 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0)) : 0;
    }
    if (name !== "trun") return;
    const flags = v.getUint32(at) & 0xffffff, step = [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length * 4;
    let o = at + 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
    if (!(flags & 0x100)) { if (now === pictures) longest = Math.max(longest, usual); return; }
    for (let n = v.getUint32(at + 4); n > 0 && o + 4 <= end; n--, o += step) {
      if (v.getUint32(o) > 0x7fffffff) v.setUint32(o, 1);
      if (now === pictures) longest = Math.max(longest, v.getUint32(o));
    }
  });
  return scale ? longest / scale : 0;
}

/** Milliseconds that a recorder has to finish its film. */
const LATE = 3000;

export interface Tape {
  /** The film, or null when this browser made none. */
  stop(): Promise<File | null>;
  drop(): void;
}

/** `connect` leads the sound into the film and gives back how to undo that. `still`: a film with a picture that stays longer than
 *  these seconds is no film. */
export function tape(canvas: HTMLCanvasElement, ctx: () => AudioContext, connect: (into: MediaStreamAudioDestinationNode) => () => void, still = Infinity): Tape | null {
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
        // Some recorders never say that they stopped. Then there is no film, and the picture is shared.
        const whole = rec.state === "inactive" || await new Promise<boolean>((done) => {
          setTimeout(() => done(false), LATE);
          rec.onstop = () => done(true);
          rec.onerror = () => done(false);
          rec.stop();
        });
        undo();
        if (!whole) return null;
        const kind = rec.mimeType.split(";")[0] ?? "", raw = new Blob(parts, { type: kind });
        let film = raw;
        if (kind.includes("mp4")) {
          const bytes = await raw.arrayBuffer();
          // A busy phone can stop to film for seconds. Nobody wants to share that.
          if (mendFilm(bytes) > still) return null;
          film = new Blob([bytes], { type: kind });
        }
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
