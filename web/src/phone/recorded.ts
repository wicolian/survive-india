import type { Said } from "./line";
import { HINDI, KANNADA, TAMIL, type Lang } from "./tongues";

export interface Call {
  sound: string;
  /** The passenger starts to talk: the temple, to the right, to the left, the bakery. The words come when the sentence is over. */
  starts: number[];
  lines: [ms: number, who: Said["who"], text: string][];
}

/** A real call to Manju on Sarvam Voice Agents, 26 Dec 2026. The passenger is a computer voice. The milliseconds are from that call. */
export const RECORDED: Call = {
  sound: "/phone/manju.mp3",
  starts: [6300, 14_200, 21_100, 27_300],
  lines: [
    [0, "manju", KANNADA.greeting],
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

/** One real call for each language, all of 26 Dec 2026, with the same computer voice as the passenger in Hindi and Tamil. */
export const CALLS: Record<Lang, Call> = {
  "kn-IN": RECORDED,
  "hi-IN": {
    sound: "/phone/hi/manju.mp3",
    starts: [7500, 14400, 20400, 26800],
    lines: [
      [0, "manju", HINDI.greeting],
      [8936, "you", "मैं मंदिर के पास हूँ।"],
      [9037, "manju", "अच्छा, मंदिर दिख रहा है। अब बाएँ मुड़ूँ या दाएँ?"],
      [15372, "you", "दाएँ मुड़िए।"],
      [15524, "manju", "अरे, यहाँ तो सिर्फ petrol pump है। फिर से बताइए?"],
      [22220, "you", "मंदिर के पास बाएँ मुड़िए।"],
      [22320, "manju", "अच्छा, बाएँ मुड़ना है। वहाँ क्या है?"],
      [28323, "you", "मैं बेकरी के सामने हूँ।"],
      [28423, "manju", "मिल गए! आपको देख लिया, आ रहा हूँ!"],
    ],
  },
  "ta-IN": {
    sound: "/phone/ta/manju.mp3",
    starts: [7000, 14900, 24200, 30800],
    lines: [
      [0, "manju", TAMIL.greeting],
      [8936, "you", "நான் கோயில் பக்கத்துல இருக்கேன்."],
      [9107, "manju", "ஓ சரி, கோயில் தெரியுது. அங்கிருந்து இடது பக்கமா இல்ல வலது பக்கமா?"],
      [16667, "you", "வலது பக்கம் திரும்புங்க."],
      [16888, "manju", "சரி, வலது பக்கம் வந்திட்டேன். ஆனா இங்க ஒரு petrol pump தான் இருக்கு. நீங்க எங்க இருக்கீங்க?"],
      [25947, "you", "இடது பக்கம் திரும்புங்க."],
      [26106, "manju", "சரி, இடது பக்கம் வந்திட்டேன். இங்க பக்கத்துல என்ன இருக்கு?"],
      [32566, "you", "பேக்கரி முன்னாடி இருக்கேன்."],
      [32666, "manju", "கண்டுபிடிச்சுட்டேன்! உங்களை பாத்துட்டேன், வரேன்!"],
    ],
  },
};
