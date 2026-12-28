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
// v6  25 Dec  /v1/say, /v1/call, /v1/review and /v1/habit. /v1/street in parts. `reason` and `advice` on the errors of these five.
// v7  25 Dec  /api/drill gives `money` and `local` too: a fixed word lowers the price on the table at once.
// v8  25 Dec  `sarvam` on EarReport, TurnOut and the drill: what the answer used at Sarvam. GET /api/receipt: the whole ride.
// v9  25 Dec  EarReport.lost: listens that got no answer, for example at Sarvam's limit. Their words are "unsure", never "ok".
// v10 25 Dec  /v1/ear takes `fixed=yes` for a sample file of a page. The same clip again gives a kept answer that costs nothing:
//             SarvamReceipt.cached and .first. Never send it with the voice of a person.
// v11 25 Dec  HOW the player says it. Mood "angry", TurnOut.tone, TurnOut.manners, and the optional field `loud` on /api/turn.
// v12 25 Dec  Strict or gentle for each language: SceneInfo.ear, EarReport.state, TurnOut.notSure. In a gentle language a slip
//             has the proof "alone" at the first hearing, always, and TurnOut.ask comes twice in a ride at most.
//             Two kinds of proof for a slip: EarWord.proof. "alone" is a question and not yet a slip: TurnOut.ask names the word
//             to say once more, alone. DrillOut.asked and .turn answer it. POST /api/carry-on skips it.
// v13 25 Dec  Mood has "angry". The comment of TurnOut.tone says when the character is calmed and when he is warm.
// v14 26 Dec  `sarvam` on /v1/street, /v1/say, /v1/call (each turn), /v1/review and /v1/habit too, and the product "Dictate".
//             /v1/say, /v1/call, /v1/street, /v1/review and /v1/habit refuse a language that Sarvam can hear and not speak.
// v15 26 Dec  Phrase.meaning, and the meaning of the line that says sorry, are in the language of the app. No new field.
// v16 26 Dec  The 12 languages that Sarvam hears and does not speak: GET /v1/phrases (HeardLanguage[]) and POST /v1/phrases
//             (PhraseHeard). They show what was heard. They never say that a person was wrong.
// v17 26 Dec  HeardPhrase.roman: how to say the phrase, for a person who cannot read its letters.
// v18 26 Dec  EarReport.measured: false for English. HeardWord "same" also holds two spellings of one sound, in eight languages.
// v19 26 Dec  Limits over all days: `full` can be "ever", and `reason` says "closed" (back at midnight in India) or "used_up" (not
//             coming back, and no retryAfter) on every "budget" error and on GET /v1/open.
// v20 26 Dec  Your own key of Sarvam: the header `x-sarvam-key` on every request that costs money. Then Sarvam bills that key, and
//             the limits of this site for a day do not count. A key that Sarvam refuses is an error, and never falls back to ours.
//             POST /v1/sarvam-key, with only that header, says { ok: true } for a good key and costs nothing.
// v21 26 Dec  EarWord.again on a slip in the game: the same word in a sentence that was not in the ride, as a Line. The app sends the
//             player's clip of it to POST /v1/ear with that text, and looks at the one word.
// v22 26 Dec  `listens` on EarReport and DrillOut: every listen behind the answer, with its place in the clip and what Saaras wrote.
// v23 26 Dec  "Practise your own talk": POST /v1/talk makes a talk of three lines from a wish, and POST /v1/talk/turn hears one line
//             of it. OwnPart, OwnTalk, OwnTurn and OwnWord are new. Nothing else changed.
// v24 26 Dec  The person of an own talk answers what was really said: the new step "aside" of OwnTurn. OwnTurn.missed: the lines that were
//             skipped, and POST /v1/talk/turn takes the first of them also after the end. `place` on OwnTalk and its first part.
// v25 26 Dec  TurnOut.heard: the words that the character acted on, for one quiet line on the screen. In a strict language the ear
//             listens again to known near words in free speech too, and asks: TurnOut.ask and .ear, with the asked word only.
// v26 27 Dec  OwnTurn.surprise: listen once more after speaking. POST /v1/talk/turn with choice returns OwnResult.

