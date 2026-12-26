//! Puts two words side by side, sound by sound, and names what differs.

use crate::arabic;
use crate::script::{read, Class};
use crate::settings::settings;
use crate::sound::*;
use crate::{Lang, SlipKind};
use serde::Serialize;

/// One sound that differs.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Difference {
    pub kind: SlipKind,
    /// Index of the akshara of the meant word.
    pub at: u32,
    /// How far apart the two sounds are. 0.3 is one feature, 1 is another sound.
    pub cost: f32,
}

/// How a heard word compares with the meant word.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Comparison {
    /// What differs, in the order it is said. Empty when the two sound the same.
    pub differences: Vec<Difference>,
    /// The sum of all costs, with the free variants that `differences` leaves out.
    pub cost: f32,
    /// The cost for each sound of the longer word: 0 is the same, near 1 is
    /// another word.
    pub distance: f32,
}

impl Comparison {
    /// The two words sound the same, whatever the spelling.
    pub fn same(&self) -> bool {
        self.differences.is_empty() && self.distance < 0.34
    }

    /// The heard word is a near word: one or two sounds are off by a feature or two.
    pub fn near(&self) -> bool {
        (1..=2).contains(&self.differences.len()) && self.cost <= 1.25 && self.distance <= 0.34
    }

    /// The kind that explains most of the difference, and every akshara it touches.
    pub fn slip(&self) -> Option<(SlipKind, Vec<u32>)> {
        let main = self.differences.iter().fold(None::<&Difference>, |best, d| match best {
            Some(b) if b.cost >= d.cost => Some(b),
            _ => Some(d),
        })?;
        let mut at: Vec<u32> = self.differences.iter().map(|d| d.at).collect();
        at.dedup();
        Some((main.kind, at))
    }

    pub(crate) fn same_as_meant() -> Self {
        Comparison { differences: vec![], cost: 0.0, distance: 0.0 }
    }

    fn unrelated() -> Self {
        Comparison { differences: vec![Difference { kind: SlipKind::Other, at: 0, cost: 1.0 }], cost: 9.0, distance: 1.0 }
    }
}

/// Compares the meant word with the heard word by sound.
///
/// Spelling variants of one sound do not count. When one of the two is written
/// in Latin letters ("Majestic"), only the rough shape can be compared: the
/// answer is then "the same" or "another word", never a near word.
pub fn compare(meant: &str, heard: &str, lang: Lang) -> Comparison {
    compare_seams(meant, heard, lang, false, false)
}

/// The same for a piece of a longer answer. Words run together when they are
/// spoken: the last vowel of one melts into the next, and a word that starts with
/// a vowel takes over the consonant before it ("haaLu aagide", "haaLaagide").
/// `before` and `after` say on which side the answer went on; there, that melting
/// is forgiven.
pub(crate) fn compare_seams(meant: &str, heard: &str, lang: Lang, before: bool, after: bool) -> Comparison {
    let same = Comparison::same_as_meant();
    let (a, b) = (phones(meant, lang), phones(heard, lang));
    if has_foreign(meant, lang) || has_foreign(heard, lang) || a.is_empty() || b.is_empty() {
        let (x, y) = (shape(meant, lang), shape(heard, lang));
        return if !x.is_empty() && close_shapes(&x, &y) { same } else { Comparison::unrelated() };
    }
    let (mut a, mut b) = (a, b);
    if is_dravidian(lang) {
        drop_echo_vowel(&mut a, &b);
        drop_echo_vowel(&mut b, &a);
    }
    if settings(lang).nasal_or_n {
        n_to_nasal(&mut a);
        n_to_nasal(&mut b);
    }
    let loan = loan_in_o(&a, lang);
    if loan {
        one_english_a(&mut a);
        one_english_a(&mut b);
    }
    let is_vowel = |p: Option<&Phone>| matches!(p.map(|p| p.sound), Some(Sound::V { .. }));
    if before && is_vowel(a.first()) && !is_vowel(b.first()) && b.len() > 1 {
        b.remove(0);
    }
    let mut c = align(&a, &b, lang);
    let last = a.last().map_or(0, |p| p.at);
    let melts = |kind: SlipKind| kind == SlipKind::Length || kind == SlipKind::Vowel && settings(lang).vowels_melt;
    if after && c.differences.last().is_some_and(|d| d.at == last && melts(d.kind)) {
        c.cost -= c.differences.pop().map_or(0.0, |d| d.cost);
    }
    if loan {
        let loose = |d: &Difference| matches!(d.kind, SlipKind::Length | SlipKind::Double);
        c.cost -= c.differences.iter().filter(|d| loose(d)).map(|d| d.cost).sum::<f32>();
        c.differences.retain(|d| !loose(d));
        c.distance = c.cost / a.len().max(b.len()) as f32;
    }
    c
}

