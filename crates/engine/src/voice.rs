//! May the model's wording of a move be spoken?

use crate::{Move, Numbers, PRICE};
use strict_ear::Lang;

/// The Unicode block of the language's script.
fn block(lang: Lang) -> std::ops::RangeInclusive<u32> {
    match lang {
        Lang::Hi | Lang::Mr => 0x0900..=0x097F,
        Lang::Bn => 0x0980..=0x09FF,
        Lang::Pa => 0x0A00..=0x0A7F,
        Lang::Gu => 0x0A80..=0x0AFF,
        Lang::Od => 0x0B00..=0x0B7F,
        Lang::Ta => 0x0B80..=0x0BFF,
        Lang::Te => 0x0C00..=0x0C7F,
        Lang::Kn => 0x0C80..=0x0CFF,
        Lang::Ml => 0x0D00..=0x0D7F,
        Lang::En => 0x0041..=0x007A,
        // For the ear only: Sarvam has no voice for it. No letter fits, so no line of a scene and no line of the model is spoken.
        #[allow(unreachable_patterns)] // Reached when the ear knows more than these eleven.
        _ => std::ops::RangeInclusive::new(1, 0),
    }
}

/// Every letter is of the language's own script.
pub fn in_script(text: &str, lang: Lang) -> bool {
    let block = block(lang);
    let mut letters = text.chars().filter(|c| c.is_alphabetic()).peekable();
    letters.peek().is_some() && letters.all(|c| block.contains(&(c as u32)))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refused {
    Length,
    Script,
    /// A number that the engine did not give, or the engine's number is missing.
    Number,
    Marks,
    /// The character never insults the player.
    Insult,
    /// The customer's own line, given back as if it were the character's.
    Echo,
    /// The ride starts in this line, and nobody agreed on a price yet.
    TooEarly,
    /// "Hello ma'am". Nobody told the character who is there.
    Guess,
    /// A plain command to a customer the character does not know.
    Informal,
    /// The model accepted the bid, or denied a reduction that the engine just made.
    WrongMove,
    /// "You speak Kannada nicely", when they did not, or for the second time.
    Praise,
    /// He said this very line before.
    Again,
    /// Our order to the model, given back as if the character had said it.
    Job,
    /// The meaning speaks about the customer, or calls itself a translation. The player reads it as said to them.
    About,
}

/// "rupees", as it is said after a number.
pub(crate) fn rupees(lang: Lang) -> &'static str {
    match lang {
        Lang::Kn => "ರೂಪಾಯಿ",
        Lang::Hi | Lang::Mr => "रुपये",
        Lang::Ta => "ரூபாய்",
        Lang::Te => "రూపాయలు",
        Lang::Ml => "രൂപ",
        Lang::Bn => "টাকা",
        Lang::Gu => "રૂપિયા",
        Lang::Pa => "ਰੁਪਏ",
        Lang::Od => "ଟଙ୍କା",
        _ => "rupees",
    }
}

/// The model often talks well and forgets the price. Then the price is said after its line, and shown after its meaning.
/// A line with a number of its own stays as it is, and [`check`] refuses it.
pub fn with_price(text: &str, meaning: &str, mv: Move, lang: Lang, numbers: &Numbers) -> (String, String) {
    let forgot = |words: &str| mv.has_price() && !words.is_empty() && !words.contains(PRICE) && numbers.find(words).is_empty() && !words.chars().any(char::is_numeric);
    let (line, shown) = then_the_price(text, meaning, lang);
    (if forgot(text) { line } else { text.into() }, if forgot(meaning) { shown } else { meaning.into() })
}

/// A line and its meaning, and then the price in each of them: "One of you must walk. {price} rupees."
pub fn then_the_price(text: &str, meaning: &str, lang: Lang) -> (String, String) {
    let add = |words: &str, end: &str, price: String| {
        let stop = if words.ends_with(['.', '।', '?', '!']) { "" } else { end };
        format!("{words}{stop} {price}{end}")
    };
    let end = if matches!(lang, Lang::Hi | Lang::Bn | Lang::Pa | Lang::Od) { "।" } else { "." };
    (add(text, end, format!("{PRICE} {}", rupees(lang))), add(meaning, ".", format!("₹{PRICE}")))
}