// v27 28 Dec  StartRide can carry recent days and practice words. A replay returns TurnOut.day.
// v28 28 Dec  Line.recall on a line of TurnOut.say: the player finds this word alone.
// v29 28 Dec  A first ride has Line.recall too, for a word that was said in it. Nothing new in the shape.
// v30 29 Dec  /v1/ear takes `lesson=1`. Only then EarReport has .tone, .insult and .prices: the player was rude, insulted the
//             listener or said sorry, and the prices that they said. Without the field the answer is as before.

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
  /**
   * Only for a slip. "together": the whole line, or a listen that holds a neighbour too, also wrote the near word. It can
   * still be wrong. "alone": only the word cut out alone sounded like it, and a right word said fast can do that too, or the language is a gentle one. Ask
   * for the word once more, alone, and blame nobody until then: see TurnOut.ask.
   */
  proof?: "together" | "alone";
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
  /**
   * Only in the game: the word is "ok" by the close listens, but the whole line was written with `plain`, another word. It counts as
   * before, and it is no slip. The page gives it no tick, because the line that he heard has the other word.
   */
  disputed?: true;
  /**
   * Only for a slip in the game: this word in a new sentence, for the end of the ride (content/again). No native speaker has
   * checked it. Missing: we have no sentence for the word, so do not make the offer.
   */
  again?: Line;
  /** Only when the word was said once more: the listens to that clip, and not to the line. `words` is always 0. */
  listens?: Listen[];
}

/**
 * POST /v1/ear  multipart: audio (wav, 16 kHz mono), text, lang, ui (optional), fixed ("yes", optional),
 *               lesson ("1", optional)  ->  EarReport
 * One line or a passage: up to 60 words, 600 characters, 30 s and 1 MB. Any site may call it (CORS is open).
 * `fixed=yes`: the clip is a sample file of the page and not a person. The answer is kept for a week, or until the next
 * version of the Worker, with a hash of the clip. See SarvamReceipt.cached.
 * `lesson=1`: the player talks to a driver in a lesson. See EarReport.tone, .insult and .prices. This answer is never kept.
 * No key is needed. With a developer's key (Authorization: Bearer si_ear_...) the limits of the key hold next to the limit
 * of the address, and GET /v1/usage shows what it cost. A key that is wrong gives 401 and { error: "key" }.
 */
/** One listen: a piece of the clip that was sent to Saaras, and what came back. Nothing is corrected or left out. */
export interface Listen {
  /** The words of the line that the piece holds: indexes of EarReport.words. */
  words: number[];
  /** Seconds in the clip. The first listen is the whole clip. */
  from: number;
  to: number;
  /** How Saaras was asked. */
  mode: "transcribe" | "verbatim";
  text: string;
  roman?: string;
  /**
   * For each of `words`, what stands in the text for it. It is EarWord.meant when the word was written, in any spelling of it.
   * Null: nothing in the text fits the word.
   */
  wrote?: (string | null)[];
  /** No answer came, also after a second try. There is no text then. */
  failed?: true;
}