/// Tomato, auto, photo: Kannada and Telugu have no words of their own that end like this. ಟೊಮೆಟೊ and ಟೊಮೇಟೊ are one
/// word, and nobody agrees on what is long in it.
fn loan_in_o(word: &[Phone], lang: Lang) -> bool {
    let [.., t, o] = word else { return false };
    matches!(lang, Lang::Kn | Lang::Te)
        && matches!(o.sound, Sound::V { q: Quality::O, .. })
        && matches!(t.sound, Sound::C { place: Place::Retroflex, manner: Manner::Stop, voiced: false, long: false, .. })
}

/// The "a" of "bank" has no letter here. ಟೊಮ್ಯಾಟೊ writes it as y with aa, ಟೊಮೇಟೊ as ee: both become ee.
fn one_english_a(word: &mut Vec<Phone>) {
    let writes_a = |p: &[Phone]| {
        matches!(p[0].sound, Sound::C { .. })
            && matches!(p[1].sound, Sound::C { place: Place::Palatal, manner: Manner::Glide, .. })
            && matches!(p[2].sound, Sound::V { q: Quality::A, long: true, .. })
    };
    while let Some(i) = word.windows(3).position(writes_a) {
        word.remove(i + 1);
        if let Sound::V { q, .. } = &mut word[i + 1].sound {
            *q = Quality::E;
        }
    }
}

/// The south ends a borrowed word in a consonant or in a short u, as it likes:
/// "bas" and "bassu" are one word. Takes the ending off `long` when `short`
/// ends in the bare consonant.
fn drop_echo_vowel(long: &mut Vec<Phone>, short: &[Phone]) {
    let bare = matches!(short.last().map(|p| p.sound), Some(Sound::C { manner, .. }) if manner != Manner::Nasal);
    if bare && long.len() > 2 && matches!(long.last().map(|p| p.sound), Some(Sound::V { q: Quality::U, long: false, .. })) {
        long.pop();
        if let Some(Phone { sound: Sound::C { long, .. }, .. }) = long.last_mut() {
            *long = false;
        }
    }
}

/// Turns a vowel with n before s or sh into a nasal vowel.
fn n_to_nasal(ps: &mut Vec<Phone>) {
    let mut i = 1;
    while i < ps.len() {
        let n = matches!(ps[i].sound, Sound::C { place: Place::Dental, manner: Manner::Nasal, long: false, .. });
        let silent = matches!(ps.get(i + 1).map(|p| p.sound), Some(Sound::V { inherent: true, nasal: false, .. }));
        let next = ps.get(i + 1 + silent as usize).map(|p| p.sound);
        if n && matches!(next, Some(Sound::C { manner: Manner::Sibilant, .. })) {
            if let Sound::V { nasal, .. } = &mut ps[i - 1].sound {
                *nasal = true;
                ps.drain(i..i + 1 + silent as usize);
            }
        }
        i += 1;
    }
}

fn has_foreign(s: &str, lang: Lang) -> bool {
    s.chars().any(|c| matches!(read(c, lang).class, Class::Foreign | Class::Digit))
}

