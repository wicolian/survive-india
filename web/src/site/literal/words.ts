// The words that the hero, the game and the clip write by themselves, in the two languages of the front page.
// What stands in the HTML is in index.html, and its Hindi is in make/hi.json. The language is that of the page.
// `hi` has the type of `en`, so a text that has no Hindi stops the build.
import allLines from "./lines.json";
import allPairs from "./game.json";
import hindi from "./hi.json";

type Word = { roman: string; en: string };
type Lang = "kn-IN" | "ta-IN" | "ml-IN" | "pa-IN" | "hi-IN" | "bn-IN" | "mr-IN" | "gu-IN" | "te-IN" | "od-IN";

const en = {
  clock: { hour: "numeric", minute: "2-digit" } as Intl.DateTimeFormatOptions,
  clockOf: "en-IN",
  languages: { "kn-IN": "Kannada", "ta-IN": "Tamil", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "hi-IN": "Hindi", "bn-IN": "Bengali", "mr-IN": "Marathi", "gu-IN": "Gujarati", "te-IN": "Telugu", "od-IN": "Odia" } as Record<Lang, string>,
  count: (n: number, all: number) => `${n} of ${all}`,

  // Live voice rests, or is used up.
  seeIt: "See it on the street",
  usedUp: "Live voice is used up. The recordings still play.",
  resting: (at: string) => `Live voice is resting${at && ` until ${at}`}. The recordings still play.`,
  whyUsedUp: "The money for live voice is used up.",
  whyYou: "You used your live voice of today.",
  whyStreet: "Today's money for live voice is used up.",
  whyClosed: "Live voice is closed now.",
  backAt: (why: string, at: string) => `${why} It is back at ${at}.`,

  // What the street heard.
  heard: { fact: "The street heard", alone: "Alone, the street heard", sounded: "It sounded like" },
  heardBy: (driver: string) => `${driver} heard `,
  wrote: "Speech to text wrote",
  machine: "Speech to text",
  street: "The street",
  aloneShort: "Alone, heard",
  somethingElse: "something else",

  // A recording.
  computerSays: "A computer voice says it.",
  silent: "A recording, without sound.",
  resultOfRecording: "A computer voice, and the answer that the ear gave for it.",
  nowYou: "That was a recording. Now you say it.",
  /** The line about the rest, when a result stands next to it. */
  stillPlay: "The recordings still play.",
  isRecording: "This is a recording.",

  // The result.
  sayOnceMore: (w: Word) => `Say ${w.roman} once more`,
  tapTwo: "Tap to hear the two words",
  tapOne: "Tap to hear the word",
  toBeSure: (alone: boolean, heard: Word, meant: Word) => `${alone ? "Alone, this" : "This"} sounded like ${heard.roman}, ${heard.en}. Say ${meant.roman} once more to be sure.`,
  understood: (driver: string, to: string, newcomer: number, fair: number) => `${driver} understood you. Now the fare to ${to}: newcomers are asked up to ₹${newcomer}, and ₹${fair} is fair.`,
  say: (w: Word) => `Say "${w.roman}"`,

  // The mic.
  denied: "The mic is blocked. Tap one of the two buttons: a recording says it.",
  nomic: "No mic here. Tap one of the two buttons: a recording says it.",
  micbusy: "Another app has the mic. Tap one of the two buttons: a recording says it.",
  unsupported: "This browser gives no mic. Tap one of the two buttons: a recording says it.",
  cannotNow: "I cannot check your voice now.",
  openMic: "Open the mic.",
  sayWord: (w: Word) => `Now say "${w.roman}".`,
  sayLine: "Now say the line.",
  nothing: "I heard nothing. Come closer and say it once more.",
  listens: "The street listens to each word.",
  slow: "Still listening. A slow network takes a little longer.",
  badSound: "I could not use that recording. Say it once more.",
  offline: "There is no internet.",
  tooLong: "The ear took too long.",
  busy: "Too many people speak now. Wait a few seconds.",
  noAnswer: "The ear did not answer.",
  couldNot: "I could not check your voice.",
  stillHere: (why: string) => `${why} Your recording is still here, so you do not have to say it again.`,

  // The answer about the voice of the visitor.
  checked: (twice: boolean, rupees: string) => `Your own voice, ${twice ? "heard twice" : "checked just now"}.${rupees && ` About ₹${rupees} at Sarvam.`}`,
  checkedNow: "Your own voice, checked just now.",
  otherLine: (language: string) => `That was not this line. Say it in ${language}: the small letters show how.`,
  noWords: "I heard no words. Come closer and say it once more.",
  otherWordAsk: (meant: string, heard: string) => `Alone, "${meant}" sounded like "${heard}". Say the line once more to be sure.`,
  otherWord: (meant: string, heard: string) => `"${meant}" sounded like "${heard}". Say the line once more.`,
  cannotTell: (w: Word, why: string) => `I cannot tell if that was "${w.roman}". ${why || "It does not count as a slip."}`,
  notSure: (why: string) => `Not sure. ${why} Say the line once more.`,
  notSureOf: (w: Word) => `I am not sure about "${w.roman}". Say it once more, a little slower.`,
  disagree: (meant: number, all: number, near: number, meantRoman: string, heardRoman: string) => `${meant} of ${all} listens wrote ${meantRoman}, ${near} wrote ${heardRoman}.`,

  // The clip.
  ownVoice: "My own voice",
  computerVoice: "Computer voice",
  clipReady: "Your clip is ready",
  pictureReady: "Your picture is ready",
  clipCue: (video: boolean) => `${video ? "Tap the clip for sound. " : ""}Made on this device, nothing is uploaded.`,
  shareText: (wrote: string, who: string, heard: string) => `Speech to text: ${wrote}. ${who}: ${heard}.`,
  forgives: "Speech to text forgives you.",
  doesNot: "The street does not.",

  // "Can you fool the transcript?"
  round: (n: number, all: number) => `Pair ${n} of ${all}`,
  rightWord: "The right word.",
  unsure: "Not sure. It asks for the line once more.",
  soundedLike: (word: string) => `It sounded like ${word}.`,
  verdict(yes: boolean, second: boolean, word: string, unsure: boolean) {
    const which = `the ${second ? "second" : "first"} one`;
    if (unsure) return `${yes ? "Yes" : "No"}, ${which} says "${word}". Here the ear heard something odd too, but its listens did not agree. So it blames nobody.`;
    return yes ? `Yes, ${which} says "${word}". You heard it. The transcript did not.` : `It was ${which}: it says "${word}". The transcript missed it too.`;
  },
  nextPair: "Next pair",
  playAgain: (found: number, all: number) => `You found ${found} of ${all}. Play again`,

  // "What do you need to say?"
  own: {
    english: "English",
    start: "Tap the mic and say what you need.",
    listening: "I am listening. Tap again when you are done.",
    finding: (language: string) => `Finding your line in ${language}.`,
    youSay: "You say",
    youSaid: (language: string) => (language ? `You said, in ${language}` : "You said"),
    youGet: (language: string) => `You get, in ${language}`,
    sayThis: (language: string) => `Say this in ${language}`,
    micWish: "Say what you need, in a language you know",
    micLine: "Say this line with your own voice",
    micStop: "I am done",
    again: "Say it again",
    nowYou: "Now you say it. Tap the mic.",
    noSound: "The sound did not come. The small letters show how to say it.",
    checking: "The ear listens to each word.",
    notUnderstood: "I did not understand that. Say it once more, in other words.",
    noLine: "I could not get your line.",
    exampleStill: "The example still plays.",
    lineStill: "You can still hear your line.",
    trouble: {
      denied: "The mic is blocked. Allow it in your browser, or use a recording.",
      nomic: "No mic here. Use a recording of your voice.",
      micbusy: "Another app has the mic. Close it, or use a recording.",
      unsupported: "This browser gives no mic. Use a recording of your voice.",
    },
    badFile: "I could not open that file. Take a sound file of a few seconds.",
    fileCut: (seconds: number) => `I used the first ${seconds} seconds.`,
    // On a word, under its letters.
    tile: { ok: () => "clear", slip: (heard: string) => `heard ${heard}`, ask: (heard: string) => `like ${heard}`, unsure: () => "not sure", missing: () => "not heard" },
    allClear: "Every word was clear.",
    allClearCue: "Say it again, or take another sentence.",
    heard: (heard: string, meaning: string) => `The street heard ${heard}${meaning && `, ${meaning}`}.`,
    heardCue: (meant: string, tip: string) => `You wanted ${meant}. ${tip}`,
    sounded: (meant: string, heard: string, meaning: string) => `${meant} sounded like ${heard}${meaning && `, ${meaning}`}.`,
    soundedCue: (tip: string) => `${tip} Then say the line again.`,
    askCue: (meant: string) => `Say only ${meant} once more to be sure.`,
    missing: (meant: string) => `I did not hear ${meant}.`,
    unsure: (meant: string) => `I am not sure about ${meant}.`,
    againCue: "It does not count as a slip. Say the line again, a little slower.",
  },
};

