import type { OwnPlace } from "../contract";

/** What the picture can show. The server knows the four of OwnPlace. A bus and a quiet room are only here. */
export type Scene = OwnPlace | "bus" | "room";

/** Stems, in every language of the page: the role and the goal come in that language. NFC on both sides, and no joiners. */
const plain = (s: string) => s.normalize("NFC").replace(/[\u200c\u200d]/g, "");
const any = (...stems: string[]) => new RegExp(plain(stems.join("|")), "iu");
/** A stem that begins a word: "bus" is not in "सबसे". */
const start = (...stems: string[]) => new RegExp(`(?:^|[^\\p{L}\\p{M}])(?:${plain(stems.join("|"))})`, "iu");

const MARKET = any(
  "market|vegetable|fruit|tomato|onion|potato",
  "बाज\u093c?ार|सब्ज|फलवाल|फल वि|भाजी|फळ|मंडई|टमाटर|टोमॅटो|प्याज|कांद",
  "ಮಾರುಕಟ್ಟೆ|ತರಕಾರಿ|ಹಣ್ಣು|ಟೊಮೆಟೊ|ಟೊಮ್ಯಾಟೊ|ಈರುಳ್ಳಿ",
  "சந்தை|காய்கறி|பழக்|பழம்|தக்காளி|வெங்காய",
  "మార్కెట్|కూరగాయ|పండ్ల|టమాట|టమోటా|ఉల్లిపాయ",
  "ചന്ത|മാർക്കറ്റ|പച്ചക്കറി|പഴക്കച്ച|പഴങ്ങ|തക്കാളി|ഉള്ളി",
  "বাজার|সবজি|ফলওয়াল|ফল বি|টমেটো|পেঁয়াজ",
  "બજાર|શાક|ફળ|ટામેટ|ડુંગળી",
  "ਬਾਜ\u0a3c?ਾਰ|ਮੰਡੀ|ਸਬਜ|ਫਲ|ਟਮਾਟਰ|ਪਿਆਜ",
  "ବଜାର|ପରିବା|ଫଳ|ଟମାଟ|ପିଆଜ",
);

const CONDUCTOR = any(
  "\\bconductor", "कंडक्ट|कन्डक्ट|कण्डक्ट|परिचालक", "ಕಂಡಕ್ಟ|ನಿರ್ವಾಹಕ", "கண்டக்ட|நடத்துன|நடத்துந", "కండక్ట", "കണ്ടക്ട|കണ്ടക്റ്റ",
  "কন্ডাক্ট|কন্ডাকট|কনডাক্ট", "કંડક્ટ|કન્ડક્ટ", "ਕੰਡਕਟ", "କଣ୍ଡକ୍ଟ|କଣ୍ଡକଟ",
);
const BUS = start("bus(?:es)?(?![a-z])", "बस(?![\\p{L}\\p{M}])", "ಬಸ್", "பஸ்|பேருந்து", "బస్", "ബസ", "বাস(?![\\p{L}\\p{M}])", "બસ(?![\\p{L}\\p{M}])", "ਬੱਸ|ਬਸ(?![\\p{L}\\p{M}])", "ବସ୍?(?![\\p{L}\\p{M}])");

/** They stand behind a counter: clerk, reception, cashier, tickets, pharmacy, tailor. */
const COUNTER = any(
  "\\bclerk|reception|cashier|\\bticket|pharmac|chemist|\\btailor",
  "क्लर्क|लिपिक|रिसेप्शन|कैशियर|कॅशियर|टिकट|तिकीट|फार्म|फ़ार्म|केमिस्ट|दर्ज\u093c?ी|शिंपी|टेलर",
  "ಕ್ಲರ್ಕ್|ಗುಮಾಸ್ತ|ರಿಸೆಪ್ಷ|ಕ್ಯಾಷಿಯರ್|ಟಿಕೆಟ್|ಫಾರ್ಮ|ಔಷಧ|ದರ್ಜಿ|ಟೈಲರ್|ಟೇಲರ್",
  "கிளார்க்|எழுத்தர்|வரவேற்பாள|காசாளர்|டிக்கெட்|மருந்தாளுந|மருந்தாளர்|தையல்|டெய்லர்",
  "క్లర్క్|గుమాస్తా|రిసెప్షన|క్యాషియర్|టికెట్|టిక్కెట్|ఫార్మ|దర్జీ|టైలర్|టేలర్",
  "ക്ലർക്ക്|ക്ലാർക്ക്|ഗുമസ്ത|റിസപ്ഷ|കാഷ്യ|ടിക്കറ്റ|ഫാർമ|തയ്യൽ|ടെയ്ലർ",
  "ক্লার্ক|কেরানি|রিসেপশ|ক্যাশিয়ার|টিকিট|ফার্ম|দর্জি|দরজি|টেইলর",
  "ક્લાર્ક|કારકુન|રિસેપ્શ|કેશિયર|ટિકિટ|ફાર્મ|દરજી|ટેલર",
  "ਕਲਰਕ|ਰਿਸੈਪਸ਼ਨ|ਕੈਸ਼ੀਅਰ|ਟਿਕਟ|ਫਾਰਮ|ਦਰਜ\u0a3c?ੀ|ਟੇਲਰ",
  "କ୍ଲର୍କ|କିରାଣୀ|ରିସେପ୍ସନ|କ୍ୟାସିଅର|ଟିକେଟ|ଟିକଟ|ଫାର୍ମ|ଦରଜୀ|ଦର୍ଜି|ଟେଲର",
);

