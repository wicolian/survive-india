// A stand-in for Sarvam speech-to-text that can hear. `speech` writes text into sound: each letter is 40 ms at one
// level. The mock reads it back, also from a piece that was cut out. Like the real one, it is forgiving: in a whole
// line it writes the word that was meant. In a cut of one or two words it writes what was said.

const RATE = 16_000;
const LETTER = 640;
const GAP = new Int16Array(LETTER * 4);
const LIFT = 4_096;

export function speech(text: string): { samples: Int16Array; sampleRate: number } {
  const out: number[] = [...GAP];
  for (const word of text.split(" ")) {
    for (const c of word) for (let i = 0; i < LETTER; i++) out.push(c.codePointAt(0)! + LIFT);
    out.push(...GAP);
  }
  return { samples: Int16Array.from(out), sampleRate: RATE };
}

export function samplesOf(wav: Uint8Array): Int16Array {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const [format, channels, rate, bits] = [v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)];
  if (`${format} ${channels} ${rate} ${bits}` !== "1 1 16000 16") throw new Error("not a 16 kHz mono WAV");
  return new Int16Array(wav.slice(44).buffer);
}

function hear(samples: Int16Array): { text: string; start: number; end: number }[] {
  const words: { text: string; start: number; end: number }[] = [];
  let open = false;
  for (let at = 0; at < samples.length; ) {
    const level = samples[at]!;
    let end = at;
    while (end < samples.length && samples[end] === level) end++;
    const times = Math.round((end - at) / LETTER);
    if (level === 0) open = false;
    else if (times) {
      if (!open) words.push({ text: "", start: at / RATE, end: 0 });
      open = true;
      const word = words.at(-1)!;
      word.text += String.fromCodePoint(level - LIFT).repeat(times);
      word.end = end / RATE;
    }
    at = end;
  }
  return words;
}

export interface Call {
  form: Record<string, string>;
  key: string | null;
  said: string;
}

/** `forgive`: what a listen of `from` words or more hides. `trouble`: an answer to give in place of the right one. */
export function sarvam({ forgive = {}, from = 3, trouble = () => undefined }: { forgive?: Record<string, string>; from?: number; trouble?: (call: Call, count: number) => Response | undefined } = {}) {
  const calls: Call[] = [];
  const mock = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    if (!String(url).endsWith("/speech-to-text")) return new Response("no such page", { status: 404 });
    const sent = init!.body as FormData;
    const words = hear(samplesOf(new Uint8Array(await (sent.get("file") as Blob).arrayBuffer())));
    const form = Object.fromEntries([...sent].filter((e): e is [string, string] => typeof e[1] === "string"));
    const call = { form, key: new Headers(init!.headers).get("api-subscription-key"), said: words.map((w) => w.text).join(" ") };
    calls.push(call);
    const bad = trouble(call, calls.length);
    if (bad) return bad;
    if (words.length >= from) for (const w of words) w.text = forgive[w.text] ?? w.text;
    const answer = { request_id: "mock", transcript: words.map((w) => w.text).join(" "), language_code: form.language_code };
    return Response.json(form.timestamp_granularity === "word" ? { ...answer, words } : answer);
  };
  return { fetch: mock as typeof fetch, calls };
}
