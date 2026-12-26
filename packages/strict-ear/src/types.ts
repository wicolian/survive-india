// The shapes of crates/ear/src/api.rs, written by hand. A test keeps the two equal.

/**
 * The languages the ear knows. The names are Sarvam language codes.
 *
 * The last twelve are new: their sound rules come from reference pages. Nobody has scored the
 * ear on them, and no speaker has checked them. The hosted endpoint does not take them.
 */
export type Lang =
  | "kn-IN" | "hi-IN" | "ta-IN" | "te-IN" | "ml-IN" | "mr-IN" | "bn-IN" | "gu-IN" | "pa-IN" | "od-IN" | "en-IN"
  | "ne-IN" | "kok-IN" | "mai-IN" | "doi-IN" | "brx-IN" | "sa-IN" | "as-IN" | "sd-IN" | "sat-IN" | "mni-IN" | "ur-IN" | "ks-IN";

/** How speech-to-text is asked to write what it hears. */
export type Mode = "transcribe" | "verbatim" | "translit" | "codemix";

/**
 * The sound that differs between the meant word and the heard word.
 *
 * - `retroflex`: the tongue did not curl back (ಳ said as ಲ), or it did where it should not.
 * - `length`: a long vowel said short, or a short one said long.
 * - `double`: a doubled consonant said single, or a single one doubled.
 * - `aspiration`: the puff of air is missing or added (ಖ and ಕ).
 * - `voicing`: ಕ said as ಗ, ತ as ದ.
 * - `vowel`: a different vowel.
 * - `nasal`: a different nasal sound, or a missing one.
 * - `sibilant`: ಶ, ಷ and ಸ mixed up.
 * - `other`: something else.
 */
export type SlipKind =
  | "retroflex" | "length" | "double" | "aspiration" | "voicing" | "vowel" | "nasal" | "sibilant" | "other";

/**
 * - `ok`: heard as meant.
 * - `slip`: heard as something else, and the listens agree.
 * - `unsure`: the listens do not agree. Do not blame the speaker.
 * - `missing`: not heard at all.
 */
export type Verdict = "ok" | "slip" | "unsure" | "missing";

/**
 * What kind of proof a slip has.
 * - `together`: the whole line, or a listen that holds a neighbour too, also wrote the near word. The strong kind.
 * - `alone`: only listens to the word cut out alone wrote it. In the sentence it passes. A right word said fast can look
 *   the same: ask for the word once more, alone, and blame nobody until then.
 */
export type Proof = "together" | "alone";

/** A near word that a learner can say in place of the meant word. A form, not always a word with a meaning. */
export interface Rival {
  text: string;
  kind: SlipKind;
  /** Indexes of the syllables (aksharas) of the meant word that differ. */
  at: number[];
}

export interface PlanWord {
  meant: string;
  rivals: Rival[];
}

/** Made once for a line, before any audio. */
export interface Plan {
  lang: Lang;
  meant: string;
  words: PlanWord[];
}

/** One listen to run on speech-to-text. */
export interface Probe {
  id: number;
  /** The part of the audio to send, from and to, in seconds. `null` is the whole clip. */
  span: [number, number] | null;
  mode: Mode;
  /** Words to give speech-to-text as key terms. */
  keyterms: string[];
  /** Ask for word times in the answer. */
  times: boolean;
}

export interface HeardWord {
  text: string;
  start: number;
  end: number;
}

/** What speech-to-text gave back for one probe. */
export interface ProbeResult {
  id: number;
  text: string;
  /** Empty when the probe did not ask for times. */
  words: HeardWord[];
}

/** What you give back for a probe. A listen that failed has an empty text and `failed`: its word is then in doubt. */
export type Answer = ProbeResult & { failed?: boolean };

/** One listen that was made. Nothing in it is corrected or left out. */
export interface Listen {
  /** The words that this listen was cut for: indexes of `words` in the report. The first listen holds all of them. */
  words: number[];
  /** Its place in the clip, in seconds, to a hundredth. */
  from: number;
  to: number;
  mode: Mode;
  /** What speech-to-text wrote. Empty: it wrote nothing, or the listen failed. */
  text: string;
  /** `text` in Roman letters. Not there when `text` is empty. */
  roman?: string;
  /**
   * What it wrote for each entry of `words` here, as the ear reads it. The same as `meant` when it wrote the word that was
   * meant, also in another spelling. `null`: nothing in the text can be this word.
   */
  wrote?: (string | null)[];
  /** Only there when it is `true`: the listen got no answer. Then there is no `roman` and no `wrote`. */
  failed?: true;
}

export interface Slip {
  kind: SlipKind;
  at: number[];
  /** True when the heard form is one of the plan's rivals. */
  rival: boolean;
}

export interface AksharaReport {
  text: string;
  ok: boolean;
  /** Seconds in the clip, an estimate from the times of the word. Both 0 when the word was not found. */
  start: number;
  end: number;
}

export interface WordReport {
  meant: string;
  heard: string;
  verdict: Verdict;
  /** Seconds in the clip. Both 0 when the word was not found. */
  start: number;
  end: number;
  slip: Slip | null;
  /** How strong the proof is. `null` when the verdict is not `slip`. */
  proof: Proof | null;
  aksharas: AksharaReport[];
}

/** Meant against heard, as the Rust core gives it. `check` gives a {@link CheckReport}, which holds more. */
export interface Report {
  lang: Lang;
  meant: string;
  /** The whole line as speech-to-text wrote it. */
  heard: string;
  /** 0 to 100. The share of the line that was heard as meant. */
  score: number;
  words: WordReport[];
  reading: Reading;
  /** Only there when it is `false`: the ear was never scored on real speech in this language. Treat each slip as a question. */
  measured?: false;
}

/** Marks for reading aloud. The numbers in the lists are indexes of `words`. */
export interface Reading {
  /** Words read right. A word in doubt counts as right: the reader gets the benefit. */
  correct: number;
  /** Words the listens did not agree on. Play these to a person. */
  in_doubt: number[];
  /** Words of the text that were not said. */
  skipped: number[];
  /** Words that were said as something else. */
  changed: number[];
  /** Words that were said and are not in the text. A word said twice is one of these. */
  added: AddedWord[];
  /** From the start of the first word to the end of the last. 0 without word times. */
  seconds: number;
  /** Words correct per minute, the usual measure of reading aloud. 0 without word times. */
  correct_per_minute: number;
}

export interface AddedWord {
  text: string;
  /** How many words of the text come before it. */
  at: number;
  /** Seconds in the clip. Both 0 without word times. */
  start: number;
  end: number;
}