const hi: typeof en = {
  clock: { hour: "numeric", minute: "2-digit", dayPeriod: "short" },
  clockOf: "hi-IN",
  languages: { "kn-IN": "कन्नड़", "ta-IN": "तमिल", "ml-IN": "मलयालम", "pa-IN": "पंजाबी", "hi-IN": "हिन्दी", "bn-IN": "बंगाली", "mr-IN": "मराठी", "gu-IN": "गुजराती", "te-IN": "तेलुगू", "od-IN": "ओड़िया" },
  count: (n, all) => `${all} में से ${n}`,

  seeIt: "सड़क पर देखिए",
  usedUp: "लाइव आवाज़ ख़त्म हो गई है। रिकॉर्डिंग अब भी चलती हैं।",
  resting: (at) => `लाइव आवाज़ ${at ? `${at} बजे तक` : "अभी"} आराम पर है। रिकॉर्डिंग अब भी चलती हैं।`,
  whyUsedUp: "लाइव आवाज़ के पैसे ख़त्म हो गए हैं।",
  whyYou: "आज की आपकी लाइव आवाज़ पूरी हो गई है।",
  whyStreet: "लाइव आवाज़ के आज के पैसे ख़त्म हो गए हैं।",
  whyClosed: "लाइव आवाज़ अभी बंद है।",
  backAt: (why, at) => `${why} यह ${at} बजे लौटेगी।`,

  heard: { fact: "सड़क ने सुना", alone: "सिर्फ़ यह शब्द सुनने पर लगा", sounded: "ऐसा सुनाई दिया" },
  heardBy: (driver) => `${driver} ने सुना `,
  wrote: "मशीन ने लिखा",
  machine: "मशीन",
  street: "सड़क",
  aloneShort: "अलग से",
  somethingElse: "कुछ और",

  computerSays: "यह कंप्यूटर की आवाज़ है।",
  silent: "यह रिकॉर्डिंग है, बिना आवाज़ के।",
  resultOfRecording: "कंप्यूटर की आवाज़, और उस पर कान का जवाब।",
  nowYou: "यह रिकॉर्डिंग थी। अब आप बोलिए।",
  stillPlay: "रिकॉर्डिंग अब भी चलती हैं।",
  isRecording: "यह रिकॉर्डिंग है।",

  sayOnceMore: (w) => `${w.roman} एक बार और बोलिए`,
  tapTwo: "छूकर दोनों शब्द सुनिए",
  tapOne: "छूकर शब्द सुनिए",
  toBeSure: (alone, heard, meant) => `${alone ? "सिर्फ़ यह शब्द सुनने पर" : "यह"} ${heard.roman} जैसा लगा, यानी ${heard.en}। पक्का करने के लिए ${meant.roman} एक बार और बोलिए।`,
  understood: (driver, to, newcomer, fair) => `${driver} आपकी बात समझ गया। अब ${to} का किराया: नए लोगों से ₹${newcomer} तक माँगते हैं, और ₹${fair} सही दाम है।`,
  say: (w) => `"${w.roman}" बोलिए`,

  denied: "माइक बंद है। दो में से कोई बटन दबाइए: रिकॉर्डिंग बोलकर सुनाएगी।",
  nomic: "यहाँ माइक नहीं है। दो में से कोई बटन दबाइए: रिकॉर्डिंग बोलकर सुनाएगी।",
  micbusy: "माइक किसी और ऐप के पास है। दो में से कोई बटन दबाइए: रिकॉर्डिंग बोलकर सुनाएगी।",
  unsupported: "यह ब्राउज़र माइक नहीं देता। दो में से कोई बटन दबाइए: रिकॉर्डिंग बोलकर सुनाएगी।",
  cannotNow: "मैं अभी आपकी आवाज़ नहीं जाँच सकता।",
  openMic: "माइक चालू कीजिए।",
  sayWord: (w) => `अब "${w.roman}" बोलिए।`,
  sayLine: "अब यह लाइन बोलिए।",
  nothing: "कुछ सुनाई नहीं दिया। फ़ोन के पास आकर एक बार और बोलिए।",
  listens: "सड़क हर शब्द सुन रही है।",
  slow: "अभी सुन रहे हैं। नेटवर्क धीमा हो तो थोड़ा ज़्यादा समय लगता है।",
  badSound: "वह रिकॉर्डिंग काम नहीं आई। एक बार और बोलिए।",
  offline: "इंटरनेट नहीं है।",
  tooLong: "कान ने बहुत देर लगा दी।",
  busy: "अभी बहुत लोग बोल रहे हैं। कुछ सेकंड रुकिए।",
  noAnswer: "कान ने जवाब नहीं दिया।",
  couldNot: "आपकी आवाज़ की जाँच नहीं हो पाई।",
  stillHere: (why) => `${why} आपकी रिकॉर्डिंग अब भी यहीं है, दोबारा बोलने की ज़रूरत नहीं।`,

  checked: (twice, rupees) => `आपकी अपनी आवाज़, ${twice ? "दो बार सुनी गई" : "अभी जाँची गई"}।${rupees && ` Sarvam पर लगभग ₹${rupees} लगे।`}`,
  checkedNow: "आपकी अपनी आवाज़, अभी जाँची गई।",
  otherLine: (language) => `यह वह लाइन नहीं थी। इसे ${language} में बोलिए: छोटे अक्षर दिखाते हैं कि कैसे।`,
  noWords: "कोई शब्द सुनाई नहीं दिया। फ़ोन के पास आकर एक बार और बोलिए।",
  otherWordAsk: (meant, heard) => `सिर्फ़ वह शब्द सुनने पर "${meant}" की जगह "${heard}" जैसा लगा। पक्का करने के लिए लाइन एक बार और बोलिए।`,
  otherWord: (meant, heard) => `"${meant}" की जगह "${heard}" जैसा सुनाई दिया। लाइन एक बार और बोलिए।`,
  cannotTell: (w, why) => `पता नहीं चला कि वह "${w.roman}" था या नहीं। ${why || "इसे गलती नहीं गिना जाएगा।"}`,
  notSure: (why) => `पक्का नहीं है। ${why} लाइन एक बार और बोलिए।`,
  notSureOf: (w) => `"${w.roman}" पक्का सुनाई नहीं दिया। एक बार और बोलिए, थोड़ा धीरे।`,
  disagree: (meant, all, near, meantRoman, heardRoman) => `${all} बार सुना: ${meant} बार ${meantRoman} लिखा, ${near} बार ${heardRoman}।`,

  ownVoice: "मेरी आवाज़",
  computerVoice: "कंप्यूटर की आवाज़",
  clipReady: "आपकी क्लिप तैयार है",
  pictureReady: "आपकी तस्वीर तैयार है",
  clipCue: (video) => `${video ? "आवाज़ के लिए क्लिप को छुइए। " : ""}यह इसी डिवाइस पर बनी है, कुछ भी अपलोड नहीं होता।`,
  shareText: (wrote, who, heard) => `मशीन ने लिखा: ${wrote}। ${who}: ${heard}।`,
  forgives: "मशीन गलती माफ़ कर देती है।",
  doesNot: "सड़क नहीं।",

  round: (n, all) => `${all} में से जोड़ी ${n}`,
  rightWord: "सही शब्द।",
  unsure: "पक्का नहीं। वह लाइन एक बार और बुलवाता है।",
  soundedLike: (word) => `${word} जैसा सुनाई दिया।`,
  verdict(yes, second, word, unsure) {
    const which = `${second ? "दूसरी" : "पहली"} वाली`;
    if (unsure) return `${yes ? "हाँ" : "नहीं"}, ${which} में "${word}" है। यहाँ कान को भी कुछ अजीब लगा, पर हर बार एक जैसा नहीं सुना। इसलिए वह किसी को गलत नहीं कहता।`;
    return yes ? `हाँ, ${which} में "${word}" है। आपने पकड़ लिया। मशीन ने नहीं।` : `गलत वाली ${second ? "दूसरी" : "पहली"} थी: उसमें "${word}" है। मशीन से भी छूट गई।`;
  },
  nextPair: "अगली जोड़ी",
  playAgain: (found, all) => `${all} में से ${found} पकड़ीं। फिर से खेलिए`,

  own: {
    english: "अंग्रेज़ी",
    start: "माइक दबाइए और अपनी बात बोलिए।",
    listening: "मैं सुन रहा हूँ। बोल चुके हों तो फिर से दबाइए।",
    finding: (language) => `आपकी लाइन ${language} में बन रही है।`,
    youSay: "आप कहते हैं",
    youSaid: (language) => (language ? `आपने ${language} में कहा` : "आपने कहा"),
    youGet: (language) => `${language} में मिलता है`,
    sayThis: (language) => `${language} में यह बोलिए`,
    micWish: "जो कहना है, अपनी भाषा में बोलिए",
    micLine: "यह लाइन अपनी आवाज़ में बोलिए",
    micStop: "मैं बोल चुका",
    again: "फिर से बोलिए",
    nowYou: "अब आप बोलिए। माइक दबाइए।",
    noSound: "आवाज़ नहीं आई। छोटे अक्षर दिखाते हैं कि कैसे बोलना है।",
    checking: "कान हर शब्द सुन रहा है।",
    notUnderstood: "यह समझ नहीं आया। दूसरे शब्दों में एक बार और बोलिए।",
    noLine: "आपकी लाइन नहीं मिल पाई।",
    exampleStill: "उदाहरण अब भी सुन सकते हैं।",
    lineStill: "अपनी लाइन अब भी सुन सकते हैं।",
    trouble: {
      denied: "माइक बंद है। ब्राउज़र में उसे चालू कीजिए, या कोई रिकॉर्डिंग दीजिए।",
      nomic: "यहाँ माइक नहीं है। अपनी आवाज़ की रिकॉर्डिंग दीजिए।",
      micbusy: "माइक किसी और ऐप के पास है। उसे बंद कीजिए, या कोई रिकॉर्डिंग दीजिए।",
      unsupported: "यह ब्राउज़र माइक नहीं देता। अपनी आवाज़ की रिकॉर्डिंग दीजिए।",
    },
    badFile: "वह फ़ाइल नहीं खुली। कुछ सेकंड की आवाज़ वाली फ़ाइल दीजिए।",
    fileCut: (seconds) => `पहले ${seconds} सेकंड ही सुने गए।`,
    tile: { ok: () => "साफ़", slip: (heard) => `सुना ${heard}`, ask: (heard) => `${heard} जैसा`, unsure: () => "पक्का नहीं", missing: () => "सुनाई नहीं दिया" },
    allClear: "हर शब्द साफ़ था।",
    allClearCue: "फिर से बोलिए, या कोई और बात बोलिए।",
    heard: (heard, meaning) => `सड़क ने सुना ${heard}${meaning && `, यानी ${meaning}`}।`,
    heardCue: (meant, tip) => `कहना था ${meant}। ${tip}`,
    sounded: (meant, heard, meaning) => `${meant} ऐसा लगा: ${heard}${meaning && `, यानी ${meaning}`}।`,
    soundedCue: (tip) => `${tip} फिर लाइन दोबारा बोलिए।`,
    askCue: (meant) => `पक्का करने के लिए सिर्फ़ ${meant} एक बार और बोलिए।`,
    missing: (meant) => `${meant} सुनाई नहीं दिया।`,
    unsure: (meant) => `${meant} पक्का सुनाई नहीं दिया।`,
    againCue: "इसे गलती नहीं गिना जाएगा। लाइन फिर से बोलिए, थोड़ा धीरे।",
  },
};