export interface EarReport {
  lang: Lang;
  /** In a "gentle" language every slip here has the proof "alone". Send that one word again to be sure. */
  state?: EarState;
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
  sarvam?: SarvamReceipt;
  /**
   * Listens to single words that got no answer, also after a second try. 0: every word was heard as closely as it should be.
   * More than 0: the words of these listens are "unsure", and it is good to say "listen again" and not "you were unclear".
   */
  lost?: number;
  /** Every listen that was made for this answer, also one that disagrees and one that failed. Older kept answers have none. */
  listens?: Listen[];
  /** Only there when it is false: nobody scored the ear on real people in this language. Treat every slip as a question. */
  measured?: false;
  /** Only for a clip that was sent with `lesson=1`, by the word lists of the street: no respect, an insult, or sorry. One listen stands behind it. */
  tone?: "rude" | "angry" | "sorry";
  /**
   * With "angry": the English meaning of a mild word ("donkey"), or "beep" for a strong one. The word itself is "****" in every
   * text of this answer, and `listens` is empty.
   */
  insult?: string;
  /** Only for a clip that was sent with `lesson=1`: every number of 10 or more that was said, each as a whole. "Two hundred twenty"
   *  is 220, also when the line was "two hundred". Missing when there was none. */
  prices?: number[];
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
  /** URL of the spoken line, when there is one. Day openings are kept MP3 files. Other sounds can be made on the first GET. */
  audio?: string;
  /** URL of the same line, said slowly. Present on the lines in `say`. */
  slow?: string;
  /** Only in `say`: a word of an earlier ride, or in a first ride a word that was said in it, exactly as it stands in `text`. Show a gap in its place until the player asks. */
  recall?: string;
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
  /** The price was clear: he made his joke and answered the bid too. The line is not said again. */
  answered?: boolean;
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
  /** Show it where the player picks the language. */
  ear?: EarState;
  title: string;
  place: string;
  goal: string;
  npc: { id: string; name: string; role: string };
}

/** How the character feels about the last line. It maps to NpcState of the street. */
export type Mood = "idle" | "happy" | "annoyed" | "confused" | "angry" | "leaving";

/**
 * How the player spoke, in their OWN words: our line read aloud is "plain". "rude": no respect, for example the "you" for a
 * child. "angry": an insult. Both count only when two listens wrote the word. A slip of our line is never rude.
 */
export type Tone = "polite" | "plain" | "rude" | "angry" | "sorry";

/**
 * How the ear judges a language. "strict": tests with real people proved it (lab/human/languages.json), so a slip can count at
 * once. "gentle": not proven yet, so the ear only asks. The word said once more, alone, decides.
 */
export type EarState = "strict" | "gentle";

/** A word of respect. `meaning` is in the language of the app, or in English when we do not have it. */
export interface Phrase {
  text: string;
  roman: string;
  meaning: string;
}

/** For the end card: "You said `said`. To a driver, say `say`." Without `said`: "That was rude. Say `say`." */
export interface Manner {
  /** Missing when the word is not on our list: we do not repeat it. */
  said?: Phrase;
  say: Phrase;
}

/** The answer to /api/start and /api/turn. */
/** "Manju heard: ..." */
export interface HeardLine {
  text: string;
  roman: string;
  /** What the line says, in the player's language, when it was a line of ours and all of it. For another line ask POST /api/means. */
  meaning?: string;
  /** English, which speech-to-text writes in the letters of the street: "vil yu". Show only what it means. */
  english?: true;
  /** The other word in it, when one word sounded like another one. */
  wrong?: { text: string; roman: string; meaning?: string };
}

export type RideDay = "rain" | "first" | "cricket" | "queue" | "home";

export interface StartRide {
  city: string;
  scene?: string;
  ui: Lang;
  /** Omit on a first ride. Replays send up to four distinct days, oldest first, [] on the first replay.
   * A malformed history is ignored. A requested day or price has no effect. */
  recentDays?: RideDay[];
  /** Up to 12 missed or uncertain words from this scene, in its script. Only known words can return in a hint. */
  practice?: string[];
}

