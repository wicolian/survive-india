import type { Receipt, SceneInfo } from "../contract";
import { t } from "../i18n";
import { cityName, cityOwnName } from "../parts/Board";

const W = 1080;
const H = 1350;

/** The card is painted here, on the phone. It holds the city, the prices and the sounds. No name, no voice, no id. */
export async function paintCard(receipt: Receipt, scene: SceneInfo, firstQuote: number): Promise<Blob> {
  await document.fonts.load('700 100px "Street"', cityOwnName(scene.city) ?? "").catch(() => []);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const sans = getComputedStyle(document.body).fontFamily;
  const type = (weight: number, px: number) => (c.font = `${weight} ${px}px ${sans}`);
  /** Shrinks the text until it fits. */
  const fit = (text: string, weight: number, px: number, width: number) => {
    while (px > 24 && (type(weight, px), c.measureText(text).width > width)) px -= 4;
    return px;
  };

  const sky = c.createLinearGradient(0, 0, 0, H);
  for (const [at, colour] of [
    [0, "#1b1430"],
    [0.38, "#57294f"],
    [0.68, "#b9553b"],
    [1, "#f2a24e"],
  ] as const)
    sky.addColorStop(at, colour);
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  // The name board
  c.fillStyle = "#0f4d33";
  c.beginPath();
  c.roundRect(80, 90, W - 160, 330, 28);
  c.fill();
  c.strokeStyle = "#f6e7bd";
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(102, 112, W - 204, 286, 16);
  c.stroke();
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const own = cityOwnName(scene.city) ?? cityName(scene.city);
  fit(own, 700, 150, W - 300);
  c.fillStyle = "#bb2a1c";
  c.fillText(own, W / 2 + 7, 277);
  c.fillStyle = "#f6e7bd";
  c.fillText(own, W / 2, 270);
  type(600, 50);
  c.fillText(cityName(scene.city), W / 2, 352);

  // The price
  c.fillStyle = "#fdf8ec";
  type(600, 54);
  c.fillText(t("share.paid"), W / 2, 545);
  type(800, 250);
  c.fillText(`₹${receipt.paid}`, W / 2, 775);
  if (firstQuote > receipt.paid) {
    const line = `${t("won.quote")} ₹${firstQuote}`;
    fit(line, 500, 50, W - 160);
    c.fillText(line, W / 2, 865);
  }

  // The sounds
  const sounds = receipt.fixed.slice(0, 3);
  if (sounds.length) {
    type(500, 44);
    c.fillText(t("share.fixed"), W / 2, 985);
    const gap = 24;
    const wide = Math.min(300, (W - 160 - gap * (sounds.length - 1)) / sounds.length);
    let x = (W - wide * sounds.length - gap * (sounds.length - 1)) / 2;
    for (const s of sounds) {
      c.fillStyle = "#17693f";
      c.beginPath();
      c.roundRect(x, 1014, wide, 176, 20);
      c.fill();
      c.fillStyle = "#fdf8ec";
      fit(s.meant, 700, 66, wide - 30);
      c.fillText(s.meant, x + wide / 2, 1088);
      fit(s.roman, 500, 38, wide - 30);
      c.fillText(s.roman, x + wide / 2, 1168);
      x += wide + gap;
    }
  }

  c.fillStyle = "#22140c";
  type(700, 46);
  c.fillText(t("app.name"), W / 2, 1262);
  type(500, 36);
  c.fillText(t("start.title"), W / 2, 1312);

  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no image"))), "image/png"));
}

export type Shared = "shared" | "saved" | "closed";

/** The share sheet of the phone. Where there is none, the picture is saved. */
export async function shareCard(card: Blob): Promise<Shared> {
  // The film of the song has its own name already.
  const file = card instanceof File ? card : new File([card], "survive-india.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: t("start.title"), url: `${location.origin}/play/` });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "closed";
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(card);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return "saved";
}
