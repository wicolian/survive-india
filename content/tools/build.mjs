// node content/tools/build.mjs
// Writes content/scenes/*.json from tools/draft/scenes/*.txt, and content/numbers/*.json from the number words below.
// Meanings are written once, in English. tools/draft/ui/<ui>.json maps each English text to another player language.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { sounds } from "./sounds.mjs";

const here = (p) => new URL(p, import.meta.url);
const uis = Object.fromEntries(readdirSync(here("draft/ui/")).filter((f) => f.endsWith(".json")).map((f) => [basename(f, ".json"), JSON.parse(readFileSync(here("draft/ui/" + f), "utf8"))]));
const say = (english) => ({ "en-IN": english, ...Object.fromEntries(Object.entries(uis).filter(([, m]) => m[english]).map(([ui, m]) => [ui, m[english]])) });

/** The kinds of slip that a line can train, read from its sounds. */
function trains(text, lang) {
  const all = text.replace(/\{\w+\}/g, " ").split(/[^\p{L}\p{M}\u200c\u200d]+/u).filter(Boolean).flatMap((w) => sounds(w, lang));
  const any = (re) => all.some((s) => re.test(s));
  return [
    any(/^(T|D|N|L|zh|RR)/) && "retroflex", any(/^(aa|ii|uu|ee|oo)$/) && !["bn-IN", "od-IN"].includes(lang) && "length",
    all.some((s) => /^([^aeiou]+)\1$/.test(s)) && "double", any(/^(kh|gh|ch|jh|Th|Dh|th|dh|ph|bh)/) && !["ta-IN"].includes(lang) && "aspiration",
    any(/^(M|~|ny|ng)$/) && "nasal", any(/^(sh|Sh)/) && "sibilant",
  ].filter(Boolean);
}

for (const file of readdirSync(here("draft/scenes/")).filter((f) => f.endsWith(".txt"))) {
  const id = basename(file, ".txt");
  const head = {};
  const hints = [], lines = {}, traps = [];
  for (const row of readFileSync(here("draft/scenes/" + file), "utf8").normalize("NFC").split("\n")) {
    if (!row.trim() || row.startsWith("#")) continue;
    const at = row.search(/[:|]/);
    const [key, sign] = [row.slice(0, at).trim(), row[at]];
    const cells = row.slice(at + 1).split("|").map((c) => c.trim());
    if (sign === ":") head[key] = row.slice(at + 1).trim();
    else if (key === "trap") traps.push({ meant: cells[0], heard: cells[1], meaning: say(cells[2]), prop: cells[3], line: { text: cells[4], meaning: say(cells[5]) } });
    else if (/ \d$/.test(key)) {
      const [name, level] = key.split(" ");
      const says = name.split("-")[0];
      hints.push({ id: name, stage: ["greet", "want"].includes(says) ? says : "bargain", says, level: Number(level), text: cells[0], ...(cells[2] ? { mixed: cells[2] } : {}), meaning: say(cells[1]), trains: trains(cells[0], head.lang) });
    } else (lines[key] ??= []).push({ text: cells[0], meaning: say(cells[1]) });
  }
  const strings = {};
  for (const ui of ["en-IN", ...Object.keys(uis)]) {
    const s = Object.fromEntries(["title", "place", "goal"].map((k) => [k, say(head[k])[ui]]));
    if (s.title && s.place && s.goal) strings[ui] = s;
  }
  const [outsider, fair, floor] = head.money.split(" ").map(Number);
  const scene = {
    id, city: id.split("-")[0], lang: head.lang, kind: head.kind ?? "bargain", strings,
    npc: { id: head.npc.toLowerCase(), name: head.npc, role: say(head.role), voice: { model: "bulbul:v4-flash", speaker: head.speaker, pace: Number(head.pace ?? 1) }, persona: head.persona },
    money: { outsider, fair, floor },
    want: { meaning: say(head.want), words: head.words.split(",").map((w) => w.trim()) },
    hints, lines, traps, keyterms: head.keyterms.split(",").map((w) => w.trim()),
  };
  writeFileSync(here(`../scenes/${id}.json`), JSON.stringify(scene, null, 2) + "\n");
}