export const PAGE = document.documentElement.lang === "hi" ? "hi" : "en";
export const words = PAGE === "hi" ? hi : en;

export type Line = Omit<(typeof allLines)[number], "lang"> & { lang: Lang };
export type Pair = (typeof allPairs)[number];
type HindiLine = (typeof hindi.lines)["village"];
type HindiPair = (typeof hindi.pairs)["ox"];

/** The lines, with their meanings, tips and answers in the language of the page. The build looks if each one has its Hindi. */
export const lines: readonly Line[] = PAGE === "en" ? (allLines as Line[]) : (allLines as Line[]).map((l) => {
  const h = (hindi.lines as Record<string, HindiLine>)[l.id]!;
  return {
    ...l, driver: h.driver, ride: { ...l.ride, to: h.to }, en: h.en, tip: h.tip,
    meant: { ...l.meant, en: h.meant }, heard: { ...l.heard, en: h.heard },
    reply: l.reply && { ...l.reply, en: h.reply }, yes: { ...l.yes, en: h.yes },
  };
});
export const pairs: readonly Pair[] = PAGE === "en" ? allPairs : allPairs.map((p) => {
  const h = (hindi.pairs as Record<string, HindiPair>)[p.id]!;
  return { ...p, en: h.en, meant: { ...p.meant, en: h.meant }, heard: { ...p.heard, en: h.heard } };
});
