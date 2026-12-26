import type { Key } from "../i18n";

/** The languages of the call. A Bengaluru auto driver has all three, so it is one Manju with one map. */
export type Lang = "kn-IN" | "hi-IN" | "ta-IN";

/** Left is the bakery, right is the petrol pump. */
export type Way = "left" | "right";

/** What the page must know of one language. It has only the words of Manju to know where he is. */
export interface Tongue {
  lang: Lang;
  /** Our server knows the agent by this name. */
  agent: string;
  /** His first sentence. Sarvam does not send it as text. `agents/phone` holds the same one. */
  greeting: string;
  /** What helps you to be found. The sounds are Sarvam voices. */
  lines: { own: string; means: Key; sound: string }[];
  /** What the passenger of the recorded call says at the temple. */
  ways: Record<Way, string>;
  boards: { temple: string; bakery: string; pump: string; metro: string };
  words: Record<"found" | "left" | "right" | "came" | "temple" | "pump" | "language" | "hello" | "again" | "near" | "where", RegExp>;
}

const MEANS = ["manju.line1", "manju.line2", "manju.line3"] as const;
const lines = (folder: string, ...own: string[]) => own.map((o, i) => ({ own: o, means: MEANS[i]!, sound: `/phone/${folder}say-${i + 1}.mp3` }));

export const KANNADA: Tongue = {
  lang: "kn-IN",
  agent: "manju",
  greeting: "ಹಲೋ, ಆಟೋ ಮಂಜು ಮಾತಾಡ್ತಿರೋದು! ಮೆಟ್ರೋ ಹತ್ರ ಇದ್ದೀನಿ. ನೀವು ಎಲ್ಲಿದ್ದೀರಾ?",
  lines: lines("", "ಬೇಕರಿ ಮುಂದೆ ಇದ್ದೀನಿ", "ದೇವಸ್ಥಾನದ ಹತ್ರ ಎಡಕ್ಕೆ ತಿರುಗಿ", "ಮತ್ತೆ ಹೇಳಿ"),
  ways: { left: "ಎಡಕ್ಕೆ", right: "ಬಲಕ್ಕೆ" },
  boards: { temple: "ದೇವಸ್ಥಾನ", bakery: "ಬೇಕರಿ", pump: "ಪೆಟ್ರೋಲ್ ಬಂಕ್", metro: "ಮೆಟ್ರೋ" },
  words: {
    found: /^ಸಿಕ್ತು|ನಿಮ್ಮನ್ನ ನೋಡ್ದೆ/,
    left: /ಎಡ(ಕ್ಕ|ಗಡೆ)/,
    right: /ಬಲ(ಕ್ಕ|ಗಡೆ)/,
    came: /ಬಂದೆ|ತಿರುಗಿದೆ|ತಿರುಗಿದ್ದೀನಿ|ತಿರುಗ್ತೀನಿ|ತಿರುಗ್ತಿದ್ದೀನಿ|ತಿರುಗ್ತಾ ಇದ್ದೀನಿ/,
    temple: /ದೇವಸ್ಥಾನ|ಗುಡಿ|ಟೆಂಪಲ್/,
    pump: /petrol|ಪೆಟ್ರೋಲ್|ಪಂಪ್|ಬಂಕ್/i,
    language: /ಕನ್ನಡ/,
    hello: /ಕೇಳಿಸ್ತಿದ್ಯಾ|ಕೇಳಿಸ್ತಿದೆಯಾ/,
    again: /ಅರ್ಥ ?[ಆವ]ಾ?ಗ|ಗೊತ್ತಾಗ್?ಲಿಲ್ಲ|ಕೇಳಿಸ್?ಲಿಲ್ಲ/,
    near: /ಏನಿದೆ|ಏನ್ ಇದೆ|ಏನು ಇದೆ/,
    where: /ಎಲ್ಲಿ/,
  },
};

export const HINDI: Tongue = {
  lang: "hi-IN",
  agent: "manju-hi",
  greeting: "हैलो, ऑटो वाला मंजू बोल रहा हूँ! मैं मेट्रो के पास हूँ। आप कहाँ हैं?",
  lines: lines("hi/", "मैं बेकरी के सामने हूँ", "मंदिर के पास बाएँ मुड़िए", "फिर से बोलिए"),
  ways: { left: "बाएँ", right: "दाएँ" },
  boards: { temple: "मंदिर", bakery: "बेकरी", pump: "पेट्रोल पंप", metro: "मेट्रो" },
  words: {
    found: /मिल गए|मिल गईं|आपको देख लिया|देख लिया आपको|आप दिख ग/,
    left: /बा[एयई]|लेफ्ट/,
    right: /दा[एयई]|दाहिन|राइट/,
    came: /आ गया|(मुड़|घूम) (गया|रहा|चुका)|मुड़ता हूँ|मुड़ता हूं|मुड़ना है|पहुँच|पहुंच/,
    temple: /मंदिर|मन्दिर/,
    pump: /petrol|पेट्रोल|पंप|पम्प/i,
    language: /हिंदी|हिन्दी/,
    hello: /आवाज़ आ|आवाज आ|आवाज़ कट|आवाज कट/,
    again: /समझ (में )?(आया )?नहीं|समझा नहीं|नहीं समझ|सुनाई नहीं/,
    near: /क्या है|क्या दिख/,
    where: /कहाँ|कहां/,
  },
};

export const TAMIL: Tongue = {
  lang: "ta-IN",
  agent: "manju-ta",
  greeting: "ஹலோ, ஆட்டோ மஞ்சு பேசுறேன்! மெட்ரோ பக்கத்துல இருக்கேன். நீங்க எங்க இருக்கீங்க?",
  lines: lines("ta/", "பேக்கரி முன்னாடி இருக்கேன்", "கோயில் பக்கத்துல இடது பக்கம் திரும்புங்க", "திரும்ப சொல்லுங்க"),
  ways: { left: "இடது பக்கம்", right: "வலது பக்கம்" },
  boards: { temple: "கோயில்", bakery: "பேக்கரி", pump: "பெட்ரோல் பங்க்", metro: "மெட்ரோ" },
  words: {
    found: /கண்டுபிடிச்சுட்டேன்|உங்களை? பாத்துட்டேன்/,
    left: /இட(து|ப்|த)|லெஃப்ட்/,
    right: /வல(து|ப்|த)|ரைட்/,
    came: /வந்(து|தி)ட்ட|வந்தேன்|வந்தாச்சு|திரும்பி(ட்ட|க்கிட்டு)|திரும்புறேன்|திரும்பறேன்|திரும்பினேன்/,
    temple: /கோ[யவ]ில/,
    pump: /petrol|பெட்ரோல்|பங்க்|பம்ப்/i,
    language: /தமிழ்/,
    hello: /கேக்குதா|கேட்குதா/,
    again: /புரியல|விளங்கல|கேக்கவே இல்ல|புரியவில்லை|கேக்கல|கேட்கல/,
    near: /என்ன இருக்/,
    where: /எங்க/,
  },
};

export const TONGUES: Tongue[] = [KANNADA, HINDI, TAMIL];
export const tongueOf = (lang: string): Tongue | undefined => TONGUES.find((x) => x.lang === lang);
