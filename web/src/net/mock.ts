/** A canned street, so that every screen and every state can be seen without a server.
 *  `?say=slip,ok,win` sets what happens on each turn, and `?drill=slip,two,other,ok` on each try of one word. `?ms=300` sets how slow the network is. */
import type { CallOut, EarAkshara, EarReport, EarWord, Line, Manner, Misheard, Mood, OwnNo, OwnPlace, OwnTalk, OwnTurn, OwnWord, ReviewOut, SayOut, SceneInfo, SlipKind, StreetReading, TurnOut } from "../contract";
import { EAR_RATE, encodeWav } from "../audio/wav";
import { NetError, type Failure, type Transport } from "./transport";
import { t } from "../i18n";
import REACH from "./reach.json";

/** The last instruction of a made-up talk. */
const COME = "Don’t call. Come here this evening.";

type Outcome = "ok" | "slip" | "two" | "other" | "both" | "ask" | "unsure" | "split" | "missing" | "win" | "lose" | "polite" | "rude" | "angry" | "sorry" | "odd" | Failure;

interface Trap {
  word: number;
  /** Heard form, in the same notation as a word of `says`. */
  heard: string;
  kind: SlipKind;
  at: number[];
  meant: string;
  meaning: string;
  prop?: string;
  tip: string;
  answer: [text: string, roman: string, meaning: string];
  /** Another part of the word is off too. `two`: both of them. `other`: only that one, and the first is right. */
  more?: Record<"two" | "other", Pick<Trap, "heard" | "kind" | "at" | "tip">>;
}

/** Words are split by `|`, aksharas by spaces, script and Roman by `:`. */
const SAY: Record<string, { says: string; meaning: string; trap: Trap }> = {
  "from-1": {
    says: "ನ:na ನ್ನ:nna|ಹ:ha ಳ್ಳಿ:LLi|ತುಂ:tum ಬಾ:baa|ದೂ:doo ರ:ra",
    meaning: "My village is very far",
    trap: {
      word: 1,
      heard: "ಹ:ha ಲ್ಲಿ:lli",
      kind: "retroflex",
      at: [1],
      meant: "village",
      meaning: "lizard",
      prop: "lizard",
      tip: "Curl the tongue back for LL.",
      answer: ["ಹಲ್ಲಿನಾ? ಎಲ್ಲಿ ಹಲ್ಲಿ?!", "hallinaa? elli halli?!", "A lizard? Where is the lizard?!"],
    },
  },
  "greet-1": {
    says: "ನ:na ಮ:ma ಸ್ಕಾ:skaa ರ:ra|ಅ:a ಣ್ಣ:NNa",
    meaning: "Hello, brother",
    trap: {
      word: 1,
      heard: "ಅ:a ನ್ನ:nna",
      kind: "retroflex",
      at: [1],
      meant: "brother",
      meaning: "cooked rice",
      prop: "rice",
      tip: "Curl the tongue back for NN.",
      answer: ["ಅನ್ನ ಬೇಕಾ? ಹೋಟೆಲ್ ಅಲ್ಲಿದೆ!", "anna beekaa? hooTel allide!", "You want rice? The hotel is over there!"],
    },
  },
  "want-1": {
    says: "ಇ:i ಲ್ಲಿಂ:llin ದ:da|ಮೆ:me ಜೆ:je ಸ್ಟಿ:sTi ಕ್‌:k ಗೆ:ge|ಹೋ:hoo ಗ್ಬೇ:gbee ಕು:ku",
    meaning: "I need to go to Majestic from here",
    trap: {
      word: 0,
      heard: "ಇ:i ಲಿಂ:lin ದ:da",
      kind: "double",
      at: [1],
      meant: "from here",
      meaning: "from the rat",
      prop: "rat",
      tip: "Hold the LL a little longer.",
      answer: ["ಇಲಿನಾ? ನನ್ನ ಆಟೋದಲ್ಲಿ ಇಲಿ ಇಲ್ಲ!", "ilinaa? nanna aaToodalli ili illa!", "A rat? There is no rat in my auto!"],
    },
  },
  "offer-1": {
    says: "ನೂ:noo ರ:ra|ಐ:ai ವ:va ತ್ತು:ttu|ರೂ:roo ಪಾ:paa ಯಿ:yi|ಕೊ:ko ಡ್ತೀ:Dtee ನಿ:ni",
    meaning: "I will give 150 rupees",
    trap: {
      word: 3,
      heard: "ಕೊ:ko ಡ್ತಿ:Dti ನಿ:ni",
      kind: "length",
      at: [1],
      meant: "I will give",
      meaning: "",
      tip: "Make the ee long: count two beats.",
      more: {
        two: { heard: "ಗೊ:go ಡ್ತಿ:Dti ನಿ:ni", kind: "voicing", at: [0, 1], tip: "No hum in the throat for k." },
        other: { heard: "ಗೊ:go ಡ್ತೀ:Dtee ನಿ:ni", kind: "voicing", at: [0], tip: "No hum in the throat for k." },
      },
      answer: ["ಏನಂದ್ರಿ? ಇನ್ನೊಂದ್ಸಲ ಹೇಳಿ", "eenandri? innondsala heeLi", "What did you say? Say it once more"],
    },
  },
  "yes-1": {
    says: "ಸ:sa ರಿ:ri|ಹೋ:hoo ಗೋ:goo ಣ:Na",
    meaning: "Okay, let us go",
    trap: {
      word: 1,
      heard: "ಹೋ:hoo ಗೋ:goo ನ:na",
      kind: "retroflex",
      at: [2],
      meant: "let us go",
      meaning: "",
      tip: "Curl the tongue back for N.",
      answer: ["ಏನಂದ್ರಿ? ಇನ್ನೊಂದ್ಸಲ ಹೇಳಿ", "eenandri? innondsala heeLi", "What did you say? Say it once more"],
    },
  },
};