export interface TurnOut {
  day?: RideDay;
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
  /** Only the number did not come through. The first line in `say` is the price alone. */
  askPrice?: boolean;
  /**
   * Ask the player to say this one word once more, alone: POST /api/drill with it. A right word said fast can sound like its
   * neighbour, so nothing counts yet: no price moved and nothing is saved. With `misheard`, the character is puzzled and
   * waits. Without it, the talk went on, and you can ask next to it. To skip: POST /api/carry-on. The next line of the
   * player skips it too.
   */
  ask?: { word: string; roman: string };
  mood?: Mood;
  /** The scene ends when this is 0. */
  turnsLeft?: number;
  stage: "talk" | "won" | "lost";
  receipt?: Receipt;
  /**
   * On the answer of /api/turn. "rude": `mood` is "angry" and the price stays. "angry": the same, and the price goes up one
   * step (10 rupees, and never past the price for an outsider). The second rude line ends the talk: `stage` "lost", `mood`
   * "leaving". Until the player says sorry, `say` starts with a line of the id "sorry", and the character stays annoyed. A
   * sorry takes the step off the price again. "polite" makes the first counter-offer 10 rupees better.
   *
   * It is the tone of THIS line only, never of the ride, and only /api/turn has it. So play a moment once, on the answer that
   * brings it: "polite" is `warm()`. "sorry" is `calmed()`, when the answer before still had the "sorry" line in `say`.
   * A sorry with nothing to be sorry for is also "sorry", and then nothing happens.
   */
  tone?: Tone;
  /** The words of the player that the character acted on. Missing when nothing was heard, and for an insult. */
  heard?: HeardLine;
  /**
   * Only in a gentle language, for the end card: "We were not sure about these words." They sounded different, and nobody
   * could tell. It is no blame, and it cost nothing. A word leaves the list when it is said right later.
   */
  notSure?: { word: string; roman: string }[];
  /** Every rude word of this play so far, also when it is lost. Missing when there was none. */
  manners?: Manner[];
  sarvam?: SarvamReceipt;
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
  sarvam?: SarvamReceipt;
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
  /** closed: live voice comes back after `retryAfter`. used_up: the money for all days is spent, and it does not come back. */
  reason?: "closed" | "used_up";
  /** Whose limit is reached. ever: the money for all days together. Missing when the reason is another one. */
  full?: "street" | "you" | "ever";
  /** Seconds until the limits are new: midnight in India. Missing for "used_up". */
  retryAfter?: number;
}

/**
 * With the header `accept: application/x-ndjson`, /v1/street sends its parts as they are ready, one JSON object on each
 * line: a first look (it can be missing), the lines, the lines again with meanings, and at the end the lesson. A line can
 * be a StreetError with status 200, because the first parts are gone already: look for `error` on each line.
 */
export type StreetPart =
  | { glance: { text: string; roman: string }[] }
  | { items: StreetReading["items"] }
  | { lesson: StreetReading; rupees: number };

/** The errors of /v1/street, /v1/say, /v1/call, /v1/review and /v1/habit have two more fields. */
export interface AdviceError extends Omit<StreetError, "reason"> {
  /** For the choice of the button. */
  reason:
    | "file" | "no_words" | "other_language" | "two_columns" | "one_photo" | "silent" | "clip" | "try_again" | "closed"
    | "used_up" | "hung_up" | "app";
  /** One line in the player's language. Show it. */
  advice: string;
}

/**
 * What an answer, or a whole ride, used at Sarvam. (`TurnOut.receipt` is another thing: the price that the driver got.)
 * The rupees are our estimate by Sarvam's price list, and never a bill. Say "about".
 */
export interface SarvamReceipt {
  /** In the order of the first use. */
  used: SarvamUse[];
  rupees: number;
  /** For one answer: its time inside our Worker. For a ride: the time of all its answers together. */
  ms: number;
  /** A kept answer for a sample file (`fixed=yes`): no call and no cost now. Say so where you show the receipt. */
  cached?: true;
  /** When the kept answer was made, for example "2026-12-25T17:00:00.000Z". */
  first?: string;
}

export interface SarvamUse {
  /** The name that Sarvam gives it. */
  product: "Saaras" | "Bulbul" | "Sarvam 105B" | "Sarvam Translate" | "Mayura" | "Sarvam Prism" | "Document AI" | "Dictate";
  calls: number;
  /** Seconds of sound that were listened to. Each call is rounded up, as in the price list. */
  seconds?: number;
  /** Characters that were spoken or translated. */
  characters?: number;
  tokens?: number;
  rupees: number;
}

/** A slip that is fixed lowers the price by one step, once for each word. Show these numbers: the next turn has them too. */
export interface DrillOut extends EarWord {
  money?: Money;
  local?: number;
  /**
   * Only when this word was TurnOut.ask. "confirmed": the slip counts now. "cleared": it was right, or nobody could tell
   * (not sure, silent, or a slip with proof "alone" again). A cleared word never counts, and it is never asked again.
   */
  asked?: "confirmed" | "cleared";
  /**
   * With `asked`, when the character waited for the word: the play as it stands now. Show it as the answer of a turn.
   * Confirmed: puzzled as before, with `misheard`. The price moves only when that line was a bid (`misheard.answered`). Cleared: no `misheard`, and the character
   * answers the line that the player had said before. The player does not say that line again.
   */
  turn?: TurnOut;
  sarvam?: SarvamReceipt;
}

