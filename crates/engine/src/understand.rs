//! What did the player do? The model reads the line, Rust decides.
//!
//! Two mistakes are not allowed. A refusal ("I will not pay 220") must never count as a yes, and a discount ("50 less")
//! must never count as a bid of 50. So the model's reading is checked against the words themselves, and when they do not
//! agree the player keeps the money.

use crate::{Hint, Numbers, Says, Scene};
use serde::{Deserialize, Serialize};
use strict_ear::Lang;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Act {
    Greet,
    /// Names a place or a thing.
    Want,
    /// Names a price to pay.
    Offer,
    Yes,
    No,
    /// Asks for a lower price, with or without saying how much lower.
    Less,
    Leave,
    Other,
    /// Nothing that anybody could understand.
    Unclear,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Place {
    Right,
    Other,
    None,
}

/// The model's strict JSON answer.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Reading {
    pub act: Act,
    pub place: Place,
    /// The total price the player says they will pay.
    pub offer: Option<u32>,
    /// How much less they ask for.
    pub off: Option<u32>,
}

/// What the engine works with.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Said {
    pub act: Act,
    pub place: Place,
    pub offer: Option<u32>,
    /// The words hold a yes and a no together. No deal closes on such a line.
    pub doubt: bool,
}

impl Said {
    fn just(act: Act) -> Said {
        Said { act, place: Place::None, offer: None, doubt: false }
    }
}

/// Nobody bids less than this for a ride. So a smaller number without "rupees" counts things: elephants, people, minutes.
pub const FEW: u32 = 10;

/// Joins the model's reading with the words. `asked` is the price on the table, 0 when there is none.
pub fn understand(reading: Option<&Reading>, transcript: &str, scene: &Scene, numbers: &Numbers, asked: u32) -> Said {
    let text = Line::new(transcript, scene, numbers);
    if text.words.is_empty() {
        return Said::just(Act::Unclear);
    }
    let guess = text.guess(asked);
    let place = match reading.map(|r| r.place) {
        // "Not Majestic, Koramangala" names both.
        Some(Place::Other) if text.refuses => Place::Other,
        _ if text.names_the_place => Place::Right,
        Some(p) => p,
        None => guess.place,
    };
    let Some(r) = reading else {
        return Said { place, ..guess };
    };
    let heard = |n: Option<u32>| n.filter(|n| text.amounts.iter().any(|a| a.value == *n));
    let (mut act, mut offer, mut off) = (r.act, heard(r.offer), heard(r.off));
    // "Give me 3 elephants" is no bid of 3 rupees.
    if act == Act::Offer && offer.is_some_and(|o| o < FEW) && !text.words.iter().any(|w| is_rupees(w, scene.lang) || is_rupees(w, Lang::En)) {
        (act, offer) = (Act::Other, None);
    }

    // A discount needs a word for "less". Without one, an amount is a price: refused, or offered.
    if let Some(d) = off.filter(|_| !has_less(&text)) {
        off = None;
        // A small amount is never a bid here: it can be a discount in words that we do not know.
        if act == Act::Less && !text.refuses && d * 2 > asked {
            (act, offer) = (Act::Offer, Some(d));
        }
    }
    // "Use the meter, or else 160": the model saw a no, and the words hold a lower price and no refusal.
    if act == Act::No && !text.refuses && offer.is_some_and(|o| o < asked) {
        act = Act::Offer;
    }

    // The model took a discount for a bid.
    match offer.and_then(|o| text.discount(o, asked)) {
        Some(Discount::Clear) => (off, offer) = (offer, None),
        Some(Discount::Maybe) => (act, offer) = (Act::Less, None),
        None => {}
    }
    if let Some(d) = off {
        if d * 2 <= asked {
            return Said { act: Act::Offer, place, offer: Some(asked - d), doubt: false };
        }
        (act, offer) = (Act::Less, None);
    }
    if act == Act::Offer && offer.is_none() {
        // The model saw a price that is not in the words.
        act = if guess.act == Act::Offer { Act::Other } else { guess.act };
    }
    if act == Act::Yes {
        // "Okay, 180" on a price of 220 is a bid, not a yes. "Okay, but 50 less" is neither.
        if has_less(&text) {
            (act, offer) = (Act::Less, None);
        } else if let Some(bid) = text.amounts.last().map(|a| a.value).filter(|v| *v < asked) {
            (act, offer) = (Act::Offer, Some(bid));
        }
    }
    let closes = act == Act::Yes || (act == Act::Offer && offer.is_some_and(|o| o >= asked));
    if closes && text.refuses {
        return Said { act: Act::No, place, offer: None, doubt: true };
    }
    if matches!(act, Act::No | Act::Less | Act::Leave) {
        offer = None;
    }
    if asked == 0 && act == Act::Leave && place == Place::Other {
        // "Let us go to Koramangala" before any price is a wish, not the end of the talk.
        act = Act::Want;
    }
    Said { act, place, offer, doubt: text.refuses }
}