/** An own talk with a landlord. The same lines as in the mock of the server: `own_talk` in crates/sarvam/src/mock.rs. */
const PUZZLED: Trap["answer"] = ["ಏನಂದ್ರಿ? ಇನ್ನೊಂದ್ಸಲ ಹೇಳಿ", "eenandri? innondsala heeLi", "What did you say? Say it once more"];
const OWN = ["own-1", "own-2", "own-3"];
SAY["own-1"] = {
  says: "ನ:na ಮ್ಮ:mma|ಮ:ma ನೆ:ne|ನ:na ಲ್ಲಿ:lli|ಕೆ:ke ಟ್ಟಿ:TTi ದೆ:de",
  meaning: "The tap in our house is broken",
  trap: {
    word: 1, heard: "ಮ:ma ಣೆ:Ne", kind: "retroflex", at: [1], meant: "house", meaning: "low wooden stool",
    tip: "Keep the tongue flat, right behind the teeth.",
    answer: ["ಮಣೆನಾ? ಮಣೆಗೆ ಯಾಕೆ ನಲ್ಲಿ?", "maNenaa? maNege yaake nalli?", "A stool? Why does a stool need a tap?"],
  },
};
SAY["own-2"] = {
  says: "ನೀ:nii ರು:ru|ತುಂ:tum ಬಾ:baa|ಸೋ:soo ರು:ru ತ್ತಿ:tti ದೆ:de",
  meaning: "A lot of water is leaking",
  trap: { word: 0, heard: "ನಿ:ni ರು:ru", kind: "length", at: [0], meant: "water", meaning: "", tip: "Make the ii long: count two beats.", answer: PUZZLED },
};
SAY["own-3"] = {
  says: "ದ:da ಯ:ya ವಿ:vi ಟ್ಟು:TTu|ನಾ:naa ಳೆ:Le|ಸ:sa ರಿ:ri|ಮಾ:maa ಡಿ:Di ಸಿ:si",
  meaning: "Please get it repaired tomorrow",
  trap: { word: 1, heard: "ನಾ:naa ಲೆ:le", kind: "retroflex", at: [1], meant: "tomorrow", meaning: "", tip: "Curl the tongue back for L.", answer: PUZZLED },
};
const OWN_ASIDE: [string, string, string] = ["ಅಡುಗೆ ಮನೇಲಾ? ಸರಿ, ನೋಡೋಣ", "aDuge maneelaa? sari, nooDooNa", "In the kitchen? All right, let us see"];
const OWN_SAYS: [string, string, string][] = [
  ["ನಮಸ್ಕಾರ, ಹೇಳಿ, ಏನಾಯ್ತು?", "namaskaara, heeLi, eenaaytu?", "Hello, tell me, what happened?"],
  ["ಅಯ್ಯೋ, ಯಾವಾಗಿಂದ ಹೀಗಾಗಿದೆ?", "ayyoo, yaavaaginda hiigaagide?", "Oh no, since when is it like this?"],
  ["ಹೌದಾ? ಬಕೆಟ್ ಇಟ್ಟಿದ್ದೀರಾ?", "haudaa? bakeT iTTiddiiraa?", "Really? Did you put a bucket there?"],
  ["ಆಯ್ತು, ಬೆಳಿಗ್ಗೆ ಪ್ಲಂಬರ್ ಬರ್ತಾರೆ", "aaytu, beLigge plambar bartaare", "Fine, the plumber comes in the morning"],
];

/** The new sentences of `content/again` for the first two words that can slip. The word of `want-1` has none here, so the end
 *  of a ride with no offer can be seen too. */
const AGAIN: Record<string, { says: string; meaning: string; word: number }> = {
  "from-1": { says: "ಈ:ee|ಹ:ha ಳ್ಳಿ:LLi|ತುಂ:tum ಬಾ:baa|ಚಿ:chi ಕ್ಕ:kka ದು:du", meaning: "This village is very small", word: 1 },
  "greet-1": { says: "ನ:na ನ್ನ:nna|ಅ:a ಣ್ಣ:NNa|ನಾ:naa ಳೆ:Le|ಬ:ba ರ್ತಾ:rtaa ನೆ:ne", meaning: "My elder brother comes tomorrow", word: 1 },
};
for (const [id, line] of Object.entries(AGAIN)) SAY[`again ${id}`] = { ...line, trap: { ...SAY[id]!.trap, word: line.word } };

/** Not a voice: a hum with one beat for each akshara, so that playing, slowing and the mouth can be tested. */
const hums = new Map<number, string>();
function hum(beats: number): string {
  const kept = hums.get(beats);
  if (kept) return kept;
  const each = EAR_RATE * 0.22;
  const wave = new Float32Array(Math.round(beats * each)).map((_, i) => {
    const swell = Math.sin((Math.PI * (i % each)) / each);
    return 0.12 * swell * (Math.sin(i * 0.055) + 0.4 * Math.sin(i * 0.165));
  });
  const url = URL.createObjectURL(encodeWav(wave));
  hums.set(beats, url);
  return url;
}