/** POST /api/carry-on  json { session }  ->  TurnOut. The player does not say the word of `ask` again. It costs nothing. */

/** POST /v1/say  multipart { audio, lang, ui }  ->  SayOut: "How do I say this?", in the player's own words. */
export interface SayOut {
  heard: string;
  spoken: Lang;
  text: string;
  roman: string;
  meaning: string;
  /** false: then `reason` is "not_sure", and `advice` asks for other words. */
  sure: boolean;
  audio?: string;
  slow?: string;
  reason?: "not_sure";
  advice?: string;
  ms: number;
  sarvam?: SarvamReceipt;
}

/**
 * POST /v1/call  multipart  ->  CallOut: a phone call with the landlady.
 * Pick up: { agent: "landlord-kn", ui }. Each turn: { call, audio, ui }, with `call` from the last answer, unchanged.
 */
export interface CallOut {
  call: string;
  name: string;
  lang: Lang;
  /** `audio` is the spoken line. `meaning` can be empty: then show nothing. */
  npc: { text: string; roman: string; meaning?: string | null; audio: string };
  /** null until she names them. */
  rent: number | null;
  asked: number | null;
  deposit: number | null;
  agreed: boolean;
  over: boolean;
  turnsLeft: number;
  /** The rest is there after a turn, and not at the pick-up. */
  heard?: { text: string; lang: Lang | null; sure: number };
  /** The language that the player went over to. */
  switched?: Lang | null;
  did?: "name" | "lower" | "hold" | "agree" | "switched" | "again" | "talk";
  advice?: string;
  ms?: number;
  sarvam?: SarvamReceipt;
}

/** POST /v1/review  json { call, ui } or { lang, place, turns: { before, text, switched? }[], ui }  ->  ReviewOut */
export interface ReviewOut {
  turns: { text: string; fits: boolean; polite: boolean; switched: Lang | null }[];
  /** Counts out of `turns.length`. */
  stayed: number;
  fits: number;
  polite: number;
  /** An index in `turns`. */
  best: number | null;
  tip: string;
  advice: string;
  money: { asked: number; deposit: number; agreed: boolean } | null;
  ms: number;
  sarvam?: SarvamReceipt;
}

/** POST /v1/habit  multipart { audio, lang, ui }  ->  HabitOut: which language did the player speak? */
export interface HabitOut {
  text: string;
  lang: Lang | null;
  sure: number;
  switched: Lang | null;
  reason?: "switched";
  advice?: string;
  ms: number;
  sarvam?: SarvamReceipt;
}

/** Languages that Saaras hears, and that have no Sarvam voice. They have no street, no price, no score, and no sound of ours. */
export type HeardLang =
  | "as-IN" | "brx-IN" | "doi-IN" | "kok-IN" | "ks-IN" | "mai-IN" | "mni-IN" | "ne-IN" | "sa-IN" | "sat-IN" | "sd-IN" | "ur-IN";

/** GET /v1/phrases  ->  HeardLanguage[], all 12, in the order of their names. It costs nothing, and it is the same all day. */
export interface HeardLanguage {
  lang: HeardLang;
  /** In English: "Kashmiri". */
  name: string;
  /** In English: "Arabic (Nastaliq style)". Saaras writes this script for the language. */
  script: string;
  direction: "ltr" | "rtl";
  /** A free font that has the letters: "Noto Nastaliq Urdu". */
  font: string;
  /** Ten. No native speaker has checked them: say so on the screen. */
  phrases: HeardPhrase[];
  /** Show it next to every answer. One or two sets, the worst first, so the first one alone is honest too. */
  measured: Measured[];
}

