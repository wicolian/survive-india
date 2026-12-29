import type { Lang } from "../contract";
import lines from "../site/literal/lines.json";
import bargains from "./bargain.json";
import made from "./clips.json";
import sorry from "./sorry.json";
import stalls from "./stalls.json";

export interface Said { own: string; roman: string; en: string }
/** A film and the words in it. */
export interface Shot extends Said { file: string }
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
  /** One word for the path, because three stops are in Bengaluru: "Auto", "Flowers". */
  kind: string;
  words: readonly { own: string; roman: string }[];
  /** Where the word of the lesson stands in `words`. */
  at: number;
  line: Said;
  meant: Said;
  heard: Said;
  /** True: the ear only asks in this language, and nobody hears that the other word was said. */
  gentle: boolean;
  sound: { letters: string; tip: string };
  /** Other spellings of the word that the ear writes when it is said alone. */
  also: readonly string[];
  asked: number;
  low: number;
  less: number;
  deal: number;
  says: Record<"ask" | "less" | "deal" | "hint", Said>;
  /** What the player offers: first `low`, then `deal`. `number`: how many words at the start are the price. */
  offers: readonly [Offer, Offer];
  /** An insult: the film that throws the word back, by the key of the server, and the end that all of them have. */
  rage: { openings: Record<string, Shot>; ending: Shot } | null;
  calm: Shot | null;
  sorry: Offer;
  scold: Said;
  /** A drawing of the word, when there is an honest one. */
  picture: string | null;
  files: { still: string; small: string; twist: string; win: string; good: string; other: string; line: string; clips: Partial<Record<Clip | "say1" | "say2" | "sorry", string>> };
}
export interface Offer extends Said { number: number }

interface Raw {
  id: string; scene: string; lang: string; driver: string; ride: { to: string }; gentle: boolean;
  words: { own: string; roman: string }[]; at: number; en: string[]; meant: Said; heard: Said; sound: { letters: string; tip: string };
}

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

const all = [...(lines as unknown as Raw[]), ...(stalls as Raw[])];
const clips = made as Record<string, { files: string[]; says: Partial<Stop["says"]>; rage?: Stop["rage"]; calm?: Shot } | undefined>;
const base = "./";
/** The program that writes a language in Latin letters is hard to read for one word that everybody knows. */
const EASY: Record<string, string> = { Tjakshi: "Taxi" };

/** People run "oru aaL" together, and so does the sample. The street teaches the word as it is said. */
const AS_SAID: Record<string, Partial<Raw>> = {
  person: {
    words: [{ own: "ഒരാൾ", roman: "oraaL" }, { own: "കൂടി", roman: "kuuTi" }, { own: "കയറാം", roman: "kayarraam" }],
    at: 0, en: ["", "One more person", " can get in"],
    meant: { own: "ഒരാൾ", roman: "oraaL", en: "one person" }, heard: { own: "ഒരാൽ", roman: "oraal", en: "one banyan tree" },
  },
};
/** What the ear also writes for the word of a lesson when it is said alone: "chay" for "chai", and the short everyday "huu" for "huuvu". */
const ALSO: Record<string, readonly string[]> = { taxi: ["চায়"], flowers: ["ಹೂ"] };

export const tour: readonly Stop[] = ORDER.map(([id, language, thing, picture]) => {
  const raw = { ...all.find((l) => l.id === id)!, ...AS_SAID[id] };
  const { asked, low, less, deal, says, offers } = bargains[id as keyof typeof bargains];
  const city = raw.scene.split("-")[0]!;
  const words = raw.words.map((w) => ({ ...w, roman: EASY[w.roman] ?? w.roman }));
  const at = <T extends Shot>(shot: T): T => ({ ...shot, file: `${base}${id}/${shot.file}` });
  const { rage, calm } = clips[id] ?? {};
  const stall = id === "flowers" || id === "fruit";
  return {
    id, language, thing, picture, asked, low, less, deal,
    // The card has the words of the film. A line without a film has the words of the scene.
    says: { ...says, ...clips[id]?.says },
    offers: [offers[0]!, offers[1]!] as const,
    kind: stall ? id[0]!.toUpperCase() + id.slice(1) : thing === "a taxi" ? "Taxi" : "Auto",
    rage: rage ? { openings: Object.fromEntries(Object.entries(rage.openings).map(([key, shot]) => [key, at(shot)])), ending: at(rage.ending) } : null,
    calm: calm ? at(calm) : null,
    ...sorry[id as keyof typeof sorry],
    scene: raw.scene, driver: raw.driver, gentle: raw.gentle, words, at: raw.at, meant: raw.meant, heard: raw.heard, sound: raw.sound, also: ALSO[id] ?? [],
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
