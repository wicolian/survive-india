import type { Lang, StreetReading } from "../contract";

/** Photos of real signs from Wikimedia Commons, with the answer that the server gave when the sample was made. */
export interface SignSample {
  id: string;
  lang: Lang;
  who: string;
  licence: string;
  page: string;
}

const COMMONS = "https://commons.wikimedia.org/wiki/File:";

export const SIGNS: SignSample[] = [
  { id: "menu-kn", lang: "kn-IN", who: "Prof tpms", licence: "CC BY-SA 4.0", page: `${COMMONS}Food_Stall_on_K.D.Circle_Mysore.jpg` },
  { id: "sweets-hi", lang: "hi-IN", who: "Ekabhishek", licence: "CC BY-SA 3.0", page: `${COMMONS}Ghantewala_in_Chandni_Chowk,_Delhi.jpg` },
  {
    id: "bus-ta",
    lang: "ta-IN",
    who: "BalaramanL",
    licence: "CC BY-SA 3.0",
    page: `${COMMONS}${encodeURIComponent("மதுரை பெரியார் பேருந்து நிலையம்(MaduraiPeriyarBusStand).jpg")}`,
  },
];

export async function readingOf(id: string): Promise<StreetReading> {
  const res = await fetch(`/signs/${id}.json`);
  if (!res.ok) throw new Error(`sign ${res.status}`);
  return (await res.json()) as StreetReading;
}

const WIDEST = 1600;

/** A phone photo is 4 to 12 MB. The reader needs 1,600 pixels, so the rest never leaves the phone. */
export async function smaller(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, WIDEST / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no jpeg"))), "image/jpeg", 0.86));
}
