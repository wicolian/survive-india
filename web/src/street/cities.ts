// One corner, many cities. A city is only this table: the parts of the street read it and build themselves.
// The words on the signs were written by a model. No native speaker has checked them yet.
import type { MoodValues } from "./materials";

export type Script = "knda" | "taml" | "telu" | "deva" | "beng" | "mlym" | "gujr" | "guru" | "orya";
export type Landmark = "metro" | "central" | "charminar" | "gate" | "bridge" | "gateway" | "nets" | "threegates" | "goldentemple" | "deula";

export interface Livery {
  kind: "auto" | "taxi" | "fruit" | "flowers";
  /** Body below the line, body above it, the line, the thin line under it. */
  low: number; high: number; line: number; line2: number;
  hood: number; seam: number; seat: number;
  /** The painted board on the roof, and its letters. */
  board: [string, string, string];
}

export interface Person {
  skin: number; shirt: number; hair: number; tache: number;
  tacheSize?: number;
  glasses?: boolean;
  /** Cloth and checks of the towel. Leave out: no towel. */
  towel?: [number, number];
  /** A red mark between the brows. */
  mark?: boolean;
  /** Colour of a turban. He then wears a full beard too. */
  turban?: number;
  trousers?: number;
  /** Colours of her sari and of its border. She then has no moustache, and jasmine in her hair. */
  sari?: [number, number];
}

export interface City {
  id: string;
  script: Script;
  /** Where the player wants to go, in the script of the city and in Roman letters. */
  to: [string, string];
  /** Shop signs. far: grocer, tailor, bakery, food, phones, saris, cycles. near: fruit, medicine, coffee, sweets, cloth. */
  far: [string, string, string, string, string, string, string];
  near: [string, string, string, string, string];
  stall: string;
  board: string;
  side: string;
  plate: string;
  walls: number[];
  windows: "grille" | "louver" | "arch";
  gap: { wall: number; base: number; cap: number; style: "garden" | "crenel" | "rail"; flowers: number };
  tall: "palm" | "ashoka";
  /** Flowers in the round trees. Leave out: only leaves. */
  bloom?: number;
  canopy: [number, number];
  cart: number;
  landmark: Landmark;
  vehicle: Livery;
  driver: Person;
  /** Paint of the other autos (low, high), and of the bus (low, high). */
  autos: [number, number];
  bus: [number, number];
  cars: number[];
  /** The slips of this scene. Their pictures are built first. */
  heard: string[];
  /** What this city changes in the dusk sky. */
  dusk?: Partial<MoodValues>;
}

const KHAKI = 0xc2a05c, BLACK = 0x15100d;
const GREEN_YELLOW: Livery = { kind: "auto", low: 0x0b5d34, high: 0xf5b400, line: 0xfff1cf, line2: 0xb3261e, hood: 0xf7bd12, seam: 0xb87d00, seat: 0x7d1f1b, board: ["#0d5a35", "#063a22", "#ffd23f"] };
const CARS = [0xc8402c, 0xe8e8ea, 0x3a6ea8, 0x9aa0a6];

