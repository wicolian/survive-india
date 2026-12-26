#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { aksharas, check, plan, rivals, roman, type AudioInput, type CheckOptions, type Lang, type Rival } from "strict-ear";
import * as z from "zod";

const LANGS = ["kn-IN", "hi-IN", "ta-IN", "te-IN", "ml-IN", "mr-IN", "bn-IN", "gu-IN", "pa-IN", "od-IN", "en-IN",
  "ne-IN", "kok-IN", "mai-IN", "doi-IN", "brx-IN", "sa-IN", "as-IN", "sd-IN", "sat-IN", "mni-IN", "ur-IN", "ks-IN"] as const satisfies readonly Lang[];
const KINDS = ["retroflex", "length", "double", "aspiration", "voicing", "vowel", "nasal", "sibilant", "other"] as const;
/** 30 seconds of 48 kHz stereo in 32 bits is 11.5 MB. Nothing longer can be checked. */
const LARGEST = 12_000_000;

const lang = z.enum(LANGS).describe("Language of the line, as a Sarvam code: kn-IN Kannada, hi-IN Hindi, ta-IN Tamil, te-IN Telugu, ml-IN Malayalam, mr-IN Marathi, bn-IN Bengali, gu-IN Gujarati, pa-IN Punjabi, od-IN Odia. New, and nobody has scored the ear on them yet (only with your own key): ne-IN Nepali, kok-IN Konkani, mai-IN Maithili, doi-IN Dogri, brx-IN Bodo, sa-IN Sanskrit, as-IN Assamese, sd-IN Sindhi in Devanagari, sat-IN Santali in Ol Chiki, mni-IN Manipuri in Meetei Mayek, ur-IN Urdu, ks-IN Kashmiri");
const kind = z.enum(KINDS).describe(
  "The sound that differs. retroflex: tongue curled back or not. length: long or short vowel. double: doubled or single consonant. aspiration: puff of air or none. voicing: k or g, t or d. sibilant: s or sh",
);
const near = z.object({ text: z.string(), roman: z.string(), kind, syllables: z.array(z.string()).describe("The syllables of the meant word where the sound differs") });

const server = new McpServer(
  { name: "strict-ear", version: "0.1.0" },
  {
    instructions:
      "Speech-to-text writes the word that a speaker meant, so a transcript hides mispronounced words. Use ear_check when it matters how a word came out. It flags likely slips, and it misses some: " +
      "a language learner, a child who reads aloud, a name or a price that a caller repeats. Blame a speaker only for the verdict slip. unsure means that the ear does not know.",
  },
);

/** Structured data, and the same in a few words for a client that shows only text. */
const answer = <T extends Record<string, unknown>>(text: string, structuredContent: T) => ({ content: [{ type: "text" as const, text }], structuredContent });