/// Checks a line that the model wrote for a move. The model writes `{price}` where the price goes, so any other number,
/// in digits or in words, is its own invention.
pub fn check(text: &str, mv: Move, lang: Lang, numbers: &Numbers) -> Result<(), Refused> {
    let size = text.chars().count();
    if !(2..=LONGEST).contains(&size) {
        return Err(Refused::Length);
    }
    if text.matches(PRICE).count() != mv.has_price() as usize {
        return Err(Refused::Number);
    }
    let rest = text.replace(PRICE, " ");
    if !numbers.find(&rest).is_empty() || rest.chars().any(char::is_numeric) {
        return Err(Refused::Number);
    }
    // No markup, no stage directions, no links, no second line.
    if rest.chars().any(|c| "{}[]()<>*_#`/\\@|=\"\n\r".contains(c)) {
        return Err(Refused::Marks);
    }
    if !in_script(&rest, lang) { Err(Refused::Script) } else { Ok(()) }
}

/// Does the model name a price by itself, in the words of this language or in English? It wrote "sixteen zero rupees" for
/// 160 on 25 Dec, in the meaning, where only digits were looked for.
///
/// Outside English a number counts only in front of a word for rupees: many everyday words sound like a number (Punjabi
/// "dasso" is "tell me", and "das" is 10).
pub fn names_a_price(text: &str, lang: Lang) -> bool {
    let text = text.replace(PRICE, " | ");
    let named = |t: &str| strict_ear::rupees(t, lang).is_some();
    if lang == Lang::En {
        return named(&text);
    }
    let start: String = rupees(lang).chars().take(3).collect();
    let words: Vec<&str> = text.split_whitespace().collect();
    (1..words.len()).any(|i| words[i].starts_with(&start) && named(words[i.saturating_sub(3)..i].join(" ").rsplit('|').next().unwrap_or_default()))
}

/// Is this the customer's own line, given back? "Our village bus is at Majestic, let us go quickly" is no answer of a driver.
/// To repeat a few words, or to ask back ("You want to go to Majestic?"), is how people talk, and stays allowed.
pub fn echoes(line: &str, said: &str) -> bool {
    let words = |text: &str| words_of(&text.replace(['\u{200c}', '\u{200d}'], ""));
    let told: String = line.split_inclusive(['?', '!', '.', '।']).filter(|part| !part.ends_with('?')).collect();
    let (line, said) = (words(&told), words(said));
    let same = said.iter().filter(|w| line.contains(w)).count();
    // Three words can be a greeting, and a greeting comes back.
    (same >= 4 && same * 5 >= said.len() * 3) || (same >= 3 && line.iter().all(|w| said.contains(w) || w.contains("price")))
}

/// "Is there traffic?" "Is there traffic?" is no answer.
pub fn only_their_words(line: &str, said: &str) -> bool {
    let said = words_of(said);
    words_of(line).iter().all(|w| said.contains(w))
}

/// Did the model give our order back, in place of what the character says? On the live site on 27 Dec 2026 the driver asked in
/// Kannada where to go, and the meaning on the screen was "Greet them back, and ask where they want to go or what they want."
///
/// Five words in a row are no accident. A price in the order ends a row: "a deal at {price} rupees" is what people say.
pub fn tells_the_job(text: &str, job: &str) -> bool {
    let words = |text: &str| -> Vec<String> {
        text.split(|c: char| !(c.is_alphanumeric() || c == '{' || c == '}' || c == '\'')).filter(|w| !w.is_empty()).map(str::to_lowercase).collect()
    };
    let (text, job) = (words(text), words(job));
    job.windows(5).any(|row| !row.iter().any(|w| w == PRICE) && text.windows(5).any(|w| w == row))
}

/// Does the character start the ride before there is a deal? The order of the talk is place, price, go. He told a player "first
/// put on the seat belt, now let us start" when nobody had named a place: and an auto has no seat belt.
///
/// "Shall we go now?" asks for the deal, and "Give 200 rupees and we go" names it, so a question and a line with a price are
/// fine. A model drafted the words, and no native speaker has checked them. A line that is refused by mistake costs nothing:
/// the character has lines of the scene.
pub fn starts_too_early(text: &str, mv: Move, lang: Lang) -> bool {
    let has = |part: &str, list: &[&str]| words_of(part).iter().any(|w| list.iter().any(|l| w.starts_with(l)));
    if has(text, belt(lang)) {
        return true;
    }
    let open = matches!(mv, Move::AskWant | Move::WrongWant | Move::Nudge);
    open && text.split_inclusive(['?', '!', '.', '।']).any(|part| !part.ends_with('?') && has(part, go(lang)))
}

