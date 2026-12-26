import type { Said } from "./line";

/** The first sentence of each call. Sarvam does not send it as text. */
export const GREETING = "ಹಲೋ, ಆಟೋ ಮಂಜು ಮಾತಾಡ್ತಿರೋದು! ಮೆಟ್ರೋ ಹತ್ರ ಇದ್ದೀನಿ. ನೀವು ಎಲ್ಲಿದ್ದೀರಾ?";

/** A real call to Manju on Sarvam Voice Agents, 26 Dec 2026. The passenger is a computer voice. The milliseconds are from that call. */
export const RECORDED: { sound: string; starts: number[]; lines: [ms: number, who: Said["who"], text: string][] } = {
  sound: "/phone/manju.mp3",
  /** The passenger starts to talk. The words come when the sentence is over. */
  starts: [6300, 14_200, 21_100, 27_300],
  lines: [
    [0, "manju", GREETING],
    [8450, "you", "ನಾನು ದೇವಸ್ಥಾನದ ಹತ್ತಿರ ಇದ್ದೀನಿ."],
    [8850, "manju", "ಓಹ್ ಸರಿ, ದೇವಸ್ಥಾನ ಕಾಣಿಸ್ತಿದೆ. ಎಡಕ್ಕೆ ಹೋಗ್ಬೇಕಾ ಅಥವಾ ಬಲಕ್ಕೆ?"],
    [15_550, "you", "ಬಲಕ್ಕೆ ತಿರುಗಿ."],
    [15_690, "manju", "ಬಂದೆ, ಆದ್ರೆ ಇಲ್ಲಿ ಬರೀ petrol pump ಇದೆ. ಎಡಕ್ಕೆ ಹೋಗ್ಬೇಕಾ?"],
    [23_250, "you", "ದೇವಸ್ಥಾನದ ಹತ್ತಿರ ಎಡಕ್ಕೆ ತಿರುಗಿ."],
    [23_440, "manju", "ಸರಿ, ಎಡಕ್ಕೆ ಬಂದೆ. ಅಲ್ಲಿ ಏನಿದೆ?"],
    [28_980, "you", "ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ."],
    [29_080, "manju", "ಸಿಕ್ತು! ನಿಮ್ಮನ್ನ ನೋಡ್ದೆ, ಬಂದೆ!"],
  ],
};