/// Longest word that is compared sound by sound. A real word is far below it.
const MAX_PHONES: usize = 200;

fn align(a: &[Phone], b: &[Phone], lang: Lang) -> Comparison {
    let (a, b) = (&a[..a.len().min(MAX_PHONES)], &b[..b.len().min(MAX_PHONES)]);
    let (n, m) = (a.len(), b.len());
    let w = m + 1;
    let mut cost = vec![0f32; (n + 1) * w];
    for i in 1..=n {
        cost[i * w] = cost[(i - 1) * w] + gap(a, i - 1, lang).0;
    }
    for j in 1..=m {
        cost[j] = cost[j - 1] + added(b, j - 1, lang).0;
    }
    for i in 1..=n {
        for j in 1..=m {
            let swap = cost[(i - 1) * w + j - 1] + swap(a, i - 1, b, j - 1, lang).0;
            let drop = cost[(i - 1) * w + j] + gap(a, i - 1, lang).0;
            let add = cost[i * w + j - 1] + added(b, j - 1, lang).0;
            cost[i * w + j] = swap.min(drop).min(add);
        }
    }
    // Walk back and collect what differs.
    let (mut i, mut j) = (n, m);
    let mut differences = vec![];
    let close = |x: f32, y: f32| (x - y).abs() < 1e-3;
    while i > 0 || j > 0 {
        let here = cost[i * w + j];
        let (step, kind, at);
        if i > 0 && j > 0 && close(here, cost[(i - 1) * w + j - 1] + swap(a, i - 1, b, j - 1, lang).0) {
            (step, kind) = swap(a, i - 1, b, j - 1, lang);
            at = a[i - 1].at;
            (i, j) = (i - 1, j - 1);
        } else if i > 0 && close(here, cost[(i - 1) * w + j] + gap(a, i - 1, lang).0) {
            (step, kind) = gap(a, i - 1, lang);
            at = a[i - 1].at;
            i -= 1;
        } else {
            (step, kind) = added(b, j - 1, lang);
            at = a[i.saturating_sub(1).min(n - 1)].at;
            j -= 1;
        }
        if let Some(kind) = kind {
            differences.push(Difference { kind, at, cost: step });
        }
    }
    differences.reverse();
    let total = cost[n * w + m];
    Comparison { differences, cost: total, distance: total / n.max(m) as f32 }
}

type Cost = (f32, Option<SlipKind>);