export const CITIES: Record<string, City> = {
  bengaluru: {
    id: "bengaluru", heard: ["tooth", "lizard", "rat", "cat", "lock", "rice", "stool"], script: "knda", to: ["ಮೆಜೆಸ್ಟಿಕ್", "MAJESTIC"],
    far: ["ಕಿರಾಣಿ ಅಂಗಡಿ", "ಟೈಲರ್", "ಬೆಂಗಳೂರು ಬೇಕರಿ", "ಉಪಾಹಾರ ದರ್ಶಿನಿ", "ಮೊಬೈಲ್ ರಿಪೇರಿ", "ಸೀರೆ ಅಂಗಡಿ", "ಸೈಕಲ್ ಶಾಪ್"],
    near: ["ಹಣ್ಣಿನ ಅಂಗಡಿ", "ಔಷಧಿ ಅಂಗಡಿ", "ಮೈಸೂರು ಕಾಫಿ", "ಜಯ ಸ್ವೀಟ್ಸ್", "ಹೊಸ ಮೈಸೂರು ಟೈಲರ್"],
    stall: "ಶ್ರೀ ಮಂಜುನಾಥ ಟೀ ಸ್ಟಾಲ್", board: "ನಮ್ಮ ಬೆಂಗಳೂರು", side: "ಕನ್ನಡ ಕಲಿಯಿರಿ", plate: "KA 00 AA 2026",
    walls: [0xd9a066, 0x7fb0a8, 0xe58f7b, 0x5f9a9a, 0x9b7fb8, 0xc9bfae, 0xb98a6a], windows: "grille",
    gap: { wall: 0xe9d3a6, base: 0x8a4a32, cap: 0xa7583a, style: "garden", flowers: 0xd8246e }, tall: "palm",
    canopy: [0xf4ead4, 0xd8452e], cart: 0x1c7f86, landmark: "metro", vehicle: GREEN_YELLOW,
    driver: { skin: 0xb57549, shirt: KHAKI, hair: BLACK, tache: 0x120d0a, mark: true, towel: [0xf0e6d6, 0xb41f24] },
    autos: [0x0b5d34, 0xf0b010], bus: [0x1f62c4, 0xf2f4f6], cars: CARS,
  },
  chennai: {
    id: "chennai", heard: ["tooth", "bandage", "bull", "cow", "leaf", "mountain", "tiger"], script: "taml", to: ["மெரினா", "MARINA"],
    far: ["மளிகை கடை", "தையல் கடை", "சென்னை பேக்கரி", "டிபன் சென்டர்", "மொபைல் கடை", "சேலை கடை", "சைக்கிள் கடை"],
    near: ["பழக்கடை", "மருந்து கடை", "பில்டர் காபி", "இனிப்பு கடை", "புதிய தையல் கடை"],
    stall: "அண்ணன் டீ கடை", board: "நம்ம சென்னை", side: "தமிழ் கற்போம்", plate: "TN 00 AA 2026",
    walls: [0x6fa7c4, 0xf0d9a0, 0xe59a5f, 0xf2ead8, 0x88b58a, 0xe7b7a0, 0x9bb8c9], windows: "grille",
    gap: { wall: 0xf3ead6, base: 0xb0463a, cap: 0xffffff, style: "rail", flowers: 0xf28a1e }, tall: "palm",
    canopy: [0xfaf3e0, 0x1f7fb0], cart: 0xc9452c, landmark: "central",
    vehicle: { kind: "auto", low: 0xf2ab00, high: 0xffc21a, line: 0x191512, line2: 0x191512, hood: 0x2a2724, seam: 0x0d0c0b, seat: 0x23508a, board: ["#1b3f8a", "#0d2456", "#ffe08a"] },
    driver: { skin: 0x9a5f3a, shirt: 0xb99a58, hair: BLACK, tache: 0x120d0a, tacheSize: 1.2, mark: true, towel: [0xfaf6ea, 0x2f7f4a] },
    autos: [0xf2ab00, 0xffc21a], bus: [0xc62f2f, 0xf6efe0], cars: CARS,
    dusk: { top: 0x123a63, mid: 0x5a78a0, low: 0xff9266, cloud: 0xffa088, hemiSky: 0x7fa0e0 },
  },
  hyderabad: {
    id: "hyderabad", heard: ["book", "car", "medicine", "peanut", "radio", "rice", "thread"], script: "telu", to: ["చార్మినార్", "CHARMINAR"],
    far: ["కిరాణా కొట్టు", "టైలర్", "హైదరాబాద్ బేకరీ", "బిర్యానీ హౌస్", "మొబైల్ రిపేర్", "చీరల షాపు", "సైకిల్ షాపు"],
    near: ["పండ్ల దుకాణం", "మందుల షాపు", "టిఫిన్ సెంటర్", "మిఠాయి దుకాణం", "కొత్త టైలర్"],
    stall: "ఇరానీ చాయ్", board: "మన హైదరాబాద్", side: "తెలుగు నేర్చుకోండి", plate: "TG 00 AA 2026",
    walls: [0xe3c08a, 0xc98f86, 0xf0dcb4, 0x86a89a, 0xd5a45e, 0xe8d8c0, 0xa7889a], windows: "arch",
    gap: { wall: 0xd9b98a, base: 0x8c6a4c, cap: 0xead2a4, style: "crenel", flowers: 0xe0482a }, tall: "palm", bloom: 0xe8482a,
    canopy: [0xf4ead4, 0x2f8f5b], cart: 0x7a3b22, landmark: "charminar",
    vehicle: { kind: "auto", low: 0xf0b000, high: 0xffc51f, line: 0x0e6b3c, line2: 0xfff1cf, hood: 0x1f2a24, seam: 0x0c120f, seat: 0x6a1f3a, board: ["#0f6b3e", "#063d23", "#fff0b0"] },
    driver: { skin: 0xa96c42, shirt: 0xb8a06a, hair: BLACK, tache: 0x120d0a, tacheSize: 0.8, towel: [0xeadfca, 0x2b4f9a] },
    autos: [0xf0b000, 0xffc51f], bus: [0xb8322a, 0xf2e2b8], cars: CARS,
    dusk: { top: 0x24204f, mid: 0x7a5488, low: 0xff9a40, sun: 0xffb860, cloud: 0xff9a5a, hemiSky: 0x8a80d8 },
  },
  delhi: {
    id: "delhi", heard: ["branch", "cat", "ghost", "leaf", "mirror", "peacock", "tiger"], script: "deva", to: ["करोल बाग", "KAROL BAGH"],
    far: ["किराना स्टोर", "टेलर", "दिल्ली बेकरी", "छोले भटूरे", "मोबाइल रिपेयर", "साड़ी सेंटर", "साइकिल की दुकान"],
    near: ["फलों की दुकान", "मेडिकल स्टोर", "पराठे वाली गली", "मिठाई की दुकान", "नया टेलर"],
    stall: "अदरक वाली चाय", board: "हमारी दिल्ली", side: "हिंदी सीखें", plate: "DL 00 AA 2026",
    walls: [0xc97a5a, 0xe8d2a8, 0xb5684c, 0xf0e2c6, 0x9aa58a, 0xd8a070, 0xc0ae98], windows: "arch",
    gap: { wall: 0xb4553c, base: 0x7e3626, cap: 0xd88a60, style: "crenel", flowers: 0xffa81e }, tall: "ashoka",
    canopy: [0xf7ead0, 0xe07a1e], cart: 0x2a5f8f, landmark: "gate",
    vehicle: { kind: "auto", low: 0x0f7a3f, high: 0x159a50, line: 0xffd21f, line2: 0xffd21f, hood: 0xffc814, seam: 0xc08a00, seat: 0x3a2a5a, board: ["#a51d1d", "#5e0d0d", "#fff0c0"] },
    driver: { skin: 0xc0845a, shirt: 0x8f9aa8, hair: BLACK, tache: 0x16100c, tacheSize: 1.35, towel: [0xb8402a, 0xf0c060] },
    autos: [0x0f7a3f, 0xffc814], bus: [0x1f8a4a, 0x8fd08a], cars: CARS,
    dusk: { top: 0x3a4470, mid: 0x9a7f90, low: 0xffa452, sun: 0xffc070, cloud: 0xffb888, fog: 0.018, hemiSky: 0x9a96cc },
  },
  kolkata: {
    id: "kolkata", heard: ["ash", "bamboo", "boat", "bowl", "fish", "net", "tree"], script: "beng", to: ["গড়িয়াহাট", "GARIAHAT"],
    far: ["মুদির দোকান", "দর্জির দোকান", "কলকাতা বেকারি", "ভাতের হোটেল", "মোবাইল সারাই", "শাড়ির দোকান", "সাইকেলের দোকান"],
    near: ["ফলের দোকান", "ওষুধের দোকান", "বইয়ের দোকান", "মিষ্টির দোকান", "নতুন দর্জি"],
    stall: "মাটির ভাঁড়ে চা", board: "আমাদের কলকাতা", side: "বাংলা শিখুন", plate: "WB 00 AA 2026",
    walls: [0xc4574a, 0xe2c48c, 0xb7665a, 0xd9b27a, 0x8fa8a0, 0xcf8a6a, 0xe5d6b8], windows: "louver",
    gap: { wall: 0xd9c8a6, base: 0x7a4436, cap: 0xe9dcc0, style: "rail", flowers: 0xffffff }, tall: "palm",
    canopy: [0xf4ead4, 0x1f5f9a], cart: 0x7d2f26, landmark: "bridge",
    vehicle: { kind: "taxi", low: 0xf7b500, high: 0xf7b500, line: 0x1c5fa8, line2: 0x1c5fa8, hood: 0xf7b500, seam: 0xb87d00, seat: 0x5a2f22, board: ["#fff3cf", "#ffdf94", "#a5161a"] },
    driver: { skin: 0xb47c54, shirt: 0xb9a57a, hair: 0x8e8a86, tache: 0x9a9590, tacheSize: 1.05, glasses: true, towel: [0xf6efe2, 0xc0242a] },
    autos: [0x0f7a3f, 0xffc814], bus: [0x2a62b4, 0xf2c94a], cars: [0xf7b500, 0xe8e8ea, 0xf7b500, 0x9aa0a6],
    dusk: { top: 0x173250, mid: 0x5f7088, low: 0xffae62, cloud: 0xe8a088, hemiSky: 0x86a0cc, fog: 0.016 },
  },
  mumbai: {
    id: "mumbai", heard: ["door", "flower", "horse", "smoke", "sugarcane", "tyre", "vine"], script: "deva", to: ["जुहू", "JUHU"],
    far: ["किराणा दुकान", "शिंपी", "मुंबई बेकरी", "वडा पाव", "मोबाइल दुरुस्ती", "साडी सेंटर", "सायकल दुकान"],
    near: ["फळांची दुकान", "औषधांची दुकान", "मिसळ पाव", "मिठाईचे दुकान", "नवा शिंपी"],
    stall: "कटिंग चहा", board: "आमची मुंबई", side: "मराठी शिका", plate: "MH 00 AA 2026",
    walls: [0xd7c4a0, 0x8fa9b8, 0xe0a77a, 0xc9b08a, 0xa9c0a8, 0xb98f8a, 0xe6dcc8], windows: "louver",
    gap: { wall: 0xcfc4b0, base: 0x6a6258, cap: 0xe6ddca, style: "rail", flowers: 0xd8246e }, tall: "palm",
    canopy: [0xf4ead4, 0x7a3a9a], cart: 0x2c6e9b, landmark: "gateway",
    vehicle: { kind: "auto", low: 0x17161a, high: 0xffc21a, line: 0xffc21a, line2: 0xffc21a, hood: 0xffc21a, seam: 0xb87d00, seat: 0x7d1f1b, board: ["#17161a", "#0b0a0d", "#ffd23f"] },
    driver: { skin: 0xad7046, shirt: KHAKI, hair: BLACK, tache: 0x120d0a, tacheSize: 0.9 },
    autos: [0x17161a, 0xffc21a], bus: [0xc8262a, 0xd8403a], cars: [0x17161a, 0xe8e8ea, 0xc8402c, 0x17161a],
    dusk: { top: 0x1a2a5c, mid: 0x6a6094, low: 0xff8c5a, cloud: 0xff9a80 },
  },
  kochi: {
    id: "kochi", heard: ["axe", "beetle", "boat", "net", "paint", "stone", "thermometer"], script: "mlym", to: ["ഫോർട്ട് കൊച്ചി", "FORT KOCHI"],
    far: ["പലചരക്ക് കട", "തയ്യൽ കട", "കൊച്ചി ബേക്കറി", "ഊണ് തയ്യാർ", "മൊബൈൽ കട", "സാരി കട", "സൈക്കിൾ കട"],
    near: ["പഴക്കട", "മരുന്ന് കട", "ചായക്കട", "മധുര പലഹാരം", "പുതിയ തയ്യൽ കട"],
    stall: "ചായ കടി", board: "നമ്മുടെ കൊച്ചി", side: "മലയാളം പഠിക്കാം", plate: "KL 00 AA 2026",
    walls: [0xf2ead8, 0x7fae8a, 0xe8d6a8, 0xd98a6a, 0xf4efe2, 0x86b0bc, 0xe7c07a], windows: "louver",
    gap: { wall: 0xf2ead8, base: 0x9a4a34, cap: 0xb8583c, style: "garden", flowers: 0xf2b01e }, tall: "palm",
    canopy: [0xfaf3e0, 0x1f7a4a], cart: 0x2a6f5a, landmark: "nets",
    vehicle: { kind: "auto", low: 0x15161a, high: 0x1c1d22, line: 0xffc21a, line2: 0xffc21a, hood: 0xffc51f, seam: 0xb87d00, seat: 0x7d1f1b, board: ["#fff3cf", "#ffdf94", "#0f5a35"] },
    driver: { skin: 0xa26a44, shirt: KHAKI, hair: BLACK, tache: 0x120d0a, tacheSize: 1.25, towel: [0xfaf6ea, 0xc9962c] },
    autos: [0x15161a, 0xffc51f], bus: [0xb8322a, 0xf2d060], cars: CARS,
    dusk: { top: 0x12405a, mid: 0x4f8090, low: 0xffa058, cloud: 0xffa882, hemiSky: 0x7ab4d0 },
  },
  ahmedabad: {
    id: "ahmedabad", heard: ["milk", "bed", "box", "coin", "comb", "salt", "snake"], script: "gujr", to: ["લો ગાર્ડન", "LAW GARDEN"],
    far: ["કરિયાણાની દુકાન", "દરજી", "અમદાવાદ બેકરી", "ફાફડા જલેબી", "મોબાઇલ રિપેર", "સાડી સેન્ટર", "સાઇકલની દુકાન"],
    near: ["ફળની દુકાન", "દવાની દુકાન", "ઢોકળા હાઉસ", "મીઠાઈની દુકાન", "નવો દરજી"],
    stall: "મસાલા ચા", board: "આપણું અમદાવાદ", side: "ગુજરાતી શીખો", plate: "GJ 00 AA 2026",
    walls: [0xe6b36a, 0xd98a6a, 0xf0ddb0, 0xc9785a, 0xe8c890, 0x9ab0a0, 0xd7a884], windows: "arch",
    gap: { wall: 0xd8a870, base: 0x8a5a3a, cap: 0xecc894, style: "crenel", flowers: 0xe0482a }, tall: "ashoka", bloom: 0xffb428,
    canopy: [0xfff0d0, 0xc8264a], cart: 0x1f6f8a, landmark: "threegates",
    vehicle: { kind: "auto", low: 0x0e6b3c, high: 0xffc51f, line: 0xffffff, line2: 0xffffff, hood: 0xffc51f, seam: 0xb87d00, seat: 0x23508a, board: ["#8a1c4a", "#4e0c28", "#ffe08a"] },
    driver: { skin: 0xb87c50, shirt: KHAKI, hair: BLACK, tache: 0x120d0a, tacheSize: 1.1, towel: [0xc8264a, 0xffd060] },
    autos: [0x0e6b3c, 0xffc51f], bus: [0xc62f2f, 0xf2f4f6], cars: CARS,
    dusk: { top: 0x2a2c60, mid: 0x86608a, low: 0xffa048, cloud: 0xffa868 },
  },
  amritsar: {
    id: "amritsar", heard: ["ear", "fan", "fire", "rope", "sack", "scarf", "tea"], script: "guru", to: ["ਹਾਲ ਬਾਜ਼ਾਰ", "HALL BAZAAR"],
    far: ["ਕਰਿਆਨਾ ਸਟੋਰ", "ਦਰਜ਼ੀ", "ਅੰਮ੍ਰਿਤਸਰ ਬੇਕਰੀ", "ਕੁਲਚੇ ਛੋਲੇ", "ਮੋਬਾਈਲ ਰਿਪੇਅਰ", "ਫੁਲਕਾਰੀ ਘਰ", "ਸਾਈਕਲ ਦੀ ਦੁਕਾਨ"],
    near: ["ਫਲਾਂ ਦੀ ਦੁਕਾਨ", "ਦਵਾਈਆਂ ਦੀ ਦੁਕਾਨ", "ਲੱਸੀ ਵਾਲਾ", "ਮਿਠਾਈ ਦੀ ਦੁਕਾਨ", "ਨਵਾਂ ਦਰਜ਼ੀ"],
    stall: "ਗਰਮ ਚਾਹ", board: "ਸਾਡਾ ਅੰਮ੍ਰਿਤਸਰ", side: "ਪੰਜਾਬੀ ਸਿੱਖੋ", plate: "PB 00 AA 2026",
    walls: [0xc77a55, 0xf0e2c0, 0xb86a4a, 0xe8c890, 0xf4ecd8, 0xd08a60, 0xe0c0a0], windows: "arch",
    gap: { wall: 0xb8664a, base: 0x7e3a2a, cap: 0xf0e2c8, style: "crenel", flowers: 0xffa81e }, tall: "ashoka",
    canopy: [0xfff0d0, 0xe0702a], cart: 0x2f5fa8, landmark: "goldentemple",
    vehicle: { kind: "auto", low: 0x155fa0, high: 0xffc51f, line: 0xffffff, line2: 0xe0702a, hood: 0xffc51f, seam: 0xb87d00, seat: 0x7d1f1b, board: ["#e0702a", "#a5430e", "#fff6d8"] },
    driver: { skin: 0xc58a60, shirt: 0xb8a878, hair: BLACK, tache: 0x16100c, tacheSize: 1.25, turban: 0xe07a1e },
    autos: [0x0e6b3c, 0xffc51f], bus: [0x2a62b4, 0xf2f4f6], cars: CARS,
    dusk: { top: 0x26346a, mid: 0x7c6a94, low: 0xffae58, cloud: 0xffbc88 },
  },
  bhubaneswar: {
    id: "bhubaneswar", heard: ["calendar", "crow", "crowd", "fence", "flower", "syringe", "wheat"], script: "orya", to: ["ନନ୍ଦନକାନନ", "NANDANKANAN"],
    far: ["ତେଜରାତି ଦୋକାନ", "ଦରଜି", "ଭୁବନେଶ୍ୱର ବେକେରୀ", "ଦହିବରା ଆଳୁଦମ", "ମୋବାଇଲ ମରାମତି", "ଶାଢ଼ୀ ଦୋକାନ", "ସାଇକେଲ ଦୋକାନ"],
    near: ["ଫଳ ଦୋକାନ", "ଔଷଧ ଦୋକାନ", "ଛେନାପୋଡ଼", "ମିଠା ଦୋକାନ", "ନୂଆ ଦରଜି"],
    stall: "ଗରମ ଚା", board: "ଆମ ଭୁବନେଶ୍ୱର", side: "ଓଡ଼ିଆ ଶିଖନ୍ତୁ", plate: "OD 00 AA 2026",
    walls: [0xd89a5a, 0xc26a4a, 0xf0dcb0, 0x8fae9a, 0xe7b878, 0xd8c4a8, 0xb87a5a], windows: "grille",
    gap: { wall: 0xc98a5a, base: 0x7a4a30, cap: 0xe0b080, style: "garden", flowers: 0xffd23f }, tall: "palm",
    canopy: [0xfff3d8, 0xb8262e], cart: 0x2f7a5a, landmark: "deula",
    vehicle: { kind: "auto", low: 0x17161a, high: 0xffc51f, line: 0xffffff, line2: 0xc8262a, hood: 0xffc51f, seam: 0xb87d00, seat: 0x23508a, board: ["#b8262e", "#6e0e14", "#ffe9a8"] },
    driver: { skin: 0xa66e48, shirt: KHAKI, hair: BLACK, tache: 0x120d0a, tacheSize: 0.9, towel: [0xc8262e, 0xfff0d0] },
    autos: [0x17161a, 0xffc51f], bus: [0x1f8a6a, 0xf2f4f6], cars: CARS,
    dusk: { top: 0x1c2f5e, mid: 0x6c6690, low: 0xff9a50, cloud: 0xffa078 },
  },
};