export interface HeardPhrase {
  /** The same ten in each language: "how_much", "too_much", "stop_here", "where_is", "thanks", and so on. */
  id: string;
  text: string;
  /**
   * How to say it, in the letters a to z, with as many words as `text`: "nowa reyak dam tinak?". A model drafted it, and no
   * native speaker has checked it. An answer that a browser kept from before v17 has none.
   */
  roman?: string;
  /** In English. */
  meaning: string;
}

/** What Saaras did with the voices of real people in this language, from lab/languages/report.json. */
export interface Measured {
  /** Words changed, left out or added, as a part of all words that were said: 0.526 is 53 of 100. Lower is better. */
  wordError: number;
  clips: number;
  words: number;
  /** "Google FLEURS, dev" */
  set: string;
  url: string;
  licence: string;
  /** "read sentences", "free talk in online meetings" */
  speech: string;
  /** Sarvam made this set. Say so next to the number. */
  madeBySarvam: boolean;
}

/**
 * POST /v1/phrases  multipart { audio (wav, as for a turn), lang, phrase (id), ui }  ->  PhraseHeard
 *
 * One Saaras call for each try. It has the limits of /v1/ear, and the errors of ApiError. Silence gives "audio".
 */
export interface PhraseHeard {
  lang: HeardLang;
  /** The id. */
  phrase: string;
  meant: string;
  /** What Saaras wrote, and we changed nothing. */
  heard: string;
  /** The words of the phrase, in order. */
  words: HeardWord[];
  /** Words that Saaras wrote and that belong to no word of the phrase. */
  added: string[];
  measured: Measured[];
  ms: number;
  sarvam?: SarvamReceipt;
}

export interface HeardWord {
  meant: string;
  /**
   * same: Saaras wrote this word. Another mark, or another shape of the same letter, is the same word. So is another spelling
   *       of the same sound in Assamese, Bodo, Dogri, Konkani, Maithili, Nepali, Sanskrit and Sindhi: show `heard` too.
   * else: it wrote something else here, or nothing. It can be the ear: see `measured`. Never say "wrong".
   * notCompared: nobody can compare it. See `why`.
   */
  state: "same" | "else" | "notCompared";
  /** What Saaras wrote in its place. Missing when it wrote nothing there. */
  heard?: string;
  /** Only with notCompared. digits: a number came back as digits. script: it came back in another script. */
  why?: "digits" | "script";
}

/**
 * POST /v1/talk    multipart { audio (wav) or wish (text, 300 characters at most), lang (of the street), ui }
 * The answer is one JSON object on a line, as soon as each is ready: what was heard (only with audio), the first line of the
 * person, and the whole talk. Or `no` in the place of the last two. An error after the first part comes as a line too.
 */
export type OwnPart =
  | { heard: string; spoken: Lang | null }
  /** `who` of our street plays `role`. The meaning of the opening is still blank here. */
  | { opening: Line; who: string; role: string; goal: string; place?: OwnPlace }
  | { talk: OwnTalk }
  | { no: OwnNo };

/** no_talk: there is nobody to speak to in this wish. harmful: this talk would hurt somebody. */
export type OwnNo = "no_talk" | "harmful";

/** Where the person stands. ride: only for a driver. */
export type OwnPlace = "home" | "counter" | "clinic" | "ride";

export interface OwnTalk {
  /** Signed. It comes back with the first line, and again when the talk is practised once more. It is good for 30 days. */
  talk: string;
  lang: Lang;
  ear: "strict" | "gentle";
  who: string;
  scene: string;
  city: string;
  role: string;
  goal: string;
  /** With doctor, police and law the app says that this is no advice. */
  topic: "doctor" | "police" | "law" | "other";
  /** A talk that was kept before 26 Dec has none. */
  place?: OwnPlace;
  opening: Line;
  /** Always three. Rust checked the count, the length, the script, the digits, the manners and that no line comes twice. */
  lines: Line[];
  sarvam?: SarvamReceipt;
}

/**
 * POST /v1/talk/turn    multipart { talk, audio (wav) or skip: "yes", ui }
 * `audio` is line `at` of the talk, or only `word` when the last answer had one. With `skip` the person says nothing.
 */
