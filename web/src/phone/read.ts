import type { Key } from "../i18n";

/** Where the auto of Manju is on the little map. */
export type Spot = "gate" | "temple" | "pump" | "turned" | "bakery";

const has = (line: string, ...words: string[]) => words.some((w) => line.includes(w));
const LEFT = "ಎಡಕ್ಕೆ";
const RIGHT = "ಬಲಕ್ಕೆ";
const pump = (line: string) => has(line.toLowerCase(), "petrol", "ಪೆಟ್ರೋಲ್", "ಪಂಪ್");

/** He says this only when he knows the bakery and the turn. `agents/phone/prompt.md` holds the same word. */
export const found = (line: string) => line.includes("ಸಿಕ್ತು");

/** The map follows what Manju says that he sees. It never follows what the passenger said: maybe he did not get it. */
export function moves(line: string, from: Spot): Spot {
  if (found(line)) return "bakery";
  if (pump(line)) return "pump";
  if (line.includes(LEFT) && !line.includes(RIGHT) && has(line, "ಬಂದೆ", "ತಿರುಗಿದೆ")) return "turned";
  if (has(line, "ದೇವಸ್ಥಾನ", "ಟೆಂಪಲ್") && from !== "turned") return "temple";
  return from;
}

/** What a line of Manju is about. It looks for a few words, so it is a help and no translation. Null when no word is known. */
export function gist(line: string): Key | null {
  if (found(line)) return "manju.saysFound";
  if (line.includes("ಕನ್ನಡ")) return "manju.saysKannada";
  if (has(line, "ಕೇಳಿಸ್ತಿದ್ಯಾ", "ಕೇಳಿಸ್ತಿದೆಯಾ")) return "manju.saysHello";
  if (has(line, "ಅರ್ಥ", "ಗೊತ್ತಾಗ್ಲಿಲ್ಲ", "ಕೇಳಿಸ್ಲಿಲ್ಲ")) return "manju.saysAgain";
  if (pump(line)) return "manju.saysPump";
  if (line.includes(LEFT) && line.includes(RIGHT)) return "manju.saysWhich";
  if (has(line, "ಏನಿದೆ", "ಏನ್ ಇದೆ", "ಏನು ಇದೆ")) return "manju.saysNear";
  if (has(line, "ಎಲ್ಲಿದ್ದೀರಾ", "ಎಲ್ಲಿದ್ದೀರ", "ಎಲ್ಲಿ")) return "manju.saysWhere";
  return null;
}

/** 75 seconds is "1:15". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
