import type { SlipWord } from "../account/api";
import type { Clip } from "../audio/recorder";
import { createSpeaker, type Speaker } from "../audio/speaker";
import { cutWav, PAD } from "../audio/wav";
import type { EarReport } from "../contract";
import { checkOf } from "../ear/listens";
import { clipFrom } from "../ear/samples";
import { openGame } from "../game/live";
import type { Game } from "../game/store";
import { NetError, type Transport } from "../net/transport";
import type { Kept } from "../takes/box";
import { createDeck, type Tape } from "./tape";
import ride from "./ride.json";
import saved from "./tomorrow.json";

/** In the ride that plays by itself the word was only in doubt, and the next try cleared it: the game does not bring such a
 *  word back. So the next day starts from a miss that the ear was sure of, in the same computer voice as today's sentence. */
const MISS = "/literal/village-slip.mp3";
const SAID = { lang: "kn-IN", meant: "ಹಳ್ಳಿ", meantRoman: "haLLi", meantMeaning: "village", heard: "ಹಲ್ಲಿ", heardRoman: "halli", heardMeaning: "lizard" } as const;
const WORD: SlipWord = { ...SAID, kind: "retroflex", count: 1, right: 0, lastAt: 0 };
/** The answer of the server for this clip, as it came on 26 December 2026. See public/listen/README.md. */
const report = saved.report as unknown as EarReport;
const LINE = { id: "tomorrow", text: report.meant, roman: report.words.map((w) => w.meantRoman).join(" "), meaning: saved.meaning };

async function missed(): Promise<Kept | null> {
  const check = await checkOf(MISS);
  const word = check?.words[check.at];
  if (!word || check.verdict !== "slip") return null;
  const wav = await cutWav((await clipFrom(MISS)).wav, word.start - PAD, word.end + PAD);
  return wav && { ...SAID, who: 0, missed: { wav, at: 0 } };
}

/** The next day of a missed word, on the screens of the game. The sounds and the answers are saved. The account is not
 *  asked, and nothing is kept. */
export function openTomorrow(real: Transport, speaker: Speaker = createSpeaker()): { game: Game; word: SlipWord } {
  let clip: Promise<Clip> | undefined;
  /** A sound that did not load is asked for again on the next tap. */
  const today = () =>
    (clip ??= clipFrom(saved.clip).catch(() => {
      clip = undefined;
      throw new NetError("offline");
    }));
  const before = missed().catch(() => null);
  void today().catch(() => {});

  let run = 0;
  let enough = false;
  const { net } = createDeck(ride as unknown as Tape, real, speaker);
  const game = openGame(
    { ...net, ear: () => new Promise((r) => setTimeout(() => r(report), 650)) },
    "en-IN",
    {
      speaker,
      recorder: {
        async record(o = {}) {
          const id = ++run;
          enough = false;
          const said = await today();
          const gone = () => new DOMException("cancelled", "AbortError");
          if (id !== run) throw gone();
          const began = performance.now();
          o.onOpen?.();
          const how = await speaker.play(said.wav, { onLevel: (l) => o.onLevel?.(l, performance.now() - began) });
          if (id !== run || (how === "stopped" && !enough)) throw gone();
          return said;
        },
        finish() {
          enough = true;
          speaker.stop();
        },
        cancel: () => void run++,
      },
      practice: {
        practise: async () => ({ ...WORD, line: LINE }),
        practiseResult: async () => [{ ...WORD, right: 1, days: 1 }],
      },
      takes: { find: () => before, right: async () => null, slipped: async () => null },
      save: () => {},
      load: () => null,
    },
  );
  game.forgetVoice();
  return { game, word: WORD };
}