/** The first try of the recorded ride, with made-up listens: one that agrees with nobody and one that got no answer. `?bus=kept`
 *  gives it as a saved answer, and `?bus=budget` refuses it. */
async function busLine(text: string): Promise<EarReport | null> {
  const { steps } = (await import("../watch/ride.json")).default as unknown as { steps: { out: { ear?: EarReport } }[] };
  const ear = steps.find((s) => s.out.ear?.meant === text)?.out.ear;
  // Only the bus line has those positions. A two word greeting can also be in the recording.
  if (!ear || ear.words[2]?.meant !== "ಬಸ್") return null;
  const [namma, , bas] = ear.words;
  const three = { words: [0, 1, 2], from: 0, to: 1.18 };
  const alone = { words: [1], from: 0.28, to: 0.84 };
  return {
    ...ear,
    listens: [
      { words: ear.words.map((_, i) => i), from: 0, to: 3.36, mode: "transcribe", text: ear.meant, wrote: ear.words.map((w) => w.meant) },
      { ...three, mode: "verbatim", text: "ನಮ್ಮ ಹಲ್ಲಿ ಬಸ್", roman: "namma halli bas", wrote: [namma!.meant, "ಹಲ್ಲಿ", bas!.meant] },
      { ...three, mode: "transcribe", text: "ನಮ್ಮ ಹಳ್ಳಿ ಬಸ್", roman: "namma haLLi bas", wrote: [namma!.meant, "ಹಳ್ಳಿ", bas!.meant] },
      { ...alone, mode: "verbatim", text: "ಹಲ್ಲಿ", roman: "halli", wrote: ["ಹಲ್ಲಿ"] },
      { ...alone, mode: "transcribe", text: "", failed: true },
      { words: [4, 5, 6], from: 1.86, to: 3.3, mode: "verbatim", text: "ಇದೆ ಬೇಗ ಹೋಗೋಣ", roman: "ide beega hoogooNa", wrote: ear.words.slice(4).map((w) => w.meant) },
    ],
  };
}

const syllables = (word: string): EarAkshara[] =>
  word.split(" ").map((a) => {
    const [text = "", roman = ""] = a.split(":");
    return { text, roman, ok: true };
  });
const script = (a: EarAkshara[]) => a.map((x) => x.text).join("");
const roman = (a: EarAkshara[]) => a.map((x) => x.roman).join("");

function hint(id: string): Line {
  const words = SAY[id]!.says.split("|").map(syllables);
  return { id: id.split(" ")[0]!, text: words.map(script).join(" "), roman: words.map(roman).join(" "), meaning: SAY[id]!.meaning, slow: hum(9) };
}

function listen(id: string, outcome: Outcome, lang: SceneInfo["lang"] = "kn-IN"): EarReport {
  const { says, trap } = SAY[id]!;
  const words = says.split("|").map((w, i): EarWord => {
    const aksharas = syllables(w);
    const base = {
      meant: script(aksharas),
      meantRoman: roman(aksharas),
      start: 0.3 + i * 0.5,
      end: 0.8 + i * 0.5,
      audio: hum(aksharas.length + 1),
    };
    const same = { ...base, heard: base.meant, heardRoman: base.meantRoman, aksharas };
    // "both": a slip, and another word that the ear could not tell.
    if (i !== trap.word) return { ...same, verdict: outcome === "both" && i === (trap.word ? 0 : 1) ? "unsure" : "ok" };
    if (outcome === "slip" || outcome === "two" || outcome === "other" || outcome === "both" || outcome === "ask") {
      const off = ((outcome === "two" || outcome === "other") && trap.more?.[outcome]) || trap;
      const heard = syllables(off.heard);
      const line = AGAIN[id] && hint(`again ${id}`);
      return {
        ...base,
        ...(line ? { again: { ...line, audio: hum(11) } } : {}),
        heard: script(heard),
        heardRoman: roman(heard),
        verdict: "slip",
        proof: outcome === "ask" ? "alone" : "together",
        aksharas: aksharas.map((a, n) => ({ ...a, ok: !off.at.includes(n) })),
        slip: {
          kind: off.kind,
          at: off.at,
          tip: off.tip,
          ...(trap.meaning ? { meantMeaning: trap.meant, heardMeaning: trap.meaning } : {}),
        },
      };
    }
    if (outcome === "unsure") return { ...same, verdict: "unsure" };
    if (outcome === "missing") return { ...same, verdict: "missing", heard: "", heardRoman: "" };
    return { ...same, verdict: "ok" };
  });
  // A normal ear writes the line that was meant.
  for (const w of words) Object.assign(w, { plain: w.meant, plainRoman: w.meantRoman });
  // "split": the close listens hear the word, and the whole line has another one.
  if (outcome === "split") Object.assign(words[trap.word]!, { disputed: true, plain: script(syllables(trap.heard)), plainRoman: roman(syllables(trap.heard)) });
  const good = words.filter((w) => w.verdict === "ok").length;
  return {
    lang,
    meant: words.map((w) => w.meant).join(" "),
    heard: words.map((w) => w.heard).join(" "),
    score: Math.round((good / words.length) * 100),
    words,
    ms: 900,
    plain: words.map((w) => w.meant).join(" "),
  };
}