/** No front door, no counter and no auto: people of an office, and the one who repairs autos. */
const ROOM = any(
  "\\bboss|manager|supervisor|colleague|mechanic",
  "बॉस|मैनेजर|मॅनेजर|प्रबंधक|सहकर्मी|सहकारी|मैकेनिक|मेकॅनिक|मिस्त्री",
  "ಬಾಸ್|ಮ್ಯಾನೇಜರ್|ಮೇಲಧಿಕಾರಿ|ಸಹೋದ್ಯೋಗಿ|ಮೆಕ್ಯಾನಿಕ್",
  "பாஸ்|மேலாளர்|மேனேஜர்|மேலதிகாரி|மெக்கானிக்",
  "బాస్|మేనేజర్|సహోద్యోగి|మెకానిక్",
  "ബോസ|മാനേജ|മേലധികാരി|സഹപ്രവർത്തക|മെക്കാനിക്",
  "(?:^|[^\\p{L}\\p{M}])বস(?![\\p{L}\\p{M}])|ম্যানেজার|সহকর্মী|মেকানিক|মিস্ত্রি",
  "બોસ|મેનેજર|સહકર્મી|મિકેનિક|મેકેનિક",
  "ਬੌਸ|ਬਾਸ(?![\\p{L}\\p{M}])|ਮੈਨੇਜਰ|ਸਹਿਕਰਮੀ|ਮਕੈਨਿਕ",
  // In Odia a boss alone is written like a bus.
  "^ବସ୍?$|ମ୍ୟାନେଜର|ସହକର୍ମୀ|ମେକାନିକ",
);

const AUTO = any(
  "\\bauto|\\btaxi|\\bcab(?![a-z])|\\bcabb|rickshaw", "ऑटो|ओटो|टैक्सी|टॅक्सी|कैब|कॅब|रिक्श|रिक्ष", "ಆಟೋ|ಆಟೊ|ಟ್ಯಾಕ್ಸಿ|ಟಾಕ್ಸಿ|ಕ್ಯಾಬ್|ರಿಕ್ಷಾ", "ஆட்டோ|டாக்ஸி|டாக்சி|டேக்ஸி|டேக்சி|ரிக்ஷா",
  "ఆటో|టాక్సీ|ట్యాక్సీ|టాక్సి|ట్యాక్సి|క్యాబ్|రిక్షా", "ഓട്ടോ|ടാക്സി|ക്യാബ|റിക്ഷ", "অটো|ট্যাক্সি|ক্যাব|রিকশা|রিক্সা", "ઑટો|ઓટો|ટેક્સી|કેબ|રિક્ષા",
  "ਆਟੋ|ਟੈਕਸੀ|ਕੈਬ|ਰਿਕਸ਼ਾ", "ଅଟୋ|ଟ୍ୟାକ୍ସି|ଟାକ୍ସି|କ୍ୟାବ|ରିକ୍ସା|ରିକ୍ଶା",
);
/** "Driver" and no more. A driver of something else has a word before it. */
const DRIVER = new RegExp(
  `^(?:${plain("driver|ड्राइवर|ड्राईवर|ड्रायव्हर|चालक|ಡ್ರೈವ|ಚಾಲಕ|டிரைவர்|ஓட்டுநர்|ஓட்டுனர்|డ్రైవ|డ్రయివ|ഡ്രൈവ|ড্রাইভার|চালক|ડ્રાઇવર|ડ્રાઈવર|ચાલક|ਡਰਾਈਵਰ|ਡਰਾਇਵਰ|ଡ୍ରାଇଭର|ଚାଳକ")})[\\p{L}\\p{M}]*$`,
  "iu",
);

/** The model says "ride" for a bus conductor too, so the words of the role come first. An auto is only there for a driver of an auto or
 *  a taxi. A driver with no more words is one, when the goal is not about a bus. */
export function sceneOf({ place = "home", role = "", goal = "" }: { place?: OwnPlace | undefined; role?: string | undefined; goal?: string | undefined }): Scene {
  const who = plain(role).trim();
  if (CONDUCTOR.test(who)) return "bus";
  if (COUNTER.test(who)) return "counter";
  if (ROOM.test(who)) return "room";
  if (AUTO.test(who)) return "ride";
  if (BUS.test(who)) return "bus";
  if (place !== "ride") return place;
  return DRIVER.test(who) && !BUS.test(plain(goal)) ? "ride" : "room";
}

/** The server knows only "counter". Their role and the goal tell when it is about fruit and vegetables. */
export const isMarket = ({ role = "", goal = "" }: { role?: string; goal?: string }) => MARKET.test(plain(`${role} ${goal}`));
