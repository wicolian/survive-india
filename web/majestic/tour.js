import streets from "../src/site/literal/lines.json";

const stalls = [
  {
    id: "flowers",
    scene: "bengaluru-flowers",
    lang: "kn-IN",
    driver: "Darshan",
    ask: "Pick up a garland.",
    ride: { to: "Jasmine stall" },
    words: [
      ["ಒಂದು", "ondu"],
      ["ಮೊಳ", "moLa"],
      ["ಹೂವು", "huuvu"],
      ["ಕೊಡಿ", "koDi"],
    ],
    at: 2,
    en: ["Give me a length of ", "flowers", "."],
    meant: { own: "ಹೂವು", roman: "huuvu", en: "flower" },
    heard: { own: "ಹಾವು", roman: "haavu", en: "snake" },
    sound: { letters: "uu", tip: "round your lips and hold the oo sound" },
  },
  {
    id: "fruit",
    scene: "bengaluru-fruit",
    lang: "kn-IN",
    driver: "Savitha",
    ask: "Ask Savitha for change.",
    ride: { to: "Banana cart" },
    words: [
      ["ನನಗೆ", "nanage"],
      ["ಚಿಲ್ಲರೆ", "chillare"],
      ["ಬೇಕು", "beeku"],
    ],
    at: 2,
    en: ["I ", "need", " change."],
    meant: { own: "ಬೇಕು", roman: "beeku", en: "need" },
    heard: { own: "ಬೆಕ್ಕು", roman: "bekku", en: "cat" },
    sound: { letters: "ee", tip: "hold the first vowel and keep the k short" },
  },
].map((line) => ({
  ...line,
  gentle: true,
  words: line.words.map(([own, roman]) => ({ own, roman })),
}));

// Keep the street order stable for bookmarks. Replace the repeated Bengaluru
// auto exercise with the two actual market stalls.
const venues = {
  village: [
    "Kannada",
    "One seat to Majestic",
    "He’s outbid you.",
    "Get to the bus with ₹200.",
  ],
  rain: [
    "Tamil",
    "Snow on Marina Beach",
    "You ordered a mountain.",
    "Warn Selvam before the rain hits.",
  ],
  ox: [
    "Hindi",
    "The road to Karol Bagh",
    "The vine got here first.",
    "There’s an ox in the road. Warn Raju.",
  ],
  person: [
    "Malayalam",
    "Room for one more",
    "That passenger has roots.",
    "Get a friend into Biju’s auto.",
  ],
  promise: [
    "Punjabi",
    "A deal at Hall Bazaar",
    "You promised him a fan.",
    "Give Jassi your word.",
  ],
  taxi: [
    "Bengali",
    "Taxi to Gariahat",
    "Ash. All over the taxi.",
    "Hail Tapan’s yellow cab.",
  ],
  bridge: [
    "Marathi",
    "Just past the bridge",
    "That’s a lot of flowers.",
    "Tell Sachin where to stop.",
  ],
  vehicle: [
    "Gujarati",
    "Stop at Law Garden",
    "Now he’s asleep.",
    "Get Bhavesh to stop the auto.",
  ],
  old: [
    "Telugu",
    "A ride to Charminar",
    "He heard a song.",
    "Point out how old the auto is.",
  ],
  empty: [
    "Odia",
    "The last empty auto",
    "He waited until tomorrow.",
    "Tell Bapi the auto is empty.",
  ],
  flowers: [
    "Kannada",
    "One very long garland",
    "The garland just hissed.",
    "Buy flowers for the festival.",
  ],
  fruit: [
    "Kannada",
    "Change for a banana",
    "One kilo of cat.",
    "Get your change from Savitha.",
  ],
};
const exercises = [...streets, ...stalls];
export const tour = Object.entries(venues).map(
  ([id, [language, title, joke, goal]]) => {
    const line = exercises.find((x) => x.id === id);
    const place = line.scene.split("-")[0];
    return {
      ...line,
      language,
      title,
      joke,
      goal,
      city: place[0].toUpperCase() + place.slice(1),
      tag: line.lang === "od-IN" ? "or" : line.lang.slice(0, 2),
      phrase: line.words.map((w) => w.own).join(" "),
      roman: line.words.map((w) => w.roman).join(" "),
    };
  },
);
export function progress() {
  const stamps = new Map();
  for (const line of tour) {
    try {
      const saved = JSON.parse(localStorage.getItem("majestic.v1." + line.id));
      if (
        typeof saved?.spoken === "boolean" &&
        typeof saved.recalled === "boolean"
      )
        stamps.set(line.id, saved);
    } catch {
      /* Private windows can keep an in-memory passport. */
    }
  }
  return stamps;
}
export function save(stamps, line, stamp) {
  stamps.set(line.id, stamp);
  try {
    localStorage.setItem("majestic.v1." + line.id, JSON.stringify(stamp));
  } catch {
    /* This session still works. */
  }
}