/// The player read a hint line, and the ear heard most of it. Then we know what they did without a model.
///
/// `clear`: the share of the words that the ear heard as meant, 0 to 1.
pub fn from_hint(hint: &Hint, offer: Option<u32>, clear: f32, transcript: &str, scene: &Scene, numbers: &Numbers) -> Option<Said> {
    if clear < 0.5 {
        return None;
    }
    let text = Line::new(transcript, scene, numbers);
    let mut said = Said::just(match hint.says {
        Says::Greet => Act::Greet,
        Says::Want => Act::Want,
        Says::Offer => Act::Offer,
        Says::Yes => Act::Yes,
        Says::No => Act::No,
        Says::Leave => Act::Leave,
    });
    if hint.says == Says::Want {
        // The name itself must be in the words. A clear "I need to go to ..." with another place is another place.
        if !text.names_the_place {
            return None;
        }
        said.place = Place::Right;
        // "Will you come to Majestic for 170?" The quote does not depend on it, and the next lines remember it.
        if !text.refuses {
            said.offer = text.amounts.last().map(|a| a.value);
        }
    }
    if hint.says == Says::Offer {
        // They may read our line with their own price.
        said.offer = match text.amounts.as_slice() {
            [] => None,
            [one] => Some(one.value),
            many => many.iter().map(|a| a.value).find(|v| Some(*v) == offer),
        };
        said.offer?;
    }
    let refuses_by_itself = Line::new(&hint.text, scene, numbers).refuses;
    if text.refuses && !refuses_by_itself && matches!(hint.says, Says::Yes | Says::Offer) {
        return None;
    }
    Some(said)
}

/// How sure we are that an amount is a discount.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Discount {
    Clear,
    /// "Make it less, 80": 80 off, or 80 in all? Nobody can tell, so no number is used.
    Maybe,
}

fn has_less(line: &Line) -> bool {
    line.has(|l| l.less)
}

struct Line {
    text: String,
    words: Vec<String>,
    amounts: Vec<crate::numbers::Amount>,
    refuses: bool,
    names_the_place: bool,
    lang: Lang,
}

impl Line {
    fn new(transcript: &str, scene: &Scene, numbers: &Numbers) -> Line {
        let text = transcript.trim().to_lowercase().replace('\u{2019}', "'");
        let words: Vec<String> = text
            .split(|c: char| c.is_whitespace() || ",.!?;:\"|\u{0964}\u{0965}".contains(c))
            .filter(|w| !w.is_empty())
            .map(String::from)
            .collect();
        let much = |w: &String| [scene.lang, Lang::En].into_iter().any(|l| lexicon(l).much.iter().any(|m| w.starts_with(m)));
        let refuses = words.iter().any(|w| is_no(w, scene.lang) || much(w));
        // Without a last virama, "Majestic" is also found in "to Majestic".
        let bare = |w: &str| w.to_lowercase().trim_end_matches(is_virama).to_string();
        let names_the_place = scene.want.words.iter().map(|w| bare(w)).any(|w| !w.is_empty() && text.contains(&w));
        let mut amounts = numbers.find(&text);
        // The ear knows more spellings and the prices between the tens. It gives one price for a line, so it helps when
        // the numbers file found nothing, or only the end of a longer number.
        match (amounts.as_mut_slice(), strict_ear::rupees(&text, scene.lang)) {
            ([], Some(value)) => amounts.push(crate::numbers::Amount { value, start: 0, end: 0 }),
            ([only], Some(value)) if value > only.value => only.value = value,
            _ => {}
        }
        Line { amounts, refuses, names_the_place, lang: scene.lang, words, text }
    }