/// The cost of one sound in the place of another. `None` as the kind: the two
/// are free variants in this language, and nobody made a slip.
fn swap(a: &[Phone], i: usize, b: &[Phone], j: usize, lang: Lang) -> Cost {
    use {Manner::*, Place::*};
    let (x, y) = (a[i].sound, b[j].sound);
    if x == y {
        return (0.0, None);
    }
    match (x, y) {
        (
            Sound::C { place: p, manner: m, voiced: v, puff: h, long: l },
            Sound::C { place: q, manner: k, voiced: w, puff: g, long: o },
        ) => {
            let mut cost = 0.0;
            let mut kind = None;
            let mut add = |c: f32, k: SlipKind| {
                // The largest feature gives the slip its name.
                if kind.is_none_or(|(old, _)| c > old) {
                    kind = Some((c, k));
                }
                cost += c;
            };
            if m != k {
                match (m, k) {
                    (Curl, Lateral) | (Lateral, Curl) => add(0.35, SlipKind::Retroflex),
                    // A flapped D against D: the spelling is loose, the slip is not real.
                    (Tap, Stop) | (Stop, Tap) if p == Retroflex && q == Retroflex && v && w => {}
                    // The same for Bodo and Assamese, where the D itself is said with the tongue at the teeth.
                    (Tap, Stop) | (Stop, Tap) if matches!(lang, Lang::Brx | Lang::As) && matches!((p, q), (Retroflex, Dental) | (Dental, Retroflex)) && v && w => {}
                    (Tap, Trill) | (Trill, Tap) => add(0.3, SlipKind::Other),
                    // ph and f trade places in every Indian language.
                    (Stop, Fricative) | (Fricative, Stop) if p == Labial && q == Labial && !v && !w => {}
                    // "jamiin" for "zamiin": many people have no z.
                    (Sibilant, Stop) | (Stop, Sibilant) if matches!(lang, Lang::Ur | Lang::Ks) && matches!((p, q), (Dental, Palatal) | (Palatal, Dental)) && v && w => add(0.4, SlipKind::Sibilant),
                    (Sibilant, Stop) | (Stop, Sibilant) if p != Labial && q != Labial && !v && !w => add(0.6, SlipKind::Sibilant),
                    // Nepali and Maithili say many a written v as b, but not as bh.
                    (Stop, Glide) | (Glide, Stop) if matches!(lang, Lang::Ne | Lang::Mai) && p == Labial && q == Labial && v && w && !h && !g => {}
                    // Assamese speakers mix kh with the sound of its three s letters. Not gh.
                    (Stop, Fricative) | (Fricative, Stop) if lang == Lang::As && p == Velar && q == Velar && (h || g) && !v && !w => {}
                    (Nasal, _) | (_, Nasal) => add(0.9, SlipKind::Nasal),
                    _ => add(1.0, SlipKind::Other),
                }
            } else if p != q {
                let curled = (p == Retroflex) != (q == Retroflex);
                let front = matches!((p, q), (Dental, _) | (_, Dental));
                match m {
                    Sibilant => add(0.3, SlipKind::Sibilant),
                    // These four write the nasal before a consonant in many ways, and say one: "ghanTaa".
                    Nasal if matches!(lang, Lang::Ne | Lang::Mai | Lang::Brx | Lang::As) && hard_follows(a, i) && hard_follows(b, j) => {}
                    // The sign for a nasal before s, h, v, y, r and l is any nasal: सन्सार, सम्विधान.
                    Nasal if matches!(lang, Lang::Ne | Lang::Mai) && (p == Velar || q == Velar) && consonant_follows(a, i) && consonant_follows(b, j) => {}
                    // The flapped D and r are one sound there.
                    Tap if matches!(lang, Lang::Mai | Lang::Brx | Lang::As) => {}
                    // Speech-to-text wrote one for the other for a real speaker of Santali. Nobody has told us yet if they are two sounds.
                    Tap if lang == Lang::Sat => {}
                    // Urdu has no letter for a nasal at the place of k, c or T, so that side is the sign ں before
                    // a stop, and ن is the other way to write it: کیوں کہ and کیونکہ.
                    Nasal if arabic::reads(lang) && front && (stop_after(a, i, None) && stop_after(b, j, None)) => {
                        if p == Labial || q == Labial {
                            // n before b is said m: گنبد. But the script does not show if a vowel stands between
                            // the two, so this is a doubt and no proof, and at the start of a word a vowel does.
                            let doubt = i > 0 && j > 0 && stop_after(a, i, Some(Labial)) && stop_after(b, j, Some(Labial));
                            add(if doubt { 0.55 } else { 0.45 }, SlipKind::Nasal);
                        }
                    }
                    Nasal if curled && front => add(0.35, SlipKind::Retroflex),
                    // Which nasal stands before a stop follows from the stop.
                    Nasal if stop_follows(a, i) && stop_follows(b, j) => {}
                    // ಙ and ಞ are never told apart, not even in spelling.
                    Nasal if matches!((p, q), (Velar | Palatal, Velar | Palatal)) => {}
                    Nasal => add(0.45, SlipKind::Nasal),
                    Stop | Lateral | Tap if curled && front => add(0.35, SlipKind::Retroflex),
                    _ => add(1.0, SlipKind::Other),
                }
            }
            // Dogri writes a tone with gh, jh, dh and bh: "gh" is said k or g. The ear
            // does not hear tones, so such a letter is right against its whole row. The
            // flapped "Rh" of "paRhnaa" is such a letter too.
            let tone = lang == Lang::Doi && m == k && matches!(m, Stop | Tap) && (v && h || w && g);
            // Santali shuts off the last stop of a word, and then k and g are one sound.
            let checked = lang == Lang::Sat && m == Stop && i + 1 == a.len() && j + 1 == b.len();
            if v != w && m == k && !tone && !checked {
                add(0.4, SlipKind::Voicing);
            }
            // Many Konkani speakers leave out the puff. In Bodo it only follows the voice.
            if h != g && m == k && !tone && !matches!(lang, Lang::Kok | Lang::Brx) {
                add(0.3, SlipKind::Aspiration);
            }
            // No word starts with a double sound, and a double r is only a way to spell.
            // Sindhi has no double sounds: one is only longer after a short vowel.
            // Assamese has an old spelling with a double letter after r, and a new one without.
            let after_r = |ps: &[Phone], i: usize| i > 0 && matches!(ps[i - 1].sound, Sound::C { manner: Tap, .. });
            let old_spelling = lang == Lang::As && after_r(a, i) && after_r(b, j);
            if l != o && i > 0 && !matches!(m, Tap | Trill) && lang != Lang::Sd && !old_spelling {
                add(0.35, SlipKind::Double);
            }
            (cost, kind.map(|(_, k)| k))
        }
        (
            Sound::V { q, long, nasal, inherent },
            Sound::V { q: r, long: long_b, nasal: nasal_b, inherent: inherent_b },
        ) => {
            use Quality::*;
            // Kashmiri marks its many vowels in many ways, and speech-to-text picks another way each time.
            if lang == Lang::Ks && nasal == nasal_b {
                return (0.1, None);
            }
            // Inside a word the Urdu letter ی is i and e. Only a word that is written in two parts shows e there: کے لیے and کیلئے.
            let inside = i + 1 < a.len() && j + 1 < b.len();
            if lang == Lang::Ur && nasal == nasal_b && inside && matches!((q, r), (I, E) | (E, I)) {
                return (0.1, None);
            }
            // The small alef of Urdu: a long a that most text leaves out.
            if q == r && nasal == nasal_b && (long && inherent || long_b && inherent_b) {
                return (0.1, None);
            }
            let mut cost = 0.0;
            let mut kind = None;
            if q != r {
                let (c, k) = match (q, r) {
                    // The inherent vowel of Bengali is written with and without its sign.
                    (Round, O) | (O, Round) if matches!(lang, Lang::Bn | Lang::As) => (0.1, None),
                    // Odia and Bengali: the inherent vowel against a is the first
                    // contrast that an outsider loses.
                    (Round, A) | (A, Round) => (0.35, Some(SlipKind::Vowel)),
                    (I, E) | (E, I) | (U, O) | (O, U) => (0.5, Some(SlipKind::Vowel)),
                    (E, Ai) | (Ai, E) | (O, Au) | (Au, O) | (A, Ai) | (Ai, A) | (A, Au) | (Au, A) => (0.45, Some(SlipKind::Vowel)),
                    _ => (0.7, Some(SlipKind::Vowel)),
                };
                cost += c;
                kind = k;
            } else if long != long_b {
                // The last vowel of a word is often said short.
                let last = i + 1 == a.len() && j + 1 == b.len();
                // And it is stretched when the speaker calls out or hesitates: "aNNaa!".
                // In the south both happen all the time, to native speakers too.
                let not_first = a[..i].iter().any(|p| matches!(p.sound, Sound::V { .. }));
                if last && (not_first && (long_b || is_dravidian(lang)) || matches!(q, I | U) && !is_dravidian(lang)) {
                    cost += 0.1;
                } else {
                    cost += 0.35;
                    kind = Some(SlipKind::Length);
                }
            }
            // Speech-to-text itself writes and drops this sign in these three: कें and के.
            let loose = matches!(lang, Lang::Kok | Lang::As | Lang::Doi) && i + 1 == a.len() && j + 1 == b.len();
            if nasal != nasal_b && loose {
                cost += 0.1;
            } else if nasal != nasal_b {
                cost += 0.3;
                kind = kind.or(Some(SlipKind::Nasal));
            }
            (cost, kind)
        }
        _ => (2.5, Some(SlipKind::Other)),
    }
}