// ten, twenty .. ninety | the hundreds, as they sound before "rupees" | how each hundred starts a longer number | the usual
// short word, by amount | another form people say, by amount
const NUMBERS = {
  "kn-IN": ["ಹತ್ತು ಇಪ್ಪತ್ತು ಮೂವತ್ತು ನಲವತ್ತು ಐವತ್ತು ಅರವತ್ತು ಎಪ್ಪತ್ತು ಎಂಬತ್ತು ತೊಂಬತ್ತು", "ನೂರು,ಇನ್ನೂರು,ಮುನ್ನೂರು,ನಾನೂರು,ಐನೂರು", "ನೂರ,ಇನ್ನೂರ,ಮುನ್ನೂರ,ನಾನೂರ"],
  "hi-IN": ["दस बीस तीस चालीस पचास साठ सत्तर अस्सी नब्बे", "सौ,दो सौ,तीन सौ,चार सौ,पाँच सौ", "एक सौ,दो सौ,तीन सौ,चार सौ", { 150: "डेढ़ सौ", 250: "ढाई सौ" }],
  "ta-IN": ["பத்து இருபது முப்பது நாற்பது ஐம்பது அறுபது எழுபது எண்பது தொண்ணூறு", "நூறு,இருநூறு,முந்நூறு,நானூறு,ஐந்நூறு", "நூத்தி,இருநூத்தி,முந்நூத்தி,நானூத்தி"],
  "te-IN": ["పది ఇరవై ముప్పై నలభై యాభై అరవై డెబ్బై ఎనభై తొంభై", "వంద,రెండు వందల,మూడు వందల,నాలుగు వందల,ఐదు వందల", "నూట,రెండు వందల,మూడు వందల,నాలుగు వందల", {}, { 200: "రెండు వందలు", 300: "మూడు వందలు", 400: "నాలుగు వందలు", 500: "ఐదు వందలు" }],
  "ml-IN": ["പത്ത് ഇരുപത് മുപ്പത് നാല്പത് അമ്പത് അറുപത് എഴുപത് എൺപത് തൊണ്ണൂറ്", "നൂറ്,ഇരുനൂറ്,മുന്നൂറ്,നാനൂറ്,അഞ്ഞൂറ്", "നൂറ്റി,ഇരുനൂറ്റി,മുന്നൂറ്റി,നാനൂറ്റി"],
  "mr-IN": ["दहा वीस तीस चाळीस पन्नास साठ सत्तर ऐंशी नव्वद", "शंभर,दोनशे,तीनशे,चारशे,पाचशे", "एकशे,दोनशे,तीनशे,चारशे", { 150: "दीडशे", 250: "अडीचशे" }],
  "bn-IN": ["দশ কুড়ি তিরিশ চল্লিশ পঞ্চাশ ষাট সত্তর আশি নব্বই", "একশো,দুশো,তিনশো,চারশো,পাঁচশো", "একশো,দুশো,তিনশো,চারশো", { 150: "দেড়শো", 250: "আড়াইশো" }],
  "gu-IN": ["દસ વીસ ત્રીસ ચાલીસ પચાસ સાઠ સિત્તેર એંસી નેવું", "સો,બસો,ત્રણસો,ચારસો,પાંચસો", "એકસો,બસો,ત્રણસો,ચારસો", { 150: "દોઢસો", 250: "અઢીસો" }],
  "pa-IN": ["ਦਸ ਵੀਹ ਤੀਹ ਚਾਲੀ ਪੰਜਾਹ ਸੱਠ ਸੱਤਰ ਅੱਸੀ ਨੱਬੇ", "ਸੌ,ਦੋ ਸੌ,ਤਿੰਨ ਸੌ,ਚਾਰ ਸੌ,ਪੰਜ ਸੌ", "ਇੱਕ ਸੌ,ਦੋ ਸੌ,ਤਿੰਨ ਸੌ,ਚਾਰ ਸੌ", { 150: "ਡੇਢ ਸੌ", 250: "ਢਾਈ ਸੌ" }],
  "od-IN": ["ଦଶ କୋଡ଼ିଏ ତିରିଶ ଚାଳିଶ ପଚାଶ ଷାଠିଏ ସତୁରି ଅଶୀ ନବେ", "ଶହେ,ଦୁଇଶହ,ତିନିଶହ,ଚାରିଶହ,ପାଞ୍ଚଶହ", "ଶହେ,ଦୁଇଶହ,ତିନିଶହ,ଚାରିଶହ", { 150: "ଦେଢ଼ଶହ", 250: "ଅଢ଼େଇଶହ" }],
};
// The price in English, in the letters of the language, for the first offer of a ride: one .. five | ten, twenty .. ninety |
// hundred. Only for the languages whose scenes have such a line. SCHEMA.md says which, and why.
const ENGLISH = {
  "kn-IN": ["ಒನ್ ಟೂ ತ್ರೀ ಫೋರ್ ಫೈವ್", "ಟೆನ್ ಟ್ವೆಂಟಿ ಥರ್ಟಿ ಫಾರ್ಟಿ ಫಿಫ್ಟಿ ಸಿಕ್ಸ್ಟಿ ಸೆವೆಂಟಿ ಎಯ್ಟಿ ನೈಂಟಿ", "ಹಂಡ್ರೆಡ್"],
  "ta-IN": ["ஒன் டூ த்ரீ ஃபோர் ஃபைவ்", "டென் ட்வென்டி தர்ட்டி ஃபார்ட்டி ஃபிஃப்டி சிக்ஸ்டி செவன்டி எயிட்டி நைன்டி", "ஹண்ட்ரட்"],
  "te-IN": ["వన్ టూ త్రీ ఫోర్ ఫైవ్", "టెన్ ట్వెంటీ థర్టీ ఫార్టీ ఫిఫ్టీ సిక్స్టీ సెవెంటీ ఎయిటీ నైంటీ", "హండ్రెడ్"],
  "ml-IN": ["വൺ ടൂ ത്രീ ഫോർ ഫൈവ്", "ടെൻ ട്വന്റി തേർട്ടി ഫോർട്ടി ഫിഫ്റ്റി സിക്സ്റ്റി സെവന്റി എയ്റ്റി നയന്റി", "ഹണ്ട്രഡ്"],
};
/** 80 is "eighty", 150 is "one fifty", 200 is "two hundred". */
function inEnglish(lang, n) {
  const [ones, tens, hundred] = ENGLISH[lang].map((w) => w.split(" "));
  const h = Math.floor(n / 100), t = (n % 100) / 10;
  return [h && ones[h - 1], t ? tens[t - 1] : hundred[0]].filter(Boolean).join(" ");
}

mkdirSync(here("../numbers/"), { recursive: true });
for (const [lang, [tenWords, plain, starts, short = {}, other = {}]] of Object.entries(NUMBERS)) {
  const tens = tenWords.split(" "), hundreds = plain.split(","), stems = starts.split(",");
  const out = {}, also = {}, english = {};
  for (let n = 10; n <= 500; n += 10) {
    const h = Math.floor(n / 100), t = (n % 100) / 10;
    const full = !h ? tens[t - 1] : !t ? hundreds[h - 1] : `${stems[h - 1]} ${tens[t - 1]}`;
    out[n] = short[n] ?? full;
    if (short[n] || other[n]) also[n] = [other[n] ?? full];
    if (ENGLISH[lang]) english[n] = inEnglish(lang, n);
  }
  writeFileSync(here(`../numbers/${lang}.json`), JSON.stringify({ lang, say: out, ...(Object.keys(also).length ? { also } : {}), ...(ENGLISH[lang] ? { english } : {}), checked: "model" }, null, 1).normalize("NFC") + "\n");
}
