// The contract between the app and the edge worker.
// Owner: edge. After the first publish, changes are additive only, and each one gets a line in the log below.
//
// Log
// v0  25 Dec  first sketch by the lead.
// v1  25 Dec  published by edge. Added: EarWord.audio, Money note (asked is 0 before a price is named), TurnOut.mood,
//             TurnOut.turnsLeft, Line.slow, `word` on /api/voice, `ui` on /api/scenes, the status codes of ApiError.
// v2  25 Dec  POST /v1/ear takes a passage: up to 60 words, 600 characters, 30 s, 1 MB. ApiError.detail.
// v3  25 Dec  EarReport.reading: marks for reading aloud. The header x-sarvam-rupees on every answer that cost money.
// v4  25 Dec  POST /v1/street: read a photo of a sign, with StreetReading and StreetError. "busy" can also mean that too many players speak in this minute: try again after retryAfter.
// v5  25 Dec  plain and plainRoman on EarReport and EarWord: what plain Saaras wrote for the same clip. ApiError.full: whose limit is
//             reached, with retryAfter until it opens. /api/start gives "budget" when there is no room for a ride.
//             GET /v1/open. /v1/ear takes a developer's key: Authorization: Bearer si_ear_...

export type Lang =
  | "kn-IN" | "hi-IN" | "ta-IN" | "te-IN" | "ml-IN" | "mr-IN" | "bn-IN" | "gu-IN" | "pa-IN" | "od-IN" | "en-IN";

export type Verdict = "ok" | "slip" | "unsure" | "missing";

export type SlipKind =
  | "retroflex" | "length" | "double" | "aspiration" | "voicing" | "vowel" | "nasal" | "sibilant" | "other";

export interface EarAkshara {
  text: string;
  roman: string;
  ok: boolean;
}

export interface EarSlip {
  kind: SlipKind;
  /** Indexes into `aksharas` of the meant word. */
  at: number[];
  /** In the player's language. Present when the heard form is a real near word. */
  meantMeaning?: string;
  heardMeaning?: string;
  /** One short sentence in the player's language: how to fix the sound. */
  tip: string;
}

export interface EarWord {
  meant: string;
  meantRoman: string;
  heard: string;
  heardRoman: string;
  verdict: Verdict;
  /** Seconds in the clip. */
  start: number;
  end: number;
  slip?: EarSlip;
  aksharas: EarAkshara[];
  /** URL: the meant word said slowly by the character. Only in the game, and only for a word worth a drill. */
  audio?: string;
  /**
   * What a normal ear wrote for this word: plain Saaras, the whole clip in one listen, with no key terms. For a slip show
   * `meant`, `plain` and `heard` side by side. When it is missing, show the whole line, EarReport.plain. It can be the
   * same as `heard`: then plain Saaras wrote the slip too, so do not say that it repaired the word.
   */
  plain?: string;
  plainRoman?: string;
}

/**
 * POST /v1/ear  multipart: audio (wav, 16 kHz mono), text, lang, ui (optional)  ->  EarReport
 * One line or a passage: up to 60 words, 600 characters, 30 s and 1 MB. Any site may call it (CORS is open).
 * No key is needed. With a developer's key (Authorization: Bearer si_ear_...) the limits of the key hold in the place of
 * the limit of the address, and GET /v1/usage shows what it cost. A key that is wrong gives 401 and { error: "key" }.
 */
export interface EarReport {
  lang: Lang;
  meant: string;
  heard: string;
  /** 0 to 100. */
  score: number;
  words: EarWord[];
  /** The same answers, counted the way a teacher marks a passage read aloud. */
  reading?: ReadingMarks;
  /** What plain Saaras wrote for the whole clip: no key terms, no other hint than the language. */
  plain?: string;
  plainRoman?: string;
  ms: number;
}

/** The numbers in the lists are indexes of `words`. */
export interface ReadingMarks {
  /** Words read right. A word in doubt counts as right. */
  correct: number;
  inDoubt: number[];
  skipped: number[];
  changed: number[];
  /** Said, and not in the text. `at`: how many words of the text come before it. */
  added: { text: string; at: number; start: number; end: number }[];
  /** From the start of the first word to the end of the last. */
  seconds: number;
  /** The usual measure of reading aloud. 0 when there are no times. */
  correctPerMinute: number;
}

export interface Line {
  id: string;
  /** Native script. */
  text: string;
  roman: string;
  /** In the player's language. */
  meaning: string;
  /** URL of the spoken line, when there is one. The sound is made on the first GET, so ask for it early. */
  audio?: string;
  /** URL of the same line, said slowly. Present on the lines in `say`. */
  slow?: string;
}

export interface Money {
  /** What the character asks for now. 0 until the character names a price: show no number then. */
  asked: number;
  /** What a local pays. */
  fair: number;
  /** What an outsider is asked first. */
  outsider: number;
  paid?: number;
}