export interface OwnTurn {
  /** Send this one with the next line. */
  talk: string;
  /**
   * again: most of the line was not there. ask: only the word alone sounded different, so say it once more, and nobody is
   * blamed. wrong: the person heard another word and acts on it. repeat: the word was not right yet. goes: the talk goes on.
   * aside: it was something else that fits this talk. The person answers it, and the same line comes next.
   */
  step: "again" | "aside" | "ask" | "wrong" | "repeat" | "goes";
  /** The line to say now, from 0. 3 when the talk is over. */
  at: number;
  over: boolean;
  /** The lines that were not said yet, from 0. After the end, `audio` can still be the first one of them. */
  missed?: number[];
  npc?: Line;
  /** After all three lines. The voice and two actions, with no transcript or hint about which to take. */
  surprise?: { audio: string; actions: [string, string] };
  /** Say only this word now. */
  word?: OwnWord;
  /** The words of this talk that sounded like another one. */
  watch: OwnWord[];
  ear?: EarReport;
  sarvam?: SarvamReceipt;
}

/** POST /v1/talk/turn multipart { talk, choice (index from 0), ui }. No microphone or new voice. */
export interface OwnResult {
  right: boolean;
  meaning: string;
  consequence?: string;
  /** A new seal for one more try, only after the first miss. */
  retry?: string;
}

export interface OwnWord {
  text: string;
  roman: string;
  meaning?: string;
  heard?: string;
  heardRoman?: string;
  heardMeaning?: string;
  /** The word, said slowly. */
  audio: string;
  /** Only in `watch`: it was right in the end. */
  fixed?: boolean;
  /** Our own sentences hold this word, so the account can ask for it on another day. */
  practice: boolean;
}

// POST /api/start   json StartRide                                                     -> TurnOut
// POST /api/turn    multipart { session, audio (wav), line? (id of the hint used), loud? }  -> TurnOut
//                   `loud`: how loud this clip is next to the player's own first line, as a number. 1 is the same, 2 is twice the
//                   level (RMS). It is only a hint: it makes a rude word an angry one, and alone it does nothing.
// POST /api/drill   multipart { session, word (meant word), audio (wav) }               -> DrillOut
// POST /api/voice   multipart { session, line (id) or word, consent: "yes", sample (wav, 8 to 15 s) }  -> audio/mpeg
//                   The sample is used once and is not kept.
// GET  /api/audio/:key                                                                  -> audio/mpeg
//                   With the header `x-ride: <session>`, a sound that had to be made goes on the receipt of that ride. A sound
//                   that was there already costs nothing and is not counted.
// GET  /api/receipt?session=<session>                                                   -> SarvamReceipt
//                   The whole ride so far. It lives as long as the session: 15 minutes after the start.
// GET  /api/scenes?ui=en-IN                                                             -> SceneInfo[]
//
// Audio that you send: WAV, 16-bit PCM, mono, 16 kHz, up to 12 s and 400 KB (the voice sample: up to 15 s and 500 KB).

/**
 * Every answer that is not 2xx. audio and input: 400. gone: 410. budget: 429. busy: 503. server: 500.
 * Only with the header `x-sarvam-key`: sarvam_key, 403: Sarvam does not know the key. sarvam_wallet, 402: its wallet is empty.
 */
export interface ApiError {
  error: "busy" | "budget" | "audio" | "input" | "gone" | "server" | "sarvam_key" | "sarvam_wallet";
  /** In the player's language, safe to show. */
  message: string;
  /** Seconds. For "budget": until midnight in India. Missing for "used_up". */
  retryAfter?: number;
  /** For "budget". closed: live voice comes back after `retryAfter`. used_up: the money for all days is spent. */
  reason?: "closed" | "used_up";
  /**
   * For "budget". street: the money of the day is spent, for everybody. you: this address has used its share. ever: the money
   * for all days together is spent.
   */
  full?: "street" | "you" | "ever";
  /** For a developer, in English: what was wrong with the request. Do not show it to a player. */
  detail?: string;
}