const SCENES: SceneInfo[] = [
  {
    id: "bengaluru-auto", city: "bengaluru", lang: "kn-IN", title: "The auto to Majestic",
    place: "Outside the metro, Jayanagar", goal: "Get to Majestic for a fair fare.",
    npc: { id: "manju", name: "Manju", role: "auto driver" },
  },
  {
    id: "ahmedabad-auto", city: "ahmedabad", lang: "gu-IN", title: "The auto to Law Garden",
    place: "Outside Kalupur station", goal: "Get to Law Garden for a fair fare.",
    npc: { id: "bhavesh", name: "Bhavesh", role: "auto driver" },
  },
  {
    id: "amritsar-auto", city: "amritsar", lang: "pa-IN", title: "The auto to Hall Bazaar",
    place: "Outside the bus stand", goal: "Get to Hall Bazaar for a fair fare.",
    npc: { id: "jassi", name: "Jassi", role: "auto driver" },
  },
  {
    id: "bengaluru-flowers", city: "bengaluru", lang: "kn-IN", title: "The jasmine garland",
    place: "A flower stall in the city market", goal: "Buy a jasmine garland for a friend's wedding, for a fair price.",
    npc: { id: "darshan", name: "Darshan", role: "flower seller" },
  },
  {
    id: "bengaluru-fruit", city: "bengaluru", lang: "kn-IN", title: "The banana cart",
    place: "A fruit cart in Gandhi Bazaar", goal: "Buy one kilo of bananas for a fair price.",
    npc: { id: "savitha", name: "Savitha", role: "fruit seller" },
  },
  {
    id: "bhubaneswar-auto", city: "bhubaneswar", lang: "od-IN", title: "The auto to Nandankanan",
    place: "Outside Bhubaneswar station", goal: "Get to the Nandankanan zoo for a fair fare.",
    npc: { id: "bapi", name: "Bapi", role: "auto driver" },
  },
  {
    id: "chennai-auto", city: "chennai", lang: "ta-IN", title: "The auto to Marina",
    place: "Outside Central station", goal: "Get to Marina beach for a fair fare.",
    npc: { id: "selvam", name: "Selvam", role: "auto driver" },
  },
  {
    id: "delhi-auto", city: "delhi", lang: "hi-IN", title: "The auto to Karol Bagh",
    place: "Outside New Delhi station", goal: "Get to Karol Bagh for a fair fare.",
    npc: { id: "raju", name: "Raju", role: "auto driver" },
  },
  {
    id: "hyderabad-auto", city: "hyderabad", lang: "te-IN", title: "The auto to Charminar",
    place: "Outside Secunderabad station", goal: "Get to Charminar for a fair fare.",
    npc: { id: "srinu", name: "Srinu", role: "auto driver" },
  },
  {
    id: "kochi-auto", city: "kochi", lang: "ml-IN", title: "The auto to Fort Kochi",
    place: "Outside Ernakulam South station", goal: "Get to Fort Kochi for a fair fare.",
    npc: { id: "biju", name: "Biju", role: "auto driver" },
  },
  {
    id: "kolkata-taxi", city: "kolkata", lang: "bn-IN", title: "The yellow taxi to Gariahat",
    place: "Outside Howrah station", goal: "Get to Gariahat for a fair fare.",
    npc: { id: "tapan", name: "Tapan", role: "taxi driver" },
  },
  {
    id: "mumbai-auto", city: "mumbai", lang: "mr-IN", title: "The auto to Juhu",
    place: "Outside Andheri station", goal: "Get to Juhu for a fair fare.",
    npc: { id: "sachin", name: "Sachin", role: "auto driver" },
  },
];

for (const s of SCENES) s.ear = s.lang === "kn-IN" ? "strict" : "gentle";

const step = (npc: [string, string, string], say: string[], asked: number) => ({ npc, say, asked });
const STORY = [
  step(["ನಮಸ್ಕಾರ, ಬನ್ನಿ! ಯಾವ ಊರು ನಿಮ್ದು?", "namaskaara, banni! yaava ooru nimdu?", "Hello, come! Where are you from?"], ["from-1", "greet-1"], 0),
  step(["ಎಲ್ಲಿಗೆ ಹೋಗ್ಬೇಕು?", "ellige hoogbeeku?", "Where do you need to go?"], ["want-1", "greet-1"], 0),
  step(["ಮೆಜೆಸ್ಟಿಕ್ಕಾ? ಮುನ್ನೂರು ರೂಪಾಯಿ ಆಗುತ್ತೆ", "majestikkaa? munnooru roopaayi aagutte", "Majestic? It will be 300 rupees"], ["offer-1", "from-1"], 300),
  step(["ಸರಿ, ಇನ್ನೂರ ಇಪ್ಪತ್ತು ಕೊಡಿ", "sari, innoora ippattu koDi", "Fine, give 220"], ["offer-1", "yes-1"], 220),
  step(["ಅಯ್ಯೋ, ನೂರ ಎಂಬತ್ತು ರೂಪಾಯಿಗೆ ಬನ್ನಿ", "ayyoo, noora embattu roopaayige banni", "Oh, come for 180 rupees"], ["yes-1", "offer-1"], 180),
];
const WON: [string, string, string] = ["ಸರಿ, ಕೂತ್ಕೊಳ್ಳಿ. ಹೋಗೋಣ!", "sari, kootkoLLi. hoogooNa!", "Okay, sit down. Let us go!"];
const LOST: [string, string, string] = ["ಆಗಲ್ಲ ಬಿಡಿ, ನಾನು ಹೊರಟೆ", "aagalla biDi, naanu horaTe", "Leave it, I am going"];