    /// People mix English into every language, so its words count too.
    fn has(&self, pick: fn(&Lexicon) -> &'static [&'static str]) -> bool {
        [self.lang, Lang::En].into_iter().map(lexicon).any(|lex| self.words.iter().any(|w| pick(&lex).iter().any(|l| w.starts_with(l))))
    }

    /// Is this amount a part to take off, and not the whole price?
    fn discount(&self, amount: u32, asked: u32) -> Option<Discount> {
        if asked == 0 || amount * 2 > asked || !self.has(|l| l.less) {
            return None;
        }
        let after = &self.text[self.amounts.iter().find(|a| a.value == amount)?.end..];
        // "50 less", "50 rupees less".
        let close = after.split_whitespace().take(3).any(|w| [self.lang, Lang::En].into_iter().any(|l| lexicon(l).less.iter().any(|l| w.starts_with(l))));
        Some(if close { Discount::Clear } else { Discount::Maybe })
    }

    /// Without a model: words that say it plainly. When it is not plain, the answer is `Other`.
    fn guess(&self, asked: u32) -> Said {
        let mut said = Said::just(Act::Other);
        said.doubt = self.refuses;
        if self.names_the_place {
            said.place = Place::Right;
        }
        let last = self.amounts.last().map(|a| a.value);
        let has_yes = self.has(|l| l.yes);
        said.act = match last {
            Some(d) if self.discount(d, asked).is_some() => match self.discount(d, asked) {
                Some(Discount::Clear) => {
                    said.offer = Some(asked - d);
                    said.doubt = false;
                    Act::Offer
                }
                _ => Act::Less,
            },
            Some(_) if self.refuses => Act::No,
            // "In ten minutes" and "we are two" hold numbers too.
            Some(o) if asked > 0 && o * 4 >= asked => {
                said.offer = Some(o);
                Act::Offer
            }
            _ if self.names_the_place && asked == 0 && !self.refuses => Act::Want,
            _ if self.has(|l| l.leave) => Act::Leave,
            _ if self.has(|l| l.less) => Act::Less,
            _ if self.refuses => Act::No,
            _ if has_yes => Act::Yes,
            _ if self.has(|l| l.greet) => Act::Greet,
            _ if self.names_the_place => Act::Want,
            _ => Act::Other,
        };
        said
    }
}

fn is_virama(c: char) -> bool {
    matches!(c as u32, 0x094D | 0x09CD | 0x0A4D | 0x0ACD | 0x0B4D | 0x0BCD | 0x0C4D | 0x0CCD | 0x0D4D | 0x200C | 0x200D)
}

/// Plain words of the street, in the way speech-to-text writes them. A model drafted the lists and no native speaker has
/// checked them. They are a safety net: the model reads the line first.
struct Lexicon {
    /// A word that is one of these is a refusal.
    no: &'static [&'static str],
    /// A word that ends like this is a refusal: many languages put the "not" at the end of the verb.
    no_ending: &'static [&'static str],
    /// Words that look like `no_ending` and are not.
    not_a_no: &'static [&'static str],
    // The rest match the start of a word.
    yes: &'static [&'static str],
    /// "Too much": no deal closes on a line that says so.
    much: &'static [&'static str],
    less: &'static [&'static str],
    leave: &'static [&'static str],
    greet: &'static [&'static str],
}

fn is_no(word: &str, lang: Lang) -> bool {
    let of = |l: Lexicon| {
        !l.not_a_no.contains(&word) && (l.no.contains(&word) || l.no_ending.iter().any(|e| word.ends_with(e)))
    };
    // People mix English into every language.
    of(lexicon(lang)) || of(lexicon(Lang::En))
}

/// A word of our plain lists for this language: a yes, a no, "less", "too much", hello.
pub(crate) fn plain_word(word: &str, lang: Lang) -> bool {
    let l = lexicon(lang);
    let starts = [l.yes, l.much, l.less, l.leave, l.greet].into_iter().flatten().any(|w| word.starts_with(w));
    starts || l.no.contains(&word)
}

/// "Rupees" after a number, with any ending.
pub(crate) fn is_rupees(word: &str, lang: Lang) -> bool {
    let start: String = crate::voice::rupees(lang).chars().take(3).collect();
    word.starts_with(&start)
}