fn stop_follows(ps: &[Phone], i: usize) -> bool {
    matches!(ps.get(i + 1).map(|p| p.sound), Some(Sound::C { manner: Manner::Stop, .. }))
}

/// The next letter is a stop, at this place in the mouth. Urdu and Kashmiri do not show if a vowel stands
/// between two consonants, so this looks past a vowel that is not written.
fn stop_after(ps: &[Phone], i: usize, at: Option<Place>) -> bool {
    let hidden = matches!(ps.get(i + 1).map(|p| p.sound), Some(Sound::V { inherent: true, long: false, .. }));
    matches!(ps.get(i + 1 + hidden as usize).map(|p| p.sound), Some(Sound::C { place, manner: Manner::Stop, .. }) if at.is_none_or(|x| x == place))
}

/// A stop, or one of the letters that Bodo and Assamese say as s or z.
fn hard_follows(ps: &[Phone], i: usize) -> bool {
    matches!(ps.get(i + 1).map(|p| p.sound), Some(Sound::C { manner: Manner::Stop | Manner::Sibilant, .. }))
}

fn consonant_follows(ps: &[Phone], i: usize) -> bool {
    matches!(ps.get(i + 1).map(|p| p.sound), Some(Sound::C { .. }))
}

/// The cost of a sound that only the heard word has.
///
/// Spoken Kannada drops a short vowel inside a word: "hoogbeeku", "aaytu".
/// Speech-to-text writes the book form: "hoogabeeku", "aayitu".
fn added(ps: &[Phone], i: usize, lang: Lang) -> Cost {
    let short = matches!(ps[i].sound, Sound::V { q: Quality::A | Quality::I | Quality::U, long: false, nasal: false, .. });
    let inside = i > 1 && i + 1 < ps.len() && !vowel_at(ps, i - 1) && !vowel_at(ps, i + 1);
    if lang == Lang::Kn && short && inside { (0.15, None) } else { gap(ps, i, lang) }
}