/// Does the character call the customer sir, madam, or a little brother? It hears words only, and it does not know who said them. A person who played
/// for the first time was greeted with "amma" (ma'am), and another one with "thambi" (little brother). Nobody had said who they are. A line that is refused by mistake costs nothing: the scene has its own.
pub fn guesses_who(text: &str, lang: Lang) -> bool {
    let list: &[&str] = match lang {
        Lang::Kn => &["ಅಮ್ಮ", "ಅಮ್ಮಾ", "ಮೇಡಂ", "ಮೇಡಮ್", "ಸಾರ್", "ಸರ್", "ಕಣೋ", "ಕಣೇ", "ಮಗಾ"],
        Lang::Hi | Lang::Mr => &["मैडम", "मॅडम", "सर", "साहब", "साहेब", "भैया", "बेटा", "भाऊ"],
        Lang::Ta => &["அம்மா", "மேடம்", "சார்", "தம்பி", "அண்ணா", "அண்ணே", "அக்கா"],
        Lang::Te => &["అమ్మా", "అమ్మ", "మేడమ్", "మేడం", "సార్", "తమ్ముడు", "బాబు"],
        Lang::Ml => &["മാഡം", "സാർ", "സാറേ", "ചേട്ടാ", "മോനേ", "മോളേ"],
        Lang::Bn => &["ম্যাডাম", "স্যার", "দাদা", "দিদি"],
        Lang::Gu => &["મેડમ", "સાહેબ", "સર", "ભાઈ", "બેન"],
        Lang::Pa => &["ਮੈਡਮ", "ਸਰ", "ਵੀਰ", "ਵੀਰੇ", "ਭੈਣ"],
        Lang::Od => &["ମ୍ୟାଡାମ୍", "ସାର୍", "ଭାଇ", "ଭଉଣୀ"],
        Lang::En => &["ma'am", "maam", "madam", "miss", "lady", "sir"],
        _ => &[],
    };
    text.to_lowercase().replace('\u{2019}', "'").split(|c: char| c.is_whitespace() || ",.!?;:।\"".contains(c)).any(|w| list.contains(&w))
}

/// The spoken words and their translation both address the customer and must tell the same deal.
pub fn check_reply(text: &str, lang: Lang, mv: Move) -> Result<(), Refused> {
    if guesses_who(text, lang) {
        return Err(Refused::Guess);
    }
    let words = words_of(&text.replace('’', "'"));
    // Whole forms only. "ಕೊಡಿ" and "ಬನ್ನಿ" are respectful, and "ಕೊಡುತ್ತೇನೆ" is about the speaker.
    if lang == Lang::Kn && words.iter().any(|w| matches!(w.as_str(),
        "ಕೊಡು" | "ಬಾ" | "ಹೋಗು" | "ಮಾಡು" | "ನೋಡು" | "ಹೇಳು" | "ಕೇಳು" | "ಇಡು" |
        "ನಿಲ್ಲು" | "ತಗೋ" | "ಕೂತ್ಕೋ" | "ಕುಳಿತುಕೋ" | "ನೀನು" | "ನಿನ್ನ" | "ನಿನಗೆ"
    )) {
        return Err(Refused::Informal);
    }
    if !matches!(mv, Move::Counter | Move::Hold | Move::TooLow) {
        return Ok(());
    }
    // The scene's second call_back line says "enough", as does offer-5 in Kochi. Those words
    // belong there, but in a counter they can sound like a yes to the customer's lower bid.
    let accepts: &[&str] = match lang {
        Lang::Kn => &["ಸಾಕು", "ಒಪ್ಪಿದೆ", "ಆಯ್ತು ಅಷ್ಟೇ"],
        Lang::Ta => &["போதும்"],
        Lang::Te => &["చాలు", "సరిపోతాయి"],
        Lang::Ml => &["മതി"],
        Lang::Hi => &["काफी हैं", "बहुत हैं"],
        Lang::Mr => &["पुरे", "ठरलं"],
        Lang::Bn => &["দিলেই হবে", "যথেষ্ট"],
        Lang::Gu => &["ચાલશે", "થઈ જશે", "થઈ ગયું"],
        Lang::Pa => &["ਬਹੁਤ ਨੇ", "ਕਾਫ਼ੀ ਹਨ"],
        Lang::Od => &["ଦେଲେ ହେବ", "ହେଲେ ଚଳିବ", "ହୋଇଗଲା"],
        Lang::En => &["is enough", "that's enough", "done"],
        _ => &[],
    };
    // In a Bengaluru counter the voice said "I won't lower the rate" as it fell from 260 to 230.
    // That reply is fine when he really does hold the fare.
    let denies_cut: &[&str] = match (lang, mv) {
        (Lang::Kn, Move::Counter) => &["ಕಡಿಮೆ ಮಾಡಲ್ಲ"],
        (Lang::En, Move::Counter) => &["won't lower", "will not lower"],
        _ => &[],
    };
    if accepts.iter().chain(denies_cut).any(|p| {
        let phrase = words_of(p);
        words.windows(phrase.len()).any(|w| w == phrase)
    }) {
        return Err(Refused::WrongMove);
    }
    Ok(())
}

