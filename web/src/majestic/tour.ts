import type { Lang } from "../contract";
import lines from "../site/literal/lines.json";
import bargains from "./bargain.json";
import made from "./clips.json";

export interface Said { own: string; roman: string; en: string }
/** The clips of the driver that are there. A stop without one shows his picture and his words. */
export type Clip = "ask" | "less" | "deal" | "hint" | "listen" | "nod";
export interface Stop {
  id: string;
  scene: string;
  lang: Lang;
  /** For the `lang` of the page, so that the right letters are drawn. */
  tag: string;
  language: string;
  city: string;
  driver: string;
  place: string;
  thing: string;
  words: readonly { own: string; roman: string }[];
  /** Where the word of the lesson stands in `words`. */
  at: number;
  line: Said;
  meant: Said;
  heard: Said;
  /** True: the ear only asks in this language, and nobody hears that the other word was said. */
  gentle: boolean;
  sound: { letters: string; tip: string };
  asked: number;
  low: number;
  less: number;
  deal: number;
  says: Record<"ask" | "less" | "deal" | "hint", Said>;
  /** What the player offers: first `low`, then `deal`. `number`: how many words at the start are the price. */
  offers: readonly [Offer, Offer];
  /** A drawing of the word, when there is an honest one. */
  picture: string | null;
  files: { still: string; small: string; twist: string; win: string; good: string; other: string; line: string; clips: Partial<Record<Clip | "say1" | "say2", string>> };
}
export interface Offer extends Said { number: number }

interface Raw {
  id: string; scene: string; lang: string; driver: string; ride: { to: string }; gentle: boolean;
  words: { own: string; roman: string }[]; at: number; en: string[]; meant: Said; heard: Said; sound: { letters: string; tip: string };
}

const stalls: Raw[] = [
  {
    id: "flowers", scene: "bengaluru-flowers", lang: "kn-IN", driver: "Darshan", ride: { to: "City Market" }, gentle: false,
    words: [{ own: "ಒಂದು", roman: "ondu" }, { own: "ಮೊಳ", roman: "moLa" }, { own: "ಹೂವು", roman: "huuvu" }, { own: "ಕೊಡಿ", roman: "koDi" }],
    at: 2, en: ["Give me a length of ", "flowers", ""],
    meant: { own: "ಹೂವು", roman: "huuvu", en: "flower" }, heard: { own: "ಹಾವು", roman: "haavu", en: "snake" },
    sound: { letters: "uu", tip: "round your lips and hold the oo" },
  },
  {
    id: "fruit", scene: "bengaluru-fruit", lang: "kn-IN", driver: "Savitha", ride: { to: "Gandhi Bazaar" }, gentle: false,
    words: [{ own: "ನನಗೆ", roman: "nanage" }, { own: "ಚಿಲ್ಲರೆ", roman: "chillare" }, { own: "ಬೇಕು", roman: "beeku" }],
    at: 2, en: ["I ", "need", " change"],
    meant: { own: "ಬೇಕು", roman: "beeku", en: "need" }, heard: { own: "ಬೆಕ್ಕು", roman: "bekku", en: "cat" },
    sound: { letters: "ee", tip: "hold the ee, and keep the k short" },
  },
];

/** The order of the path. */
const ORDER: [id: string, language: string, thing: string, picture: string | null][] = [
  ["village", "Kannada", "an auto", "hut"],
  ["rain", "Tamil", "an auto", null],
  ["ox", "Hindi", "an auto", "bull"],
  ["person", "Malayalam", "an auto", null],
  ["promise", "Punjabi", "an auto", null],
  ["taxi", "Bengali", "a taxi", null],
  ["bridge", "Marathi", "an auto", "bridge"],
  ["vehicle", "Gujarati", "an auto", "car"],
  ["old", "Telugu", "an auto", null],
  ["empty", "Odia", "an auto", null],
  ["flowers", "Kannada", "jasmine", "flower"],
  ["fruit", "Kannada", "bananas", null],
];

const all = [...(lines as unknown as Raw[]), ...stalls];
const clips = made as Record<string, { files: string[]; says: Partial<Stop["says"]> } | undefined>;
const base = "./";
/** The program that writes a language in Latin letters is hard to read for one word that everybody knows. */
const EASY: Record<string, string> = { Tjakshi: "Taxi" };

export const tour: readonly Stop[] = ORDER.map(([id, language, thing, picture]) => {
  const raw = all.find((l) => l.id === id)!;
  const { asked, low, less, deal, says, offers } = bargains[id as keyof typeof bargains];
  const city = raw.scene.split("-")[0]!;
  const words = raw.words.map((w) => ({ ...w, roman: EASY[w.roman] ?? w.roman }));
  const stall = id === "flowers" || id === "fruit";
  return {
    id, language, thing, picture, asked, low, less, deal,
    // The card has the words of the film. A line without a film has the words of the scene.
    says: { ...says, ...clips[id]?.says },
    offers: [offers[0]!, offers[1]!] as const,
    scene: raw.scene, driver: raw.driver, gentle: raw.gentle, words, at: raw.at, meant: raw.meant, heard: raw.heard, sound: raw.sound,
    lang: raw.lang as Lang,
    tag: raw.lang === "od-IN" ? "or" : raw.lang.slice(0, 2),
    city: city[0]!.toUpperCase() + city.slice(1),
    place: raw.ride.to,
    line: { own: words.map((w) => w.own).join(" "), roman: words.map((w) => w.roman).join(" "), en: raw.en.join("") },
    files: {
      still: `${base}${id}/actor.webp`,
      small: `${base}${id}/small.webp`,
      twist: `${base}${id}/twist.mp4`,
      win: `${base}${id}/win.mp4`,
      good: `${base}${id}/a.mp3`,
      other: `${base}${id}/b.mp3`,
      line: stall ? `${base}${id}/right.mp3` : `${base}../literal/${id}-right.mp3`,
      clips: Object.fromEntries((clips[id]?.files ?? []).map((file) => [file.split(".")[0]!, `${base}${id}/${file}`])),
    },
  };
});