server.registerTool(
  "ear_check",
  {
    title: "Which words were likely slips?",
    description:
      "Listens to a recording of one known line, word by word, and flags the words that likely came out as another word, and how. Needs the line that the speaker wanted to say. " +
      "The audio is a WAV file (path or base64) of 0.2 to 30 seconds. Costs about one speech-to-text call for each word.",
    inputSchema: z.object({
      meant: z.string().min(1).describe("The line that the speaker wanted to say, in the script of the language. Up to 60 words"),
      lang,
      audio_path: z.string().optional().describe("Path of a WAV file on the machine of this server. Give this or audio_base64"),
      audio_base64: z.string().optional().describe("The WAV file as base64"),
      listens: z.boolean().default(false).describe("Also give every single listen: which words it held, where, and what speech-to-text wrote. Ask for it when somebody wants to see the evidence for a verdict"),
      pcm_rate: z.number().int().optional().describe("Only for raw 16-bit mono PCM without a WAV header, as from a phone line: its sample rate, for example 8000"),
    }),
    outputSchema: z.object({
      meant: z.string(),
      heard: z.string().describe("The whole line as speech-to-text wrote it. It hides slips: read words"),
      score: z.number().describe("0 to 100: the share of the line that was heard as meant"),
      measured: z.literal(false).optional().describe("Only there when it is false: the ear was never scored on real speech in this language. Treat each slip as a question"),
      sayAgain: z.array(z.string()).describe("The words to ask for again: said wrong or not heard"),
      words: z.array(
        z.object({
          meant: z.string(),
          meantRoman: z.string(),
          heard: z.string(),
          heardRoman: z.string(),
          verdict: z.enum(["ok", "slip", "unsure", "missing"]).describe("unsure: the listens do not agree. Do not blame the speaker"),
          plain: z.string().optional().describe("What plain speech-to-text wrote for this word, before the ear listened again. It often repairs a slip"),
          start: z.number().describe("Seconds in the clip"),
          end: z.number(),
          slip: z.object({ kind, syllables: near.shape.syllables, tip: z.string() }).optional(),
          proof: z.enum(["together", "alone"]).optional().describe("How strong the proof of a slip is. alone: only the word cut out alone sounded like the near word, and a right word said fast can do that too. Ask for the word once more, alone, and do not blame the speaker until then"),
        }),
      ),
      listens: z.array(
        z.object({
          words: z.array(z.number()).describe("The words that this listen was cut for: indexes of words. The first listen holds all of them"),
          from: z.number().describe("Its place in the clip, in seconds"),
          to: z.number(),
          mode: z.string(),
          text: z.string().describe("What speech-to-text wrote, with nothing corrected"),
          roman: z.string().optional(),
          wrote: z.array(z.string().nullable()).optional().describe("What it wrote for each entry of words. The same as meant: it wrote the word that was meant"),
          failed: z.literal(true).optional().describe("The listen got no answer"),
        }),
      ).optional().describe("Only when you ask for it. An older endpoint does not send it"),
    }),
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ meant, lang, audio_path, audio_base64, pcm_rate, listens }, ctx) => {
    if (!audio_path === !audio_base64) throw new Error("give audio_path or audio_base64, one of the two");
    const audio = await readClip(audio_path, audio_base64, pcm_rate);
    const r = await check({ meant, lang, audio, signal: ctx.mcpReq.signal, ...where() } as CheckOptions);
    const words = r.words.map(({ aksharas, slip, proof, meant, meantRoman, heard, heardRoman, verdict, start, end, plain }) => ({
      meant, meantRoman, heard, heardRoman, verdict, ...(plain && { plain }), start, end,
      ...(slip && { slip: { kind: slip.kind, syllables: slip.at.flatMap((i) => aksharas[i]?.text ?? []), tip: slip.tip } }),
      ...(proof && { proof }),
    }));
    const lines = words.flatMap((w) => {
      if (w.verdict === "slip") return `${w.meant} (${w.meantRoman}) was said as ${w.heard} (${w.heardRoman}): ${w.slip?.kind}. ${w.slip?.tip}${w.proof === "alone" ? " Only the word alone sounded like this: ask for it once more, alone, before you call it wrong." : ""}`;
      if (w.verdict === "missing") return `${w.meant} (${w.meantRoman}) was not heard.`;
      if (w.verdict === "unsure") return `${w.meant} (${w.meantRoman}): not sure what was said.`;
      return [];
    });
    const sayAgain = words.filter((w) => w.verdict === "slip" || w.verdict === "missing").map((w) => w.meant);
    const unproven = r.measured === false ? ["Nobody has scored the ear on this language: treat each slip as a question."] : [];
    return answer([`Score ${r.score} of 100.`, ...unproven, ...(lines.length ? lines : ["Every word was heard as meant."])].join("\n"), { meant: r.meant, heard: r.heard, score: r.score, ...(r.measured === false && { measured: r.measured }), sayAgain, words, ...(listens && r.listens && { listens: r.listens.map((l) => ({ ...l })) }) });
  },
);

