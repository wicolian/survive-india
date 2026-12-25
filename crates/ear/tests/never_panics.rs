//! The report runs inside the game on whatever comes back from the network. No
//! input may stop it, and what it says must stay inside its own limits.

use strict_ear::*;

const LANGS: [Lang; 23] = [
    Lang::Kn, Lang::Hi, Lang::Ta, Lang::Te, Lang::Ml, Lang::Mr, Lang::Bn, Lang::Gu, Lang::Pa, Lang::Od, Lang::En,
    Lang::Ne, Lang::Kok, Lang::Mai, Lang::Doi, Lang::Brx, Lang::Sa, Lang::As, Lang::Sd, Lang::Sat, Lang::Mni, Lang::Ur, Lang::Ks,
];

/// A small random source, so that a failure can be run again.
struct Dice(u64);

impl Dice {
    fn roll(&mut self, below: u32) -> u32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 33) as u32 % below.max(1)
    }

    fn text(&mut self) -> String {
        // The nine shared blocks, Ol Chiki, Meetei Mayek and Arabic.
        let block = match self.roll(13) {
            9 => 0x1C00,
            10 => 0xAB80,
            11 => 0x0600,
            12 => 0x0680,
            n => 0x0900 + 0x80 * n,
        };
        let len = self.roll(24);
        (0..len)
            .filter_map(|_| match self.roll(12) {
                0 => Some(' '),
                1 => char::from_u32(self.roll(0x11_0000)),
                2 => char::from_u32(0x20 + self.roll(0x60)),
                3 => ['\u{200C}', '\u{200D}', '₹', ',', '.', '।', '-', '\0'].get(self.roll(8) as usize).copied(),
                4 => char::from_u32(0x0900 + self.roll(0x500)),
                5 => char::from_u32(block + 0x4D),
                _ => char::from_u32(block + self.roll(0x80)),
            })
            .collect()
    }

    fn seconds(&mut self) -> f32 {
        match self.roll(12) {
            0 => f32::NAN,
            1 => f32::INFINITY,
            2 => -1.0,
            _ => self.roll(3000) as f32 / 100.0,
        }
    }
}

#[test]
fn any_text_and_any_answer_give_a_sound_report() {
    let mut d = Dice(0x5EED_1234_5678_9ABC);
    for round in 0..6_000 {
        let lang = LANGS[d.roll(LANGS.len() as u32) as usize];
        let line = d.text();
        let plan = plan(&line, lang);
        let mut heard = vec![];
        for turn in 0.. {
            let probes = next(&plan, &heard);
            if probes.is_empty() {
                break;
            }
            assert!(turn < 3, "more than 3 rounds for {line:?}");
            for p in probes {
                if let Some((start, end)) = p.span {
                    assert!(start >= 0.0 && end > start && end.is_finite(), "{p:?}");
                }
                assert!(p.keyterms.len() <= 50 && p.keyterms.iter().all(|k| k.chars().count() <= 64));
                // Some listens fail. The caller gives those back with no text.
                let text = match d.roll(8) {
                    0 => String::new(),
                    1..=3 => line.clone(),
                    _ => d.text(),
                };
                let words = if p.times {
                    text.split(' ').map(|w| HeardWord { text: w.into(), start: d.seconds(), end: d.seconds() }).collect()
                } else {
                    vec![]
                };
                heard.push(ProbeResult { id: p.id, text, words });
            }
            // An answer to a listen that nobody asked for.
            if d.roll(10) == 0 {
                heard.push(ProbeResult { id: d.roll(400), text: d.text(), words: vec![] });
            }
        }
        let r = report(&plan, &heard);
        assert!(r.score <= 100);
        assert_eq!(r.words.len(), plan.words.len(), "round {round}: {line:?}");
        for w in &r.words {
            assert_eq!(w.slip.is_some(), w.verdict == Verdict::Slip, "{w:?}");
            assert!(w.start.is_finite() && w.end.is_finite() && w.end >= w.start);
            if let Some(s) = &w.slip {
                assert!(!s.at.is_empty() && s.at.iter().all(|&a| (a as usize) < w.aksharas.len()), "{w:?}");
            }
        }
        let _ = (roman(&line, lang), aksharas(&line, lang));
    }
}

#[test]
fn a_very_long_line_is_answered_quickly() {
    let line = "ಹಳ್ಳಿ".repeat(3000) + &" ಹಳ್ಳಿ".repeat(3000);
    let plan = plan(&line, Lang::Kn);
    let whole = ProbeResult { id: 0, text: line, words: vec![] };
    let clock = std::time::Instant::now();
    report(&plan, &[whole]);
    assert!(clock.elapsed().as_secs() < 5, "{:?}", clock.elapsed());
}
