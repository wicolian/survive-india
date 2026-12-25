//! The first look at a photo: Parse is ready about a second after it gets the photo, long before the lesson.

use crate::call::{price, Get};
use crate::{script, writes, Error, Reach};
use sarvam::{Cost, Transport};
use serde::{Deserialize, Serialize};
use strict_ear::{roman, Lang};

const MOST_LINES: usize = 8;
const LONGEST_LINE: usize = 80;
/// The reader needs this many pixels for one row of a table. The menu in `fixtures/photos` has 13, and 7 of its 11 paid
/// readings were useless: only the English column, or Kannada letters taken for Telugu. (Three of the 11 had the photo
/// drawn larger. That does not help.) Between 13 and this number nothing is measured.
const ROW: usize = 16;

/// A line for the seconds before the lesson. It has no meaning yet, and the lesson replaces it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Look {
    pub text: String,
    pub roman: String,
}

/// One block of a Parse answer.
#[derive(Deserialize)]
struct Block {
    layout_tag: String,
    text: String,
}

impl<T: Transport + Get> Reach<T> {
    pub(crate) async fn glance(&self, photo: &[u8], kind: &str, lang: Lang, until: u64) -> Result<(Vec<Look>, Cost), Error> {
        #[derive(Deserialize)]
        struct Raw {
            documents: Vec<Document>,
        }
        #[derive(Deserialize)]
        struct Document {
            pages: Vec<Page>,
        }
        #[derive(Deserialize)]
        struct Page {
            blocks: Vec<Block>,
        }
        let fields = [("language", crate::code(lang)), ("output_format", "md")];
        let raw: Raw = self.document("parse", &fields, photo, kind, 600, until).await?;
        let blocks: Vec<Block> = raw.documents.into_iter().flat_map(|d| d.pages).flat_map(|p| p.blocks).collect();
        let blocks: Vec<(&str, &str)> = blocks.iter().map(|b| (b.layout_tag.as_str(), b.text.as_str())).collect();
        // The long reading would take 30 seconds more, and then it guesses.
        if small(&blocks, lang, size(photo)) {
            return Err(Error::Unclear);
        }
        let looks = written(&blocks, lang).into_iter().map(|text| Look { roman: roman(&text, lang), text });
        Ok((looks.collect(), price(500)))
    }
}

/// A long table in two languages, in a photo with too few pixels for its rows.
fn small(blocks: &[(&str, &str)], lang: Lang, size: Option<usize>) -> bool {
    let has = |text: &str, l: Lang| text.chars().any(|c| script(c) == Some(l));
    let table = |text: &str| {
        let cells = || text.split("<td>").skip(1).map(|c| c.split('<').next().unwrap_or_default());
        let rows = text.matches("<tr").count();
        rows >= 8 && cells().any(|c| has(c, writes(lang))) && cells().any(|c| has(c, Lang::En)) && size.is_some_and(|s| s < rows * ROW)
    };
    blocks.iter().any(|(tag, text)| *tag == "table" && table(text))
}

/// The longer side of the picture, in pixels. The longer one, because a phone can store a photo that lies on its side.
fn size(photo: &[u8]) -> Option<usize> {
    let two = |at: usize| Some(u16::from_be_bytes(photo.get(at..at + 2)?.try_into().ok()?) as usize);
    if photo.starts_with(&[0x89, b'P', b'N', b'G']) {
        let four = |at: usize| Some(two(at)? << 16 | two(at + 2)?);
        return Some(four(16)?.max(four(20)?));
    }
    // A JPEG is a chain of parts. The one that starts a frame holds the size.
    let mut at = 2;
    loop {
        match (photo.get(at)?, photo.get(at + 1)?) {
            (0xFF, 0xFF) => at += 1,
            (0xFF, 0xC0..=0xC3 | 0xC5..=0xC7 | 0xC9..=0xCB | 0xCD..=0xCF) => return Some(two(at + 5)?.max(two(at + 7)?)),
            (0xFF, _) => at += 2 + two(at + 2)?,
            _ => return None,
        }
    }
}

/// The lines that are on the sign, out of what Parse says about the photo.
///
/// A printed sign comes as text. A sign in a street scene comes as an "image" with a description in our own language: only
/// what it quotes or lists is on the sign. The columns of a menu in two languages come out mixed, so a table waits for the
/// lesson.
pub fn written(blocks: &[(&str, &str)], lang: Lang) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for (tag, text) in blocks {
        for line in text.lines() {
            let found = match *tag {
                "table" => vec![],
                "image" => quoted(line).or_else(|| listed(line)).unwrap_or_default(),
                _ => vec![line],
            };
            for line in found {
                let line = line.split_whitespace().collect::<Vec<_>>().join(" ");
                let line = line.trim_end_matches([',', '.']).to_string();
                let ours = line.chars().filter(|c| script(*c) == Some(writes(lang))).count();
                if ours >= 2 && line.chars().count() <= LONGEST_LINE && !out.iter().any(|l| l.contains(&line)) {
                    out.push(line);
                }
            }
        }
    }
    out.truncate(MOST_LINES);
    out
}

/// What stands between quotation marks. Nothing when the line has none.
fn quoted(line: &str) -> Option<Vec<&str>> {
    let parts: Vec<&str> = line.split(['"', '“', '”', '\'', '‘', '’']).collect();
    (parts.len() >= 3).then(|| parts.into_iter().skip(1).step_by(2).collect())
}

/// "- Bottom: words" gives the words.
fn listed(line: &str) -> Option<Vec<&str>> {
    let line = line.trim().strip_prefix(['-', '*', '•'])?;
    Some(vec![line.split_once(": ").map_or(line, |(_, words)| words)])
}