server.registerTool(
  "ear_rivals",
  {
    title: "What may a learner say instead?",
    description: "The near words of one word: the forms that a learner can say in its place, the most likely first, and the sound that differs. They are forms, not dictionary words: many mean nothing. No audio, no cost.",
    inputSchema: z.object({ word: z.string().min(1).describe("One word, in the script of the language"), lang, most: z.number().int().min(1).max(40).default(12).describe("How many near words to give") }),
    outputSchema: z.object({ word: z.string(), roman: z.string(), rivals: z.array(near) }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ word, lang, most }) => {
    const all = await withSounds(word, (await rivals(word, lang)).slice(0, most), lang);
    const itself = await roman(word, lang);
    const text = all.map((r) => `${r.text} (${r.roman}): ${r.kind}, at ${r.syllables.join(" ")}`);
    return answer([`${word} (${itself})`, ...(text.length ? text : ["No near words. Is the word in the script of the language?"])].join("\n"), { word, roman: itself, rivals: all });
  },
);

server.registerTool(
  "ear_plan",
  {
    title: "Which words of a line are easy to get wrong?",
    description: "Reads a line before any audio exists: its words in Roman letters, the likely near words of each, and the number of speech-to-text calls that a check of this line takes. No audio, no cost.",
    inputSchema: z.object({ meant: z.string().min(1).describe("A line, in the script of the language"), lang }),
    outputSchema: z.object({ meant: z.string(), listens: z.number(), words: z.array(z.object({ meant: z.string(), roman: z.string(), rivals: z.array(near) })) }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ meant, lang }) => {
    const line = await plan(meant, lang);
    const words = await Promise.all(line.words.map(async (w) => ({ meant: w.meant, roman: await roman(w.meant, lang), rivals: await withSounds(w.meant, w.rivals.slice(0, 3), lang) })));
    const listens = words.length ? words.length + 1 : 0;
    const text = words.map((w) => `${w.meant} (${w.roman}): ${w.rivals.map((r) => `${r.roman} (${r.kind})`).join(", ") || "no near words"}`);
    return answer([...text, `A check takes about ${listens} listens.`].join("\n"), { meant: line.meant, listens, words });
  },
);

async function withSounds(word: string, all: Rival[], lang: Lang) {
  const parts = await aksharas(word, lang);
  return Promise.all(all.map(async (r) => ({ text: r.text, roman: await roman(r.text, lang), kind: r.kind, syllables: r.at.flatMap((i) => parts[i] ?? []) })));
}

async function readClip(path: string | undefined, base64: string | undefined, rate: number | undefined): Promise<AudioInput> {
  let bytes: Uint8Array;
  if (path) {
    const size = await stat(path).then((s) => (s.isFile() ? s.size : undefined), () => undefined);
    if (size === undefined) throw new Error(`there is no file at ${path}`);
    if (size > LARGEST) throw new Error("the file is too large: a clip is 30 seconds at most");
    bytes = await readFile(path);
  } else {
    if (base64!.length > (LARGEST * 4) / 3) throw new Error("the audio is too large: a clip is 30 seconds at most");
    bytes = Buffer.from(base64!, "base64");
  }
  if (!rate) return bytes;
  // A Buffer can be a window on a larger memory, so the samples get their own.
  return { samples: new Int16Array(new Uint8Array(bytes.subarray(0, bytes.length & ~1)).buffer), sampleRate: rate };
}

/** Where the ear runs: an endpoint, or this machine with a Sarvam key. */
function where() {
  const { EAR_ENDPOINT: endpoint, SARVAM_API_KEY: apiKey, SARVAM_URL: sarvamUrl } = process.env;
  if (endpoint) return { endpoint };
  if (apiKey) return { apiKey, ...(sarvamUrl && { sarvamUrl }) };
  throw new Error("this server has no key. Get one at https://dashboard.sarvam.ai and set SARVAM_API_KEY in the env of this server, then start it again (or set EAR_ENDPOINT to the URL of an ear)");
}

await server.connect(new StdioServerTransport());