const RUDE: [string, string, string] = ["ಏನಂದ್ರಿ? ಮರ್ಯಾದೆ ಕೊಟ್ಟು ಮಾತಾಡಿ!", "eenandri? maryaade koTTu maataaDi!", "What did you say? Talk with respect!"];
const CALM: [string, string, string] = ["ಸರಿ ಬಿಡಿ, ಪರವಾಗಿಲ್ಲ", "sari biDi, paravaagilla", "Leave it, it is all right"];
const SORRY: Line = { id: "sorry", text: "ಕ್ಷಮಿಸಿ ಅಣ್ಣ", roman: "kShamisi aNNa", meaning: "Sorry, brother", slow: hum(6) };
const NEEVU: Manner = {
  said: { text: "ನೀನು", roman: "neenu", meaning: "you, as to a child" },
  say: { text: "ನೀವು", roman: "neevu", meaning: "you, with respect" },
};

const FAILS = new Set<Outcome>(["busy", "budget", "audio", "input", "gone", "server", "offline", "late"]);

/** A line about something else: his answer, and what he heard. Speech-to-text gives no meaning, so the page asks for it. */
const ODD = {
  npc: ["ಆನೆಗಳಾ? ನನ್ನ ಆಟೋದಲ್ಲಾ? ಅವು ನಡ್ಕೊಂಡು ಬರ್ಲಿ. ಇನ್ನೂರ ಇಪ್ಪತ್ತು ರೂಪಾಯಿ.", "aanegaLaa? nanna aaTodallaa? avu naDkonDu barli. innuura ippattu ruupaayi.", "Elephants? In my auto? Let them walk. ₹220."] as [string, string, string],
  heard: { text: "ನನಗೆ 3 ಆನೆ ಬೇಕು, ಹಾಡು ಹೇಳು", roman: "nanage 3 aane beeku, haaDu heeLu" },
  meaning: "I want 3 elephants, sing a song",
};

