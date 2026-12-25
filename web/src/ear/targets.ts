import type { Sample } from "./samples";

// Only the supplied lines have translations. Never label a learner's own text with a sample's meaning.
const meanings: Record<string, string> = {
  "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ": "Our village is very far away.",
  "ಒಂದು ಲೋಟ ಹಾಲು ಕೊಡಿ": "Please give me a glass of milk.",
  "ನನ್ನ ಮನೆ ಇಲ್ಲೇ ಹತ್ತಿರ": "My house is close by.",
  "ಇಲ್ಲಿ ಹಳ್ಳಿಗಳ ರಚನೆಯ ಬಗ್ಗೆ ವಿವರಣೆ ಇದೆ.": "This explains how villages are laid out.",
  "ಇದರ ಉದಾಹರಣೆಯನ್ನು ಕೆಳಗೆ ನೀಡಲಾಗಿದೆ": "An example is given below.",
  "ಈಗ ಸದಸ್ಯರ ಒಟ್ಟು ಸಂಖ್ಯೆ ನೂರಕ್ಕೂ ಹೆಚ್ಚಾಗಿದೆ.": "There are now more than a hundred members.",
  "थोड़ा कम कीजिए भैया": "Please lower the price a little, brother.",
  "इसका दाम क्या है": "How much does this cost?",
  "मेरा चाय पीने का मन है": "I feel like having tea.",
  "நாய் வாலை ஆட்டுது": "The dog is wagging its tail.",
  "படப்பிடிப்புக்கு நான் தனியாகத்தான் வருகிறேன்": "I am coming to the shoot alone.",
  "ரசிகர்களின் கைதட்டலுக்கு விலை நிர்ணயிக்க முடியாது": "You cannot put a price on the fans’ applause.",
  "రాత్రి ఒక కల వచ్చింది": "I had a dream last night.",
  "ముందు కుడి వైపు తిరగండి": "Turn right up ahead.",
  "ఈ పాట చాలా బాగుంది": "This song is very good.",
  "तो काळ वेगळा होता": "Those were different times.",
  "या झाडाचे मूळ खोल आहे": "This tree has deep roots.",
  "हे साल चांगले गेले": "This year went well.",
};

const starters: Record<string, [string, string]> = {
  "ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ": ["namma haLLi tumbaa duura ide", meanings["ನಮ್ಮ ಹಳ್ಳಿ ತುಂಬಾ ದೂರ ಇದೆ"]!],
  "मुझे स्टेशन जाना है": ["mujhe sTeshan jaanaa hai", "I need to go to the station."],
  "எனக்கு ஒரு பழம் வேண்டும்": ["enakku oru pazham veeNDum", "I would like a fruit."],
  "నాకు ఒక పండు కావాలి": ["naaku oka paNDu kaavaali", "I would like a fruit."],
  "എനിക്ക് ഒരു പഴം വേണം": ["enikk oru pazham veeNam", "I would like a banana."],
  "मला स्टेशनला जायचं आहे": ["malaa sTeshanlaa jaaycha aahe", "I need to go to the station."],
  "আমি স্টেশনে যাব": ["aami sTeshone jaabo", "I will go to the station."],
  "મારે સ્ટેશન જવું છે": ["maare sTeshan javu chhe", "I need to go to the station."],
  "ਮੈਂ ਸਟੇਸ਼ਨ ਜਾਣਾ ਹੈ": ["main sTeshan jaaNaa hai", "I need to go to the station."],
  "ମୁଁ ଷ୍ଟେସନ ଯିବି": ["mun sTesan jibi", "I will go to the station."],
};

export function target(text: string, sample?: Sample) {
  const meaning = meanings[text];
  if (!meaning || sample?.text !== text) return starters[text];
  return [sample.report.words.map((word) => word.meantRoman).join(" "), meaning];
}