/// The cost of a sound that only one of the two words has.
fn gap(ps: &[Phone], i: usize, lang: Lang) -> Cost {
    let last = i + 1 == ps.len();
    match ps[i].sound {
        Sound::V { nasal: false, .. } if lang == Lang::Ks => (0.1, None),
        // North Indian spelling keeps vowels that nobody says.
        Sound::V { inherent: true, .. } if has_silent_a(lang) => (0.1, None),
        // "bas" and "bassu", "maarkeT" and "maarkeTTu".
        Sound::V { q: Quality::U, long: false, .. } if last && is_dravidian(lang) => (0.2, None),
        // Sindhi ends most words in a short vowel. It is weak, and not always written.
        // Only a, i and u: the e and o of "jee" and "joo" are grammar.
        Sound::V { q: Quality::A | Quality::I | Quality::U, long: false, .. } if last && i > 0 && lang == Lang::Sd => (0.2, None),
        // Tamil writes the first sound of the next word at the end of this one:
        // "paLLip paaTam". It is not heard as a sound of its own.
        Sound::C { manner: Manner::Stop, voiced: false, .. } if last && i > 0 && lang == Lang::Ta => (0.1, None),
        // Manipuri has no closed form for the letters r and s. At the end of a word nobody
        // can see if the inherent vowel is said.
        Sound::V { inherent: true, .. } if last && i > 0 && lang == Lang::Mni && matches!(ps[i - 1].sound, Sound::C { manner: Manner::Tap | Manner::Sibilant, .. }) => (0.1, None),
        // Two words run together lose the vowel at the seam: "haaLu aagide" is
        // said "haaLaagide". Santali and Manipuri write "ai" as two vowels, and there it is no seam.
        Sound::V { long: false, nasal: false, .. } if vowel_at(ps, i + 1) && !matches!(lang, Lang::Sat | Lang::Mni) => (0.15, None),
        Sound::V { .. } => (0.7, Some(SlipKind::Vowel)),
        // A glide between two vowels, or before the first one, comes by itself.
        Sound::C { manner: Manner::Glide, .. } if i == 0 || vowel_at(ps, i.wrapping_sub(1)) && vowel_at(ps, i + 1) => (0.25, None),
        Sound::C { manner: Manner::Nasal, .. } => (0.5, Some(SlipKind::Nasal)),
        // Dogri has no h sound. The letter marks a tone.
        // Urdu writes "jagah" and says "jaga". The same for the many last h letters of Kashmiri.
        Sound::C { place: Place::Glottal, .. } if last && i > 0 && matches!(lang, Lang::Ur | Lang::Ks) => (0.1, None),
        Sound::C { place: Place::Glottal, .. } if lang == Lang::Doi => (0.1, None),
        Sound::C { place: Place::Glottal, .. } => (0.6, Some(SlipKind::Aspiration)),
        _ => (1.0, Some(SlipKind::Other)),
    }
}