fn words_of(text: &str) -> Vec<String> {
    text.split(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || c == '।').filter(|w| !w.is_empty()).map(str::to_lowercase).collect()
}

/// "Belt", as each script writes it.
fn belt(lang: Lang) -> &'static [&'static str] {
    match lang {
        Lang::Kn => &["ಬೆಲ್ಟ್", "ಸೀಟ್‌ಬೆಲ್ಟ್", "ಸೀಟ್ಬೆಲ್ಟ್"],
        Lang::Hi | Lang::Mr => &["बेल्ट", "सीटबेल्ट"],
        Lang::Ta => &["பெல்ட்", "சீட்பெல்ட்"],
        Lang::Te => &["బెల్ట్", "బెల్టు", "సీట్‌బెల్ట్"],
        Lang::Ml => &["ബെൽറ്റ്", "സീറ്റ്ബെൽറ്റ്"],
        Lang::Bn => &["বেল্ট", "সিটবেল্ট"],
        Lang::Gu => &["બેલ્ટ", "સીટબેલ્ટ"],
        Lang::Pa => &["ਬੈਲਟ", "ਸੀਟਬੈਲਟ"],
        Lang::Od => &["ବେଲ୍ଟ", "ସିଟବେଲ୍ଟ"],
        _ => &["belt", "seatbelt"],
    }
}

/// "Let us go", "let us start", "sit down".
fn go(lang: Lang) -> &'static [&'static str] {
    match lang {
        Lang::Kn => &["ಹೋಗೋಣ", "ಹೊರಡೋಣ", "ಕೂತ್ಕೊ", "ಕೂತ್ಕೋ", "ಕೂತುಕೊ", "ಕೂತುಕೋ", "ಕುಳಿತುಕೊ", "ಕುಳಿತುಕೋ"],
        Lang::Hi => &["चलते", "चलें", "निकलते", "बैठिए", "बैठो", "बैठ"],
        Lang::Ta => &["போகலாம்", "போலாம்", "கிளம்பலாம்", "உட்கார", "ஏறுங்க"],
        Lang::Te => &["వెళ్దాం", "పోదాం", "బయలుదేరుదాం", "కూర్చో", "ఎక్కండి"],
        Lang::Ml => &["പോകാം", "പോവാം", "ഇരിക്കൂ", "കയറൂ"],
        Lang::Mr => &["निघूया", "जाऊया", "बसा"],
        Lang::Bn => &["যাওয়া", "যাই", "রওনা", "বসুন", "উঠুন"],
        Lang::Gu => &["જઈએ", "નીકળીએ", "બેસો", "બેસી"],
        Lang::Pa => &["ਚੱਲਦੇ", "ਚਲਦੇ", "ਚੱਲੀਏ", "ਬੈਠੋ"],
        Lang::Od => &["ଯିବା", "ବାହାରିବା", "ବସନ୍ତୁ"],
        _ => &[],
    }
}

/// The model may talk a little longer than a fixed line.
const LONGEST: usize = 120;

/// Checks the meaning that came with the line. It is shown, not spoken.
pub fn check_meaning(text: &str, mv: Move) -> Result<(), Refused> {
    let rest = text.replace(PRICE, " ");
    match () {
        _ if !(2..=200).contains(&text.chars().count()) => Err(Refused::Length),
        _ if text.matches(PRICE).count() != mv.has_price() as usize => Err(Refused::Number),
        _ if rest.chars().any(char::is_numeric) => Err(Refused::Number),
        _ if rest.chars().any(|c| "{}[]<>*_#`\\@|=\n\r".contains(c)) => Err(Refused::Marks),
        _ => Ok(()),
    }
}

