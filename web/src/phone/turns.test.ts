import { expect, it } from "vitest";
import { CALLS } from "./recorded";
import { KANNADA, TONGUES } from "./tongues";
import { CallTurns } from "./turns";

const pcm = (value: number, seconds = 0.5) => new Uint8Array(new Int16Array(16_000 * seconds).fill(value).buffer);

it.each(TONGUES)("$lang: chooses the left turn from the call, with only that passenger's audio, even if the transcript comes late", async (tongue) => {
  const turns = new CallTurns();
  const passenger = CALLS[tongue.lang].lines.filter(([, who]) => who === "you");
  for (const [i, [, , text]] of passenger.entries()) {
    turns.turn("you");
    turns.input(pcm(-1000 * (i + 1)));
    turns.turn("manju");
    turns.input(pcm(5000));
    turns.said(text, tongue);
  }
  const take = turns.best()!;
  expect(take.text).toBe(passenger[2]![2].slice(0, -1).normalize("NFC"));
  const voice = new Int16Array(await take.clip.wav.arrayBuffer(), 44);
  expect(voice.length).toBe(8000);
  expect(new Set(voice)).toEqual(new Set([-3000]));
});

it("uses the bakery if the player turned right, then forgets both completed and unfinished speech on a new call", () => {
  const turns = new CallTurns();
  turns.turn("you");
  turns.input(pcm(3000));
  turns.said("ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ.", KANNADA);
  turns.input(pcm(4000));
  turns.said("ದೇವಸ್ಥಾನದ ಹತ್ರ ಬಲಕ್ಕೆ ತಿರುಗಿ", KANNADA);
  expect(turns.best()?.text).toBe("ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ");
  turns.input(pcm(5000));
  turns.clear();
  turns.said("ಎಡಕ್ಕೆ ತಿರುಗಿ", KANNADA);
  expect(turns.best()).toBeNull();
});

it("drops silence and unrelated replies and retains at most the last six turns and twelve seconds", () => {
  const turns = new CallTurns();
  turns.turn("you");
  turns.input(pcm(-900, 13));
  turns.said("ಎಡಕ್ಕೆ ತಿರುಗಿ", KANNADA);
  expect(turns.best()?.clip.seconds).toBe(12);
  for (let i = 0; i < 5; i++) {
    turns.input(pcm(-900));
    turns.said("ಮತ್ತೆ ಹೇಳಿ", KANNADA);
  }
  expect(turns.best()?.text).toBe("ಎಡಕ್ಕೆ ತಿರುಗಿ");
  turns.input(pcm(0));
  turns.said("ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ", KANNADA);
  expect(turns.best()).toBeNull();
});

it("keeps the first sound of a player who answers before Manju is done", async () => {
  const turns = new CallTurns();
  turns.turn("manju");
  turns.input(pcm(5000));
  turns.input(pcm(0, 0.3));
  turns.input(pcm(-3000, 0.2));
  turns.turn("you");
  turns.input(pcm(-3000));
  turns.said("ಎಡಕ್ಕೆ ತಿರುಗಿ", KANNADA);
  const voice = new Int16Array(await turns.best()!.clip.wav.arrayBuffer(), 44);
  expect(voice.filter((s) => s === -3000).length).toBe(0.7 * 16_000);
  expect(voice).not.toContain(5000);
});
