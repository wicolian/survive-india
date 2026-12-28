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

  // The two menus at the top.
  speaks: "What do you speak?",
  whichCity: "Which city?",

  // The lines of an own talk that wait today, as "lines.one" and "lines.due" of the app.
  due: (n: number) => (n === 1 ? "1 line to say again" : `${n} lines to say again`),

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
  wrote: "Speech to text wrote",
  machine: "Speech to text",
  street: "The street",
  aloneShort: "Alone, heard",
  somethingElse: "something else",

  // A recording.
  exampleSlip: "Computer voice with one wrong word",
  computerSays: "Recorded computer voice",
  resultOfRecording: "Computer voice and recorded result.",

  // The result.
  contrast: (meant: string, driver: string, heard: string) => `You wanted “${meant}”.\n${driver} heard “${heard}”.`,
  /** The title of a recording. Its first words say whose voice it was: nobody may take it for their own result. */
  example: (driver: string, heard: string) => `Example, not your voice.\n${driver ? `${driver} heard` : "It sounded like"} “${heard}”.`,
  transcript: (word: string) => `Speech to text still wrote “${word}”.`,
  clear: (driver: string, word: string) => `That was right.\n${driver} heard “${word}”.`,
  // The dare after a right line: the other word, on purpose.
  dareAsk: "Say it wrong on purpose.",
  dareHow: (tip: string, word: string) => `${tip.charAt(0).toUpperCase()}${tip.slice(1)}: ${word}`,
  dareEvidence: (word: string, driver: string, heard: string) => `Speech to text wrote “${word}”.\n${driver} heard “${heard}”.`,
  dared: (proof: string, heard: string) => `You did it.\n${proof} “${heard}”.`,
  drove: (driver: string) => `${driver} heard`,
  /** Under the two words on the street. `how` is what the recorded voice did with the sound. */
  sameLine: (how: string) => [`The same line ${how}.`, "Recorded, computer voice."],
  /** On the way to the ride. `below`: a clear first ride gets there, and the first price does not (crates/engine/tests/dare.rs). */
  rideDare: (driver: string, below: number) => `Can you get ${driver} below ₹${below}?`,
  held: (driver: string, word: string) => `${driver} still heard “${word}”.`,
  dareListens: (hits: number, all: number, word: string) => `${hits} of ${all} listens wrote “${word}”.`,
  dareUnsure: "I could not tell that time.",
  recordedSlip: "Here is the slip, recorded.",
  tapMic: "Tap and say it",
  tryAgain: "Try again",
  nowYou: "Now you",
  another: "Another line",
  back: "Back to the line",
  tentative: (word: string) => `It sounded like “${word}”.`,
  replyVoice: "The driver uses a computer voice.",
  toBeSure: (alone: boolean, heard: Word, meant: Word) => `${alone ? "Alone, this" : "This"} sounded like ${heard.roman}, ${heard.en}. Say ${meant.roman} once more to be sure.`,
  say: (w: Word) => `Say "${w.roman}"`,

  // The mic.
  denied: "Allow the mic in your browser settings, or tap Hear it.",
  nomic: "No mic found. You can still tap Hear it.",
  micbusy: "Close other apps that use the mic and try again.",
  unsupported: "This browser cannot record. You can still tap Hear it.",
  cannotNow: "I cannot check your voice now.",
  openMic: "Opening the mic…",
  sayWord: (w: Word) => `Now say "${w.roman}".`,
  sayLine: "Listening. Tap to stop.",
  nothing: "I heard nothing. Come closer and say it once more.",
  listens: "Checking your words…",
  slow: "Still listening. A slow network takes a little longer.",
  badSound: "I could not use that recording. Say it once more.",
  offline: "There is no internet.",
  tooLong: "The ear took too long.",
  busy: "Too many people speak now. Wait a few seconds.",
  noAnswer: "The ear did not answer.",
  couldNot: "I could not check your voice.",
  stillHere: (why: string) => `${why} You can retry with the same recording.`,

  // The answer about the voice of the visitor.
  checked: (twice: boolean, rupees: string) => `${twice ? "We checked your voice twice" : "We checked your voice"}.${rupees && ` About ₹${rupees} at Sarvam.`}`,
  checkedNow: "Your own voice, checked just now.",
  otherLine: (language: string) => `That was not this line. Say it in ${language}: the small letters show how.`,
  noWords: "I heard no words. Come closer and say it once more.",
  otherWordAsk: (meant: string, heard: string) => `Alone, "${meant}" sounded like "${heard}". Say the line once more to be sure.`,
  otherWord: (meant: string, heard: string) => `"${meant}" sounded like "${heard}". Say the line once more.`,
  cannotTell: (w: Word) => `I cannot tell if that was "${w.roman}". It does not count as a slip.`,
  notSure: "Not sure. Say it once more.",
  split: (a: string, b: string) => `“${a}” or “${b}”? Try again slowly.`,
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
  round: (n: number, all: number, language: string) => `Pair ${n} of ${all}, in ${language}`,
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
    listening: "I am listening. Tap again when you are done.",
    finding: (language: string) => `Finding your line in ${language}.`,
    youSaid: (language: string) => (language ? `You said, in ${language}` : "You said"),
    sayThis: (language: string) => `Say this in ${language}`,
    back: (line: string) => `Translated back: ${line}`,
    micWish: "Say what you need, in a language you know",
    micLine: "Say this line with your own voice",
    micStop: "I am done",
    save: "Save this line",
    saved: "Saved",
    tomorrow: "Saved. It comes back tomorrow.",
    notSaved: "This browser did not save the line.",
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
    more: "more", less: "less",
    saidWord: (word: string, meaning: string) => `You said ${word}, ${meaning}.`,
    needWord: (word: string, meaning: string) => `The line needs ${word}, ${meaning}.`,
    allClear: (n: number) => (n === 1 ? "I heard the word." : `I heard all ${n} words.`),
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

  speaks: "आपकी भाषा?",
  whichCity: "कौन सा शहर?",

  due: (n) => (n === 1 ? "1 लाइन फिर से बोलनी है" : `${n} लाइनें फिर से बोलनी हैं`),

  seeIt: "सड़क पर देखिए",
  usedUp: "लाइव आवाज़ ख़त्म हो गई है। रिकॉर्डिंग अब भी चलती हैं।",
  resting: (at) => `लाइव आवाज़ ${at ? `${at} बजे तक` : "अभी"} आराम पर है। रिकॉर्डिंग अब भी चलती हैं।`,
  whyUsedUp: "लाइव आवाज़ के पैसे ख़त्म हो गए हैं।",
  whyYou: "आज की आपकी लाइव आवाज़ पूरी हो गई है।",
  whyStreet: "लाइव आवाज़ के आज के पैसे ख़त्म हो गए हैं।",
  whyClosed: "लाइव आवाज़ अभी बंद है।",
  backAt: (why, at) => `${why} यह ${at} बजे लौटेगी।`,

  heard: { fact: "सड़क ने सुना", alone: "सिर्फ़ यह शब्द सुनने पर लगा", sounded: "ऐसा सुनाई दिया" },
  wrote: "मशीन ने लिखा",
  machine: "मशीन",
  street: "सड़क",
  aloneShort: "अलग से",
  somethingElse: "कुछ और",

  exampleSlip: "कंप्यूटर की आवाज़ में एक शब्द गलत है",
  computerSays: "कंप्यूटर की रिकॉर्ड की हुई आवाज़",
  resultOfRecording: "कंप्यूटर की आवाज़ और पहले से दर्ज नतीजा।",

  contrast: (meant, driver, heard) => `आप कहना चाहते थे “${meant}”।\n${driver} ने सुना “${heard}”।`,
  example: (driver, heard) => `उदाहरण, आपकी आवाज़ नहीं।\n${driver ? `${driver} ने सुना “${heard}”` : `“${heard}” जैसा सुनाई दिया`}।`,
  transcript: (word) => `मशीन ने फिर भी “${word}” ही लिखा।`,
  clear: (driver, word) => `बिल्कुल सही।\n${driver} ने सुना “${word}”।`,
  dareAsk: "जानबूझकर गलत बोलिए।",
  dareHow: (tip, word) => `${tip}: ${word}`,
  dareEvidence: (word, driver, heard) => `मशीन ने लिखा “${word}”।\n${driver} ने सुना “${heard}”।`,
  dared: (proof, heard) => `कर दिखाया!\n${proof} “${heard}”।`,
  drove: (driver) => `${driver} ने सुना`,
  sameLine: (how) => [`यही लाइन, ${how}।`, "रिकॉर्ड की हुई, कंप्यूटर की आवाज़।"],
  rideDare: (driver, below) => `${driver} को ₹${below} से नीचे ला सकते हैं?`,
  held: (driver, word) => `${driver} ने फिर भी “${word}” ही सुना।`,
  dareListens: (hits, all, word) => `${all} में से ${hits} बार “${word}” लिखा गया।`,
  dareUnsure: "इस बार पता नहीं चला।",
  recordedSlip: "अब रिकॉर्ड की हुई गलती सुनिए।",
  tapMic: "दबाइए और बोलिए",
  tryAgain: "फिर कोशिश कीजिए",
  nowYou: "अब आपकी बारी",
  another: "दूसरी लाइन",
  back: "लाइन पर वापस",
  tentative: (word) => `“${word}” जैसा सुनाई दिया।`,
  replyVoice: "ड्राइवर की आवाज़ कंप्यूटर की है।",
  toBeSure: (alone, heard, meant) => `${alone ? "सिर्फ़ यह शब्द सुनने पर" : "यह"} ${heard.roman} जैसा लगा, यानी ${heard.en}। पक्का करने के लिए ${meant.roman} एक बार और बोलिए।`,
  say: (w) => `"${w.roman}" बोलिए`,

  denied: 'ब्राउज़र की सेटिंग में माइक की अनुमति दीजिए, या "सुनिए" दबाइए।',
  nomic: 'माइक नहीं मिला। "सुनिए" दबा सकते हैं।',
  micbusy: "माइक इस्तेमाल करने वाले दूसरे ऐप बंद करके फिर कोशिश कीजिए।",
  unsupported: 'इस ब्राउज़र में रिकॉर्ड नहीं कर सकते। "सुनिए" दबा सकते हैं।',
  cannotNow: "मैं अभी आपकी आवाज़ नहीं जाँच सकता।",
  openMic: "माइक खुल रहा है…",
  sayWord: (w) => `अब "${w.roman}" बोलिए।`,
  sayLine: "सुन रहा हूँ। रोकने के लिए दबाइए।",
  nothing: "कुछ सुनाई नहीं दिया। फ़ोन के पास आकर एक बार और बोलिए।",
  listens: "शब्द जाँच रहे हैं…",
  slow: "अभी सुन रहे हैं। नेटवर्क धीमा हो तो थोड़ा ज़्यादा समय लगता है।",
  badSound: "वह रिकॉर्डिंग काम नहीं आई। एक बार और बोलिए।",
  offline: "इंटरनेट नहीं है।",
  tooLong: "कान ने बहुत देर लगा दी।",
  busy: "अभी बहुत लोग बोल रहे हैं। कुछ सेकंड रुकिए।",
  noAnswer: "कान ने जवाब नहीं दिया।",
  couldNot: "आपकी आवाज़ की जाँच नहीं हो पाई।",
  stillHere: (why) => `${why} इसी रिकॉर्डिंग से फिर कोशिश कर सकते हैं।`,

  checked: (twice, rupees) => `आपकी अपनी आवाज़, ${twice ? "दो बार सुनी गई" : "अभी जाँची गई"}।${rupees && ` Sarvam पर लगभग ₹${rupees} लगे।`}`,
  checkedNow: "आपकी अपनी आवाज़, अभी जाँची गई।",
  otherLine: (language) => `यह वह लाइन नहीं थी। इसे ${language} में बोलिए: छोटे अक्षर दिखाते हैं कि कैसे।`,
  noWords: "कोई शब्द सुनाई नहीं दिया। फ़ोन के पास आकर एक बार और बोलिए।",
  otherWordAsk: (meant, heard) => `सिर्फ़ वह शब्द सुनने पर "${meant}" की जगह "${heard}" जैसा लगा। पक्का करने के लिए लाइन एक बार और बोलिए।`,
  otherWord: (meant, heard) => `"${meant}" की जगह "${heard}" जैसा सुनाई दिया। लाइन एक बार और बोलिए।`,
  cannotTell: (w) => `पता नहीं चला कि वह "${w.roman}" था या नहीं। इसे गलती नहीं गिना जाएगा।`,
  notSure: "पक्का नहीं है। एक बार और बोलिए।",
  split: (a, b) => `“${a}” या “${b}”? फिर धीरे बोलिए।`,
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

  round: (n, all, language) => `${all} में से जोड़ी ${n}, ${language} में`,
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
    listening: "मैं सुन रहा हूँ। बोल चुके हों तो फिर से दबाइए।",
    finding: (language) => `आपकी लाइन ${language} में बन रही है।`,
    youSaid: (language) => (language ? `आपने ${language} में कहा` : "आपने कहा"),
    sayThis: (language) => `${language} में यह बोलिए`,
    back: (line) => `वापस अनुवाद: ${line}`,
    micWish: "जो कहना है, अपनी भाषा में बोलिए",
    micLine: "यह लाइन अपनी आवाज़ में बोलिए",
    micStop: "मैं बोल चुका",
    save: "यह लाइन सेव कीजिए",
    saved: "सेव हो गई",
    tomorrow: "सेव हो गई। यह कल फिर आएगी।",
    notSaved: "इस ब्राउज़र ने लाइन सेव नहीं की।",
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
    more: "ज़्यादा", less: "कम",
    saidWord: (word, meaning) => `आपने ${word} कहा, यानी ${meaning}।`,
    needWord: (word, meaning) => `यहाँ ${word} चाहिए, यानी ${meaning}।`,
    allClear: (n) => (n === 1 ? "मैंने शब्द सुना।" : `मैंने सभी ${n} शब्द सुने।`),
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
    ...l, ask: h.ask, driver: h.driver, ride: { ...l.ride, to: h.to }, en: h.en, sound: { ...l.sound, tip: h.sound }, dare: h.dare, how: h.how,
    meant: { ...l.meant, en: h.meant }, heard: { ...l.heard, en: h.heard },
    reply: l.reply && { ...l.reply, en: h.reply }, yes: { ...l.yes, en: h.yes },
  };
});
export const pairs: readonly Pair[] = PAGE === "en" ? allPairs : allPairs.map((p) => {
  const h = (hindi.pairs as Record<string, HindiPair>)[p.id]!;
  return { ...p, en: h.en, meant: { ...p.meant, en: h.meant }, heard: { ...p.heard, en: h.heard } };
});