fn lexicon(lang: Lang) -> Lexicon {
    match lang {
        Lang::Kn => Lexicon {
            no: &["ಬೇಡ", "ಬೇಡಿ", "ಬೇಡಪ್ಪ", "ನೋ"],
            no_ending: &["ಲ್ಲ", "ಲ್ಲಾ", "ಲ್ಲಪ್ಪ", "ಲಾರೆ"],
            not_a_no: &["ಎಲ್ಲ", "ಎಲ್ಲಾ", "ಅದೆಲ್ಲ", "ಇದೆಲ್ಲ", "ಪರವಾಗಿಲ್ಲ", "ಪರವಾಗಿಲ್ಲಾ"],
            yes: &["ಸರಿ", "ಆಯ್ತು", "ಆಯಿತು", "ಓಕೆ", "ಹೂಂ", "ಹೌದು", "ಹೋಗೋಣ", "ಒಪ್ಪಿ"],
            much: &["ಜಾಸ್ತಿ", "ದುಬಾರಿ"],
            less: &["ಕಡಿಮೆ", "ಕಮ್ಮಿ", "ಡಿಸ್ಕೌಂಟ್"],
            leave: &["ಹೊರಟೆ", "ಹೊರಡ್ತೀನಿ", "ಬೇರೆ"],
            greet: &["ನಮಸ್ಕಾರ", "ನಮಸ್ತೆ", "ಹಲೋ"],
        },
        Lang::Hi => Lexicon {
            no: &["नहीं", "नही", "मत", "नो", "नहिं"],
            no_ending: &[],
            not_a_no: &[],
            yes: &["ठीक", "हाँ", "हां", "चलो", "चलिए", "चलेगा", "ओके", "मंज़ूर", "मंजूर"],
            much: &["ज़्यादा", "ज्यादा", "महंगा", "महँगा"],
            less: &["कम", "डिस्काउंट"],
            leave: &["रहने", "जाता", "जाती", "दूसर"],
            greet: &["नमस्ते", "नमस्कार", "हेलो", "हैलो", "राम"],
        },
        Lang::Ta => Lexicon {
            no: &["வேண்டாம்", "வேணாம்", "இல்லை", "இல்ல", "நோ"],
            no_ending: &["மாட்டேன்", "மாட்டேங்க", "முடியாது", "ாது", "வில்லை"],
            not_a_no: &["போது", "இப்போது", "எப்போது"],
            yes: &["சரி", "ஓகே", "ஆமா", "போகலாம்", "போலாம்"],
            much: &["ஜாஸ்தி", "அதிக"],
            less: &["குறை", "கம்மி", "கொறை", "டிஸ்கவுண்ட்"],
            leave: &["வேற", "வர்றேன்", "போறேன்", "கிளம்ப"],
            greet: &["வணக்கம்", "ஹலோ"],
        },
        Lang::Te => Lexicon {
            no: &["వద్దు", "లేదు", "కాదు", "నో", "ఇవ్వను", "ఇవ్వలేను", "రాను", "కుదరదు"],
            no_ending: &["లేను", "ివ్వను", "దరదు", "లేదు", "వద్దు"],
            not_a_no: &[],
            yes: &["సరే", "ఓకే", "అవును", "వెళ్దాం", "పదండి", "పద"],
            much: &["ఎక్కువ", "జాస్తి"],
            less: &["తగ్గ", "తక్కువ", "డిస్కౌంట్"],
            leave: &["వెళ్తాను", "వెళ్తున్నా", "వేరే"],
            greet: &["నమస్కారం", "నమస్తే", "హలో"],
        },
        Lang::Ml => Lexicon {
            no: &["വേണ്ട", "അല്ല", "നോ", "ഇല്ല"],
            no_ending: &["ല്ല"],
            not_a_no: &["നല്ല"],
            yes: &["ശരി", "ഓക്കേ", "ഓകെ", "ഓക്കെ", "പോകാം", "അതെ", "ആയിക്കോട്ടെ"],
            much: &["കൂടുതൽ", "ജാസ്തി"],
            less: &["കുറ", "ഡിസ്കൗണ്ട്"],
            leave: &["വേറെ", "പോകുന്നു", "പോവാ", "പോട്ടെ"],
            greet: &["നമസ്കാരം", "നമസ്തേ", "ഹലോ"],
        },
        Lang::Mr => Lexicon {
            no: &["नाही", "नको", "नाय", "नाहीये", "नो"],
            no_ending: &["णार नाही"],
            not_a_no: &[],
            yes: &["ठीक", "हो", "चला", "चालेल", "ओके", "बरं"],
            much: &["जास्त", "महाग"],
            less: &["कमी", "डिस्काउंट"],
            leave: &["राहू", "जातो", "जाते", "दुसर"],
            greet: &["नमस्कार", "नमस्ते", "हॅलो", "राम"],
        },
        Lang::Bn => Lexicon {
            no: &["না", "নয়", "নেই", "নো", "নাহ"],
            no_ending: &["বোনা", "বনা"],
            not_a_no: &["ভাবনা"],
            yes: &["ঠিক", "হ্যাঁ", "আচ্ছা", "চলুন", "চলো", "ওকে", "রাজি"],
            much: &["বেশি", "বেশী", "দামি"],
            less: &["কম", "ডিসকাউন্ট"],
            leave: &["থাক", "যাচ্ছি", "আসি", "অন্য"],
            greet: &["নমস্কার", "হ্যালো", "দাদা"],
        },
        Lang::Gu => Lexicon {
            no: &["ના", "નહીં", "નથી", "નહિ", "નો", "નઈ"],
            no_ending: &[],
            not_a_no: &[],
            yes: &["ઠીક", "હા", "ચાલો", "ચાલશે", "ઓકે", "બરાબર"],
            much: &["વધારે", "વધુ", "મોંઘ"],
            less: &["ઓછા", "ઓછું", "ઓછ", "ડિસ્કાઉન્ટ"],
            leave: &["રહેવા", "જાઉં", "બીજ"],
            greet: &["નમસ્તે", "નમસ્કાર", "કેમ", "હેલો"],
        },
        Lang::Pa => Lexicon {
            no: &["ਨਹੀਂ", "ਨਹੀ", "ਨਾ", "ਨਾਂ", "ਨੋ"],
            no_ending: &[],
            not_a_no: &[],
            yes: &["ਠੀਕ", "ਹਾਂ", "ਚਲੋ", "ਚੱਲੋ", "ਓਕੇ"],
            much: &["ਜ਼ਿਆਦਾ", "ਜਿਆਦਾ", "ਮਹਿੰਗ"],
            less: &["ਘੱਟ", "ਘਟ", "ਡਿਸਕਾਊਂਟ"],
            leave: &["ਰਹਿਣ", "ਜਾਂਦਾ", "ਜਾਂਦੀ", "ਹੋਰ"],
            greet: &["ਸਤ", "ਨਮਸਤੇ", "ਹੈਲੋ"],
        },
        Lang::Od => Lexicon {
            no: &["ନା", "ନାହିଁ", "ନାହିଂ", "ନୁହେଁ", "ନୋ"],
            no_ending: &["ନାହିଁ", "ବିନି", "ିନି"],
            not_a_no: &[],
            yes: &["ଠିକ", "ହଁ", "ଚାଲ", "ହଉ", "ଓକେ"],
            much: &["ଅଧିକ", "ବେଶି", "ଜାସ୍ତି"],
            less: &["କମ", "ଡିସକାଉଣ୍ଟ"],
            leave: &["ଥାଉ", "ଯାଉଛି", "ଅନ୍ୟ"],
            greet: &["ନମସ୍କାର", "ହେଲୋ"],
        },
        Lang::En => Lexicon {
            no: &["no", "not", "never", "nope", "cannot", "cant", "wont", "dont"],
            no_ending: &["n't"],
            not_a_no: &[],
            yes: &["yes", "ok", "okay", "fine", "deal", "sure"],
            much: &["too", "expensive", "costly"],
            less: &["less", "discount", "lower", "cheaper"],
            leave: &["bye", "leaving", "forget"],
            greet: &["hello", "hi", "hey", "good"],
        },
        // For the ear only: nobody on the street speaks it. The English words still count.
        #[allow(unreachable_patterns)] // Reached when the ear knows more than these eleven.
        _ => Lexicon { no: &[], no_ending: &[], not_a_no: &[], yes: &[], much: &[], less: &[], leave: &[], greet: &[] },
    }
}