fn vowel_at(ps: &[Phone], i: usize) -> bool {
    matches!(ps.get(i).map(|p| p.sound), Some(Sound::V { .. }))
}

// Rough shapes, for words that one side writes in Latin letters.

/// One letter for each family of consonants. Vowels are left out.
pub(crate) fn shape(word: &str, lang: Lang) -> Vec<u8> {
    let mut out: Vec<u8> = vec![];
    if has_foreign(word, lang) {
        let low: Vec<char> = word.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect();
        for (i, c) in low.iter().enumerate() {
            let next = low.get(i + 1);
            let soft = matches!(next, Some('e' | 'i' | 'y'));
            let class = match c {
                'c' if next == Some(&'h') || soft => b's',
                'k' | 'c' | 'q' | 'x' => b'k',
                'g' if soft => b's',
                'g' => b'k',
                's' | 'z' | 'j' => b's',
                't' | 'd' => b't',
                'p' | 'b' | 'f' | 'v' | 'w' => b'p',
                'm' | 'n' => b'n',
                'l' => b'l',
                'r' => b'r',
                d if d.is_ascii_digit() => *d as u8,
                _ => continue,
            };
            out.push(class);
        }
    } else {
        for p in phones(word, lang) {
            let Sound::C { place, manner, .. } = p.sound else { continue };
            out.push(match (manner, place) {
                (Manner::Sibilant, _) | (Manner::Stop, Place::Palatal) | (Manner::Fricative, Place::Velar) => b's',
                (Manner::Stop, Place::Velar) => b'k',
                (Manner::Stop, Place::Retroflex | Place::Dental) => b't',
                (Manner::Stop | Manner::Fricative | Manner::Glide, Place::Labial) => b'p',
                (Manner::Nasal, _) => b'n',
                (Manner::Lateral | Manner::Curl, _) => b'l',
                (Manner::Tap | Manner::Trill, _) => b'r',
                _ => continue,
            });
        }
    }
    out.dedup();
    out
}

fn close_shapes(x: &[u8], y: &[u8]) -> bool {
    let (x, y) = (&x[..x.len().min(MAX_PHONES)], &y[..y.len().min(MAX_PHONES)]);
    let mut row: Vec<usize> = (0..=y.len()).collect();
    for (i, a) in x.iter().enumerate() {
        let mut diag = row[0];
        row[0] = i + 1;
        for (j, b) in y.iter().enumerate() {
            let next = (diag + (a != b) as usize).min(row[j] + 1).min(row[j + 1] + 1);
            diag = std::mem::replace(&mut row[j + 1], next);
        }
    }
    row[y.len()] * 4 <= x.len().max(y.len())
}
