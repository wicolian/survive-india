// The start screen writes ten scripts at once: city names, letters, language names. The ten full fonts are 1 MB.
// This cuts small ones that hold only those words. Run it again when a name changes:
//   npm i --no-save subset-font harfbuzzjs && node scripts/names-font.mjs
// It draws each word with the small and the full font and stops when they differ. The word Bengaluru broke without this.
// A letter that is missing here still comes from the full font, only later.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const tools = process.env.FONT_TOOLS ? `${process.env.FONT_TOOLS}/node_modules/` : "";
const { default: subset } = await import(tools ? `${tools}subset-font/index.js` : "subset-font");
const hb = await import(tools ? `${tools}harfbuzzjs/dist/index.mjs` : "harfbuzzjs");
const need = createRequire(import.meta.url);
const read = (...files) => files.map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("");
const out = new URL("../src/styles/names/", import.meta.url);
mkdirSync(out, { recursive: true });

const FONTS = {
  kannada: ["anek-kannada/files/anek-kannada-kannada", 0x0c80],
  devanagari: ["anek-devanagari/files/anek-devanagari-devanagari", 0x0900],
  tamil: ["anek-tamil/files/anek-tamil-tamil", 0x0b80],
  telugu: ["anek-telugu/files/anek-telugu-telugu", 0x0c00],
  malayalam: ["anek-malayalam/files/anek-malayalam-malayalam", 0x0d00],
  bengali: ["anek-bangla/files/anek-bangla-bengali", 0x0980],
  gujarati: ["anek-gujarati/files/anek-gujarati-gujarati", 0x0a80],
  gurmukhi: ["anek-gurmukhi/files/anek-gurmukhi-gurmukhi", 0x0a00],
  odia: ["anek-odia/files/anek-odia-oriya", 0x0b00],
};
/** The names of the 12 ear-only languages have files of their own, so the start screen does not carry them. */
const EAR_ONLY = {
  "ear-devanagari": FONTS.devanagari,
  "ear-bengali": FONTS.bengali,
  "ear-arabic": ["noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic", 0x0600, 256],
  "ear-meetei": ["noto-sans-meetei-mayek/files/noto-sans-meetei-mayek-meetei-mayek", 0xabc0],
  "ear-olchiki": ["noto-sans-ol-chiki/files/noto-sans-ol-chiki-ol-chiki", 0x1c50],
};
/** The outlines and places of a word, as one text. */
function drawn(font, word) {
  const face = new hb.Font(new hb.Face(new hb.Blob(new Uint8Array(font).buffer)));
  const line = new hb.Buffer();
  line.addText(word);
  line.guessSegmentProperties();
  hb.shape(face, line);
  const at = line.getGlyphPositions();
  return JSON.stringify(line.getGlyphInfos().map((g, i) => [face.glyphToPath(g.codepoint), at[i]]));
}

const start = read("src/parts/Board.tsx", "src/i18n/index.ts");
const earOnly = read("src/gentle/languages.ts");
const all = [...Object.entries(FONTS).map((f) => [start, ...f]), ...Object.entries(EAR_ONLY).map((f) => [earOnly, ...f])];
for (const [text, name, [file, first, size = 128]] of all) {
  const mine = (c) => (c.codePointAt(0) >= first && c.codePointAt(0) < first + size) || c === "\u200c" || c === "\u200d";
  const words = [...text.matchAll(/"([^"]*)"/g)].map((m) => m[1]).filter((w) => w && [...w].every(mine));
  const font = readFileSync(need.resolve(`@fontsource-variable/${file}-wght-normal.woff2`));
  const cut = (letters, targetFormat) => subset(font, letters + "\u200c\u200d", { targetFormat, variationAxes: { wght: 700 } });
  const block = Array.from({ length: size }, (_, i) => String.fromCodePoint(first + i));
  const full = await cut(block.join(""), "truetype");
  // Some joined shapes are lost when a letter that no word has is cut away. Find the one that brings them back.
  let letters;
  for (const extra of ["", ...block]) {
    const small = await cut((letters = words.join("") + extra), "truetype");
    if (words.every((w) => drawn(small, w) === drawn(full, w))) break;
    letters = undefined;
  }
  if (!letters) throw new Error(`${name}: a word looks different in the small font`);
  const small = await cut(letters, "woff2");
  writeFileSync(new URL(`${name}.woff2`, out), small);
  console.log(name, words.length, "words", font.length, "to", small.length);
}