export interface Misheard {
  /** The word the street heard, native script. */
  word: string;
  /** Its meaning in the player's language. */
  meaning: string;
  /** A thing the street can show: "lizard", "tooth", "rat". */
  prop?: string;
}

export interface Receipt {
  paid: number;
  outsider: number;
  fair: number;
  /** Words the player fixed in this scene. */
  fixed: { meant: string; roman: string; kind: SlipKind }[];
  turns: number;
}

export interface SceneInfo {
  id: string;
  city: string;
  lang: Lang;
  title: string;
  place: string;
  goal: string;
  npc: { id: string; name: string; role: string };
}

/** How the character feels about the last line. It maps to NpcState of the street. */
export type Mood = "idle" | "happy" | "annoyed" | "confused" | "leaving";

/** The answer to /api/start and /api/turn. */
export interface TurnOut {
  session: string;
  turn: number;
  scene: SceneInfo;
  /** What the character says now. */
  npc: Line;
  /** One to three lines the player can say next. */
  say: Line[];
  money: Money;
  /** 0 to 100: how local the player sounds so far. */
  local: number;
  /** What the ear made of the player's last line. */
  ear?: EarReport;
  misheard?: Misheard;
  mood?: Mood;
  /** The scene ends when this is 0. */
  turnsLeft?: number;
  stage: "talk" | "won" | "lost";
  receipt?: Receipt;
}

export type StreetPlace = "menu" | "shop" | "transport" | "road" | "work" | "toilet" | "place" | "saying" | "notice";

/**
 * POST /v1/street?lang=kn-IN&player=en-IN  body: the JPEG or PNG file itself, 4 MB at most  ->  StreetReading
 * `lang` is the language of the street, `player` the language of the meanings. Make the photo 1,600 pixels wide first.
 * A sign takes about 6 to 9 s and a full menu up to 30 s. There is one answer, at the end: show "reading the sign" from
 * the moment you send the photo.
 */
export interface StreetReading {
  lang: Lang;
  place: StreetPlace;
  /** The lines on the photo, from top to bottom. `sure: false`: show the line as a guess. */
  items: { text: string; roman: string; meaning: string; sure: boolean }[];
  /**
   * Up to 3 lines to say there. `about` is the index in `items` of the line that it is about. Play `audio` or `slow`,
   * then send the player's voice with `text` to /v1/ear.
   */
  say: { text: string; roman: string; meaning: string; about: number; audio?: string; slow?: string }[];
  ms: number;
}

/**
 * /v1/street has three more errors. photo, 429: one photo at a time, the next one after `retryAfter`. words, 422: no
 * words in the script of the street. unclear, 422: try a closer photo.
 */
export interface StreetError extends Omit<ApiError, "error"> {
  error: ApiError["error"] | "photo" | "words" | "unclear";
  /** For "words": the language whose script is on the photo. Offer to read it in that language. */
  seen?: Lang;
}

/**
 * GET /v1/open -> StreetOpen: is there room for one more ride today? It costs nothing. Ask it before you ask for the
 * microphone. When `open` is false, say so and offer the recorded ride. Never show a sample as if it were live.
 */
export interface StreetOpen {
  open: boolean;
  /** Whose limit is reached. Missing when the reason is another one. */
  full?: "street" | "you";
  /** Seconds until the limits are new: midnight in India. */
  retryAfter?: number;
}

// POST /api/start   json { city: string, scene?: string, ui: Lang }                    -> TurnOut
// POST /api/turn    multipart { session, audio (wav), line? (id of the hint used) }     -> TurnOut
// POST /api/drill   multipart { session, word (meant word), audio (wav) }               -> EarWord
// POST /api/voice   multipart { session, line (id) or word, consent: "yes", sample (wav, 8 to 15 s) }  -> audio/mpeg
//                   The sample is used once and is not kept.
// GET  /api/audio/:key                                                                  -> audio/mpeg
// GET  /api/scenes?ui=en-IN                                                             -> SceneInfo[]
//
// Audio that you send: WAV, 16-bit PCM, mono, 16 kHz, up to 12 s and 400 KB (the voice sample: up to 15 s and 500 KB).

/** Every answer that is not 2xx. audio and input: 400. gone: 410. budget: 429. busy: 503. server: 500. */
export interface ApiError {
  error: "busy" | "budget" | "audio" | "input" | "gone" | "server";
  /** In the player's language, safe to show. */
  message: string;
  /** Seconds. For "budget": until midnight in India. */
  retryAfter?: number;
  /** For "budget". street: the money of the day is spent, for everybody. you: this address has used its share. */
  full?: "street" | "you";
  /** For a developer, in English: what was wrong with the request. Do not show it to a player. */
  detail?: string;
}
