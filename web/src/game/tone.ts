import type { Manner, TurnOut } from "../contract";
import type { NpcState } from "../street/api";

/** What the character does. "calmed" and "warm" are moments and not states: he goes back to his seat after a sorry, and he
 *  puts a hand on his chest for a kind word. */
export type Feel = NpcState | "calmed" | "warm";

/** The last line was rude. */
export const wasRude = (turn: TurnOut | null | undefined): boolean => turn?.tone === "rude" || turn?.tone === "angry";

/** The character waits for a sorry: the first line on offer is one. */
export const owesSorry = (turn: TurnOut | null | undefined): boolean => turn?.say[0]?.id === "sorry";

/** He is out of the auto and close. He stays there until the sorry comes, or until he drives off. */
export const isAngry = (turn: TurnOut | null | undefined): boolean => wasRude(turn) || owesSorry(turn);

/** One line for the end card for each polite word, not one for each time it was missed. */
export const lessons = (manners: Manner[] = []): Manner[] =>
  manners
    .filter((m, i) => manners.findIndex((o) => o.say.text === m.say.text && o.said?.text === m.said?.text) === i)
    // An insult has no word to show. When the same polite word is there with what was said, that line is enough.
    .filter((m) => m.said || !manners.some((o) => o.said && o.say.text === m.say.text))
    .slice(-2);