/** Two market scenes stand on the same corner as the auto of Bengaluru. Another seller, other goods, other words. */
const MARKETS: Record<string, City> = {
  "bengaluru-fruit": {
    ...CITIES.bengaluru!, heard: ["boat", "cat", "smile", "stone", "tooth", "wheat"], to: ["ಗಾಂಧಿ ಬಜಾರ್", "GANDHI BAZAAR"], side: "ತಾಜಾ ಬಾಳೆಹಣ್ಣು", board: "ಹಣ್ಣಿನ ಗಾಡಿ",
    vehicle: { ...GREEN_YELLOW, kind: "fruit", board: ["#157a5a", "#0b4a38", "#ffe08a"] },
    driver: { skin: 0xa8683f, shirt: 0xb5203c, hair: BLACK, tache: 0x120d0a, mark: true, sari: [0x1f8f7a, 0xf2b63a] },
  },
  "bengaluru-flowers": {
    ...CITIES.bengaluru!, heard: ["lock", "mud", "nail", "root", "snake", "thread"], to: ["ಸಿಟಿ ಮಾರ್ಕೆಟ್", "CITY MARKET"], side: "ಮಲ್ಲಿಗೆ ಹಾರ", board: "ಹೂವಿನ ಅಂಗಡಿ",
    vehicle: { ...GREEN_YELLOW, kind: "flowers", board: ["#8a1f5c", "#54103a", "#ffe08a"] },
    driver: { skin: 0x9c6238, shirt: 0x2f7fb0, hair: BLACK, tache: 0x120d0a, tacheSize: 0.72, towel: [0xfff3dc, 0xe07a1e], trousers: 0x3a4152 },
  },
};

/** "bengaluru-fruit" has its own table. "chennai-auto" and "chennai" both give Chennai. A city that is not here yet gives Bengaluru. */
export const cityOf = (scene: string): City => {
  const id = scene.trim().toLowerCase();
  return MARKETS[id] ?? CITIES[id.split("-")[0]!] ?? CITIES.bengaluru!;
};
export const SCENES = [...Object.keys(CITIES), ...Object.keys(MARKETS)];