/// Does he give our note about the day back? "You are asking more today" is what we told him. "A long queue at the petrol pump" and
/// "You are my first customer today" are what a driver says, so only a row of our words with a "you" in it counts.
pub fn tells_the_day(text: &str, fact: &str) -> bool {
    let (text, fact) = (words_of(text), words_of(fact));
    fact.windows(5).any(|row| row.iter().any(|w| w == "you" || w == "your") && text.windows(5).any(|w| w == row))
}

/// Can the player read this meaning? It is in the letters of their language. A name in Latin letters may stand in it. For a Hindi
/// player two of 30 meanings came in Kannada and Telugu letters on 28 Dec 2026.
pub fn can_be_read(text: &str, ui: Lang) -> bool {
    let letters: Vec<char> = text.replace(PRICE, " ").chars().filter(|c| c.is_alphabetic()).collect();
    let own = letters.iter().filter(|c| block(ui).contains(&(**c as u32))).count();
    own * 2 > letters.len() && letters.iter().all(|c| (*c as u32) < 0x0900 || block(ui).contains(&(*c as u32)))
}

/// Does a meaning speak about the customer, and not to them? "Their effort in speaking Kannada is nice" is a note, and nobody
/// says it at the roadside. "They dug up the road" is fine. A meaning that is refused by mistake costs nothing: the character has
/// lines of the scene.
pub fn speaks_about_them(text: &str, ui: Lang) -> bool {
    let words = words_of(text);
    let any = |list: &[&str]| words.iter().any(|w| list.contains(&w.as_str()));
    match ui {
        Lang::En => any(&["translation"]) || words.windows(2).any(|w| w[0] == "the" && w[1].starts_with("customer")) || (any(&["their", "they", "them"]) && any(&["effort", "efforts", "speak", "speaking", "language"])),
        Lang::Hi => any(&["अनुवाद"]) || (any(&["ग्राहक"]) && !any(&["आप", "तुम", "मेरे"])) || (any(&["उनका", "उनकी", "उनके", "वे"]) && any(&["कोशिश", "प्रयास", "भाषा", "बोलने"])),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Seen on the Chennai ride on 27 Dec 2026: "Hello little brother", to a person who had said nothing about who they are.
    #[test]
    fn he_does_not_guess_that_a_tamil_customer_is_a_little_brother() {
        assert!(guesses_who("வணக்கம் தம்பி, மழை பெய்யுமான்னு வானத்தைப் பாத்துக்கோங்க. எங்க போகணும்?", Lang::Ta));
        assert!(!guesses_who("வணக்கம், மழை பெய்யுமான்னு வானத்தைப் பாத்துக்கோங்க. எங்க போகணும்?", Lang::Ta));
    }
    /// Seen by a judge on 27 Dec 2026, and in a test of 30 lines on 28 Dec 2026.
    #[test]
    fn a_meaning_is_said_to_the_player_in_letters_that_they_can_read() {
        for (text, ui) in [("Their effort in speaking Kannada is nice", Lang::En), ("हिंदी में अनुवाद: बंगाली सुनकर मन अच्छा हो गया", Lang::Hi), ("उनकी कोशिश अच्छी है", Lang::Hi)] {
            assert!(speaks_about_them(text, ui), "{text}");
        }
        for (text, ui) in [("You speak Kannada nicely, good try", Lang::En), ("You are my first customer today", Lang::En), ("आप आज के पहले ग्राहक हैं", Lang::Hi), ("They dug up the road again, {price} rupees", Lang::En), ("आप अच्छी कन्नड़ बोलते हैं", Lang::Hi)] {
            assert!(!speaks_about_them(text, ui) && can_be_read(text, ui), "{text}");
        }
        assert!(!can_be_read("ಹೀಗೆ ಕನ್ನಡ ಕೇಳಿ ತುಂಬಾ ಸಂತೋಷವಾಯಿತು. ₹{price}.", Lang::Hi));
        assert!(!can_be_read("Charminar? అక్కడే బిర్యానీ దొరుకుతుంది", Lang::En));
        assert!(can_be_read("T Nagar? {price} रुपये लगेंगे", Lang::Hi));
    }
    #[test]
    fn he_talks_about_the_day_and_never_reads_our_note_about_it() {
        let says = |text: &str| crate::Day::ALL.iter().any(|d| tells_the_day(text, d.fact(false)));
        for note in ["It is raining and you are asking more today, {price} rupees", "This is your first customer today"] {
            assert!(says(note), "{note}");
        }
        for line in ["It is raining, so {price} rupees today", "India won last night's cricket match! {price} rupees", "A long queue at the petrol pump tired me out", "You are my first customer today"] {
            assert!(!says(line), "{line}");
        }
    }
}