export function mockTransport(query: URLSearchParams = new URLSearchParams()): Transport {
  const plan = (query.get("say") ?? "slip,ok,unsure,ok,win").split(",") as Outcome[];
  const ms = Number(query.get("ms") ?? 700);
  const startFails = query.get("start") as Outcome | null;
  const wait = (n = ms, signal?: AbortSignal) =>
    new Promise<void>((ok, no) => {
      const t = setTimeout(ok, n);
      signal?.addEventListener("abort", () => (clearTimeout(t), no(new DOMException("cancelled", "AbortError"))));
    });
  const fail = (o: Outcome) => {
    const full = o === "budget" ? (query.get("full") as "street" | "you" | "ever" | null) : null;
    if (FAILS.has(o)) throw new NetError(o as Failure, undefined, o === "busy" ? 5 : full && full !== "ever" ? 9000 : undefined, undefined, full ?? undefined);
  };

  const phone = (query.get("phone") ?? "").split(",").filter((s) => s !== "empty") as Outcome[];
  const tries = (query.get("drill") ?? "ok").split(",");
  /** What the ear hears in the new sentence after the ride: `?fresh=slip,unsure,ok`. */
  const fresh = (query.get("fresh") ?? "ok").split(",") as Outcome[];
  /** What it hears at the end of an own talk, without looking: `?recall=ok,slip,unsure,ok`. */
  const recall = (query.get("recall") ?? "ok").split(",") as Outcome[];
  /** The word that the player finds alone. */
  let back: string | null = null;
  /** `?remember`: a first ride where the last word of the first line, or a word of it that slipped, comes back when it was said before. */
  const said = { missed: new Set<string>(), right: new Set<string>(), asked: new Set<string>() };
  const fromMemory = (all: Line[]): Line[] => {
    if (!query.has("remember") || turn < 2 || said.asked.size > 1) return all;
    const line = all[0]!, words = line.text.split(" ").filter((w) => !said.asked.has(w));
    const recall = words.find((w) => said.missed.has(w)) ?? words.findLast((w) => said.right.has(w));
    return recall && line.id !== "yes-1" ? [{ ...line, recall }, ...all.slice(1)] : all;
  };
  let turn = 0;
  let calls = 0;
  let phraseTries = 0;
  let ownTurns = 0;
  let local = 40;
  /** What the fixed words took off the price. */
  let off = 0;
  let last: EarReport | null = null;
  let lang: SceneInfo["lang"] = "kn-IN";
  /** The character waits for one word, said once more. */
  let waits: { word: string; puzzled: TurnOut } | null = null;
  const fixed: { meant: string; roman: string; kind: SlipKind }[] = [];
  let owes = false;
  const manners: Manner[] = [];
  const open: { word: string; roman: string }[] = [];

  const out = (npc: [string, string, string], more: Partial<TurnOut> & { mood: Mood }): TurnOut => {
    const at = STORY[Math.min(turn, STORY.length - 1)]!;
    return {
      session: "mock",
      turn,
      scene: SCENES[0]!,
      npc: { id: `npc-${turn}`, text: npc[0], roman: npc[1], meaning: npc[2], audio: hum(10) },
      ...(back ? { day: "home" as const } : {}),
      say: [...(owes ? [SORRY] : []), ...fromMemory(at.say.map(hint)).map((l) => (back && l.text.split(" ").includes(back) ? { ...l, recall: back } : l))],
      money: { asked: at.asked && at.asked - off, fair: 180, outsider: 300 },
      local,
      ...(open.length ? { notSure: [...open] } : {}),
      ...(manners.length ? { manners: [...manners] } : {}),
      turnsLeft: 10 - turn,
      stage: "talk",
      ...more,
    };
  };

  /** An answer beside the story: the same step comes again after it. */
  const aside = (a: TurnOut): TurnOut => ({ ...a, npc: { ...a.npc, id: `${a.tone}-${turn}` } });

  const goesOn = () => out(STORY[Math.min(turn, STORY.length - 1)]!.npc, { mood: "idle" });

  return {
    async open() {
      const full = query.get("full") as "street" | "you" | "ever" | null;
      if (!full) return { open: true };
      return full === "ever" ? { open: false, full, reason: "used_up" } : { open: false, full, reason: "closed", retryAfter: 9000 };
    },
    async scenes() {
      await wait(ms / 2);
      if (query.get("scenes")) fail(query.get("scenes") as Outcome);
      return SCENES.slice(0, Number(query.get("cities") ?? 12));
    },
    async start({ scene, practice }) {
      back = practice?.[0] ?? (query.has("back") ? "ಹಳ್ಳಿ" : null);
      lang = SCENES.find((s) => s.id === scene)?.lang ?? "kn-IN";
      await wait();
      if (startFails && calls++ === 0) fail(startFails);
      turn = 0;
      local = 40;
      off = 0;
      fixed.length = 0;
      owes = false;
      manners.length = 0;
      open.length = 0;
      for (const words of Object.values(said)) words.clear();
      return out(STORY[0]!.npc, { mood: "idle" });
    },
    async turn({ line }, signal) {
      await wait(ms * 1.4, signal);
      const outcome = plan.length > 1 ? plan.shift()! : plan[0]!;
      fail(outcome);
      if (outcome === "rude" || outcome === "angry") {
        // An insult has no word to show: we do not repeat it.
        manners.push(outcome === "rude" ? NEEVU : { say: NEEVU.say });
        const again = manners.length > 1;
        owes = !again;
        if (again) return out(LOST, { mood: "leaving", stage: "lost", tone: outcome, say: [] });
        if (outcome === "angry") off -= 10;
        return aside(out(RUDE, { mood: "angry", tone: outcome }));
      }
      if (outcome === "odd") {
        turn++;
        return out(ODD.npc, { mood: "idle", heard: ODD.heard });
      }
      if (outcome === "sorry") {
        if (owes && !manners[0]?.said) off += 10;
        owes = false;
        return aside(out(CALM, { mood: "idle", tone: outcome }));
      }
      const id = line && SAY[line] ? line : STORY[Math.min(turn, STORY.length - 1)]!.say[0]!;
      const ear = listen(id, outcome, lang);
      last = ear;
      const gap = fromMemory([hint(id)])[0]!.recall;
      if (gap) said.asked.add(gap);
      for (const w of ear.words) if (w.verdict !== "missing") said[w.verdict === "ok" && !w.disputed ? "right" : "missed"].add(w.meant);
      turn++;
      local = Math.min(100, Math.max(0, local + (outcome === "slip" || outcome === "both" ? -10 : outcome === "ask" ? 0 : 15)));
      if (outcome === "win")
        return out(WON, {
          ear,
          mood: "happy",
          stage: "won",
          money: { asked: 180, fair: 180, outsider: 300, paid: 180 },
          receipt: { paid: 180, outsider: 300, fair: 180, turns: turn, fixed: [...fixed] },
        });
      if (outcome === "lose") return out(LOST, { ear, mood: "leaving", stage: "lost" });
      waits = null;
      if (outcome === "slip" || outcome === "both" || outcome === "ask") {
        const { trap } = SAY[id]!;
        const misheard: Misheard | undefined = trap.prop
          ? { word: script(syllables(trap.heard)), meaning: trap.meaning, prop: trap.prop }
          : undefined;
        const word = ear.words[trap.word]!;
        const ask = outcome === "ask" ? { ask: { word: word.meant, roman: word.meantRoman } } : {};
        if (ask.ask && !misheard) return out(STORY[Math.min(turn, STORY.length - 1)]!.npc, { ear, mood: "idle", ...ask });
        const puzzled = out(trap.answer, { mood: "confused", ...(misheard ? { misheard } : {}) });
        if (ask.ask) waits = { word: word.meant, puzzled };
        const roman = ear.words.map((w) => (w === word ? w.heardRoman : w.meantRoman)).join(" ");
        const heard = { text: ear.words.map((w) => (w === word ? w.heard : w.meant)).join(" "), roman, wrong: { text: word.heard, roman: word.heardRoman, meaning: trap.meaning } };
        return { ...puzzled, ear, heard, ...ask };
      }
      const { npc } = STORY[Math.min(turn, STORY.length - 1)]!;
      if (outcome === "polite") return out(npc, { mood: "happy", tone: "polite" });
      const { text, roman, meaning } = hint(id);
      if (outcome === "split") return out(npc, { ear, heard: { text: ear.words.map((w) => w.plain).join(" "), roman: ear.words.map((w) => w.plainRoman).join(" ") }, mood: "idle" });
      return out(npc, { ear, heard: { text, roman, meaning }, mood: owes ? "annoyed" : turn > 2 ? "happy" : "idle" });
    },
    async drill({ word }, signal) {
      await wait(ms, signal);
      const outcome = (tries.length > 1 ? tries.shift() : tries[0]) as Outcome;
      fail(outcome);
      const id = Object.keys(SAY).find((k) => hint(k).text.split(" ").includes(word)) ?? "from-1";
      const found = listen(id, outcome, lang).words.find((w) => w.meant === word)!;
      if (waits?.word === word) {
        const { puzzled } = waits;
        waits = null;
        const slips = outcome === "slip";
        if (!slips && outcome !== "ok") open.push({ word, roman: found.meantRoman });
        return { ...found, start: 0.2, end: 0.9, asked: slips ? "confirmed" : "cleared", turn: slips ? puzzled : goesOn() };
      }
      const was = last?.words.find((w) => w.meant === word);
      if (found.verdict === "ok" && was?.slip) fixed.push({ meant: word, roman: found.meantRoman, kind: was.slip.kind });
      const lower = found.verdict === "ok" && was?.verdict === "slip";
      if (lower) off += 10;
      const { asked } = STORY[Math.min(turn, STORY.length - 1)]!;
      return { ...found, start: 0.2, end: 0.9, ...(lower ? { money: { asked: asked && asked - off, fair: 180, outsider: 300 }, local } : {}) };
    },
    async carryOn(_, signal) {
      await wait(ms / 2, signal);
      if (waits) open.push({ word: waits.word, roman: last!.words.find((w) => w.meant === waits!.word)!.meantRoman });
      waits = null;
      return goesOn();
    },
    async say(_, signal) {
      await wait(ms * 2, signal);
      if (query.get("say2") === "unsure") return { ...REACH.say, sure: false, reason: "not_sure", advice: "We are not sure of this line. Say your wish again, in other words." } as SayOut;
      return { ...REACH.say, audio: hum(8), slow: hum(12) } as SayOut;
    },
    async call(a, signal) {
      await wait(ms, signal);
      const next = REACH.call["call" in a ? Math.min(Number(a.call) + 1, REACH.call.length - 1) : 0] as CallOut;
      return { ...next, npc: { ...next.npc, audio: hum(10) } };
    },
    async review() {
      await wait(ms);
      return REACH.review as ReviewOut;
    },
    async means({ text }) {
      await wait();
      return text === ODD.heard.text ? { meaning: ODD.meaning } : {};
    },
    async receipt() {
      return {
        used: [
          { product: "Saaras", calls: 34, seconds: 71, rupees: 0.59 },
          { product: "Sarvam 105B", calls: 8, tokens: 9120, rupees: 0.12 },
          { product: "Bulbul", calls: 9, characters: 402, rupees: 0.21 },
        ],
        rupees: 0.92,
        ms: 9400,
      };
    },
    async voice() {
      await wait(ms * 2);
      throw new NetError("busy");
    },
    async street({ lang }, signal, onPart) {
      await wait(ms * 4, signal);
      const outcome = query.get("sign");
      if (outcome === "words" && lang !== "ta-IN") throw new NetError("words", undefined, undefined, "ta-IN");
      if (outcome && outcome !== "words") throw new NetError(outcome as Failure, undefined, 8);
      const res = await fetch("/signs/menu-kn.json");
      const all = (await res.json()) as StreetReading;
      onPart?.(all.items.map((i) => ({ ...i, meaning: "", sure: true })));
      await wait(ms * 8, signal);
      onPart?.(all.items);
      await wait(ms * 6, signal);
      if (query.get("sign2")) throw new NetError(query.get("sign2") as Failure, undefined, 8);
      return all;
    },
    /** `?wish=no_talk`, `harmful`, or a failure. A failure after a comma comes when the opening was heard: `?wish=ok,busy`. */
    async plan({ wish, lang, ui }, signal, onPart) {
      const [first = "ok", then = "ok"] = (query.get("wish") ?? "ok").split(",");
      await wait(ms, signal);
      // The next try is good, so that "Try again" can be seen too.
      query.delete("wish");
      fail(first as Outcome);
      if (!wish) onPart?.({ heard: "My tap at home is leaking and I have to tell the landlord to repair it", spoken: "en-IN" });
      await wait(ms * 1.5, signal);
      if (first === "no_talk" || first === "harmful") return { no: first as OwnNo };
      const scene = SCENES.find((s) => s.lang === lang) ?? SCENES[0]!;
      const { name: who } = scene.npc;
      const said = ([text, roman, meaning]: [string, string, string]): Line => ({ id: "opening", text, roman, meaning, audio: hum(9) });
      const place = (query.get("place") ?? "home") as OwnPlace;
      const about = { role: query.get("role") ?? "landlord", goal: "Get the tap repaired tomorrow", place };
      onPart?.({ opening: said(OWN_SAYS[0]!), who, ...about });
      await wait(ms * 2, signal);
      fail(then as Outcome);
      ownTurns = 0;
      const topic = wish && (wish === t("own.ex2") || /doctor|डॉक्टर/i.test(wish)) ? "doctor" : "other";
      const surprise = topic === "other" && query.get("surprise") !== "off";
      const talk: OwnTalk = {
        talk: JSON.stringify({ at: 0, watch: [], missed: [0, 1, 2], surprise }), lang: "kn-IN", ear: scene.ear ?? "strict", who, scene: scene.id, city: scene.city, ...about, topic, opening: said(OWN_SAYS[0]!),
        lines: OWN.map((id) => ({ ...hint(id), audio: hum(8) })).map(({ slow: _, ...l }) => l),
      };
      void ui;
      return talk;
    },
    /** `?own=wrong,repeat,ok,ask,ok,again,aside,ok`: what happens with each clip. */
    async own({ talk, skip }, signal) {
      await wait(skip ? ms / 2 : ms * 1.4, signal);
      const all = (query.get("own") ?? "wrong,ok,ok,unsure").split(",");
      const outcome = skip ? "ok" : all[ownTurns++ % all.length]!;
      fail(outcome as Outcome);
      const { at: last, word, watch, missed, surprise } = (talk === "0" ? { at: 0, watch: [], missed: [0, 1, 2] } : JSON.parse(talk)) as { at: number; word?: OwnWord; watch: OwnWord[]; missed: number[]; surprise?: boolean };
      const at = last > 2 ? missed[0]! : last;
      const id = OWN[at]!;
      const ear = listen(id, outcome === "wrong" || outcome === "repeat" ? "slip" : outcome === "again" || outcome === "aside" ? "missing" : (outcome as Outcome));
      const slip = ear.words[SAY[id]!.trap.word]!;
      const now: OwnWord = {
        text: slip.meant, roman: slip.meantRoman, heard: slip.heard, heardRoman: slip.heardRoman, audio: hum(4), practice: true,
        meaning: SAY[id]!.trap.meant, ...(slip.slip?.heardMeaning ? { heardMeaning: slip.slip.heardMeaning } : {}),
      };
      const next = (step: OwnTurn["step"], to: number, w?: OwnWord, seen = watch, npc?: [string, string, string], open = missed): OwnTurn => ({
        talk: JSON.stringify({ at: to, word: w, watch: seen, missed: open, surprise }), step, at: to, over: to > 2, watch: seen, missed: open, ...(w ? { word: w } : {}),
        ...(npc ? { npc: { id: step, text: npc[0], roman: npc[1], meaning: npc[2], audio: hum(9) } } : {}),
        ...(surprise && !skip && to > 2 && !open.length ? { surprise: { audio: hum(6), actions: ["Call this evening", "Come here this evening"] } } : {}),
        ...(skip ? {} : { ear: word ? { ...ear, words: [slip] } : ear }),
      });
      if (outcome === "again") return next("again", at);
      if (outcome === "aside") return next("aside", at, undefined, watch, OWN_ASIDE);
      if (outcome === "ask") return next("ask", at, now);
      if (outcome === "repeat") return next("repeat", at, word ?? now);
      if (outcome === "wrong") return next("wrong", at, now, [...watch, { ...now, fixed: false }], SAY[id]!.trap.answer);
      const right = outcome === "ok" && !skip;
      const open = skip ? missed : missed.filter((i) => i !== at);
      return next("goes", open.find((i) => i > at) ?? 3, undefined, watch.map((w) => (w.text === word?.text ? { ...w, fixed: right } : w)), skip ? undefined : OWN_SAYS[at + 1], open);
    },
    async choose({ talk, choice }, signal) {
      await wait(ms / 2, signal);
      if (choice === 1) return { right: true, meaning: COME };
      return { right: false, meaning: COME, consequence: "You’d call, and nobody would pick up.", ...(talk !== "retry" && { retry: "retry" }) };
    },
    async ear({ text, lang }, signal) {
      await wait(ms * 1.4, signal);
      if (query.has("phone") || (typeof location !== "undefined" && location.hash.startsWith("#manju"))) {
        const outcome = phone.length > 1 ? phone.shift()! : phone[0] || "unsure";
        if (outcome === "budget") throw new NetError("budget", undefined, 9000, undefined, "street");
        fail(outcome);
        return (await import("../phone/mock")).mockCheck(text, lang, outcome);
      }
      const bus = await busLine(text);
      if (bus) {
        fail(query.get("bus") as Outcome);
        return query.get("bus") === "kept" ? { ...bus, sarvam: { used: [], rupees: 0, ms: 0, cached: true } } : bus;
      }
      const phrase = STORY.flatMap((step) => step.say).find((id) => hint(id).text === text);
      if (phrase) {
        const result = tries[0] as Outcome;
        fail(result);
        return listen(phrase, result, lang);
      }
      const line = Object.keys(AGAIN).find((id) => hint(`again ${id}`).text === text);
      if (line) {
        const outcome = fresh.length > 1 ? fresh.shift()! : fresh[0]!;
        fail(outcome);
        return listen(`again ${line}`, outcome, lang);
      }
      const own = OWN.find((id) => hint(id).text.includes(text));
      if (own) {
        const outcome = recall.length > 1 ? recall.shift()! : recall[0]!;
        fail(outcome);
        const heard = listen(own, outcome, lang);
        return { ...heard, meant: text, words: heard.words.filter((w) => text.split(" ").includes(w.meant)) };
      }
      const again = last?.words.find((w) => w.meant === text);
      const outcome = again ? (tries[0] as Outcome) : plan[0]!;
      const word = tries.length && Object.keys(SAY).find((k) => hint(k).text.split(" ").includes(text));
      if (word && query.has("drill")) return { ...listen(word, tries[0] as Outcome, lang), words: listen(word, tries[0] as Outcome, lang).words.filter((w) => w.meant === text) };
      fail(outcome);
      if (again) return { ...last!, words: listen("from-1", outcome).words.filter((w) => w.meant === text) };
      last = listen("from-1", outcome === "win" ? "ok" : outcome);
      return { ...listen("from-1", outcome === "win" ? "ok" : outcome), meant: text, lang };
    },
    async phrases() {
      await wait(ms / 2);
      fail(query.get("phrases") as Outcome);
      return (await import("./mock-gentle")).languages();
    },
    async phrase({ lang, phrase }, signal) {
      await wait(ms * 1.4, signal);
      const { hear } = await import("./mock-gentle");
      const what = (query.get("heard") ?? "same,else,same,none,added,same,latin,same,same,else").split(",");
      const now = what[phraseTries++ % what.length]!;
      fail(now as Outcome);
      return hear(lang, phrase, now);
    },
  };
}
