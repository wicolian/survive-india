# The 12 other languages: what stops the ear

Saaras v4 also writes Assamese, Urdu, Nepali, Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili and Dogri. **Since 26 Dec 2026 the ear hears ten of them: Nepali, Konkani, Maithili, Dogri, Bodo, Sanskrit, Assamese, Sindhi, Santali and Manipuri. Nobody has scored the ear on them** (see [how it works](../../docs/ear/how-it-works.md)). It does not know Urdu and Kashmiri yet. The rest of this page is the list from before that work, with the scripts filled in after a test. It comes from reading the code at commit `7819df9` and from free local runs. No speech was tested, and no speaker of these languages has checked the sound rules below.

## What happens today

We gave the ear a line and the same line as the answer of Saaras. The ear was told "Hindi" (or "Bengali" for Assamese), because the real codes do not exist in it.

| Script of the line | Verdict on a line that is the same | Why |
|---|---|---|
| Devanagari (tried with Nepali) | all `ok` | the ear reads this script |
| Bengali script (tried with Assamese) | all `ok`, and বৰ heard as বড় is a `slip` | the ear reads this script |
| Arabic script (tried with Urdu) | **all `unsure`** | the ear cannot read one letter, so a word is not even the same as itself |
| Ol Chiki (tried with Santali) | **all `unsure`** | the same |
| Meetei Mayek (one word only, tried with Manipuri) | compare says "not the same" for another vowel, and gives no kind | the same |

So a new code alone is enough for no language with a new script.

## The blockers

| Blocker | Where | What it takes | No change for the 10? |
|---|---|---|---|
| Fixed list of 11 codes | `Lang` in `api.rs`, `known.rs`, `script.rs`, `prices.rs`, the wasm error text, and the packages (TypeScript, Python, MCP) | 12 names in each list. The edge has its own list | Yes. New names only |
| The price book has room for 11 languages | `BOOKS` in `prices.rs` | Make it larger. Without this, a new language stops the program | Yes |
| Prices need number words | `words_of` in `prices.rs` | An empty book first: digits work, number words do not. Then a book for each language, from a source | Yes |
| Letters of three scripts | `read()` in `script.rs`, `consonant` and `vowel` in `sound.rs` | Ol Chiki and Meetei Mayek: one small table each, because they write their vowels. Arabic script: a new reader (see below) | Yes, if the new readers run only for the new scripts |
| Sound rules of each language | `sound.rs`, `compare.rs` | One line for each rule (see below) | Yes, if each rule names its language |
| Roman spelling | `roman.rs` | Works from the sounds, so it follows from the reader. The silent last vowel is a list of languages | Yes |
| Near-word list | `known.txt`, made from `content/pairs` | Nothing at first. The ear works without it, with the stricter rule of three listens. A list needs word pairs from content | Yes |
| Rivals (the near words the ear gives to Saaras) | `rivals.rs` | Devanagari and Bengali script work. The other three scripts need their own swap table. Without it the ear has fewer ways to hear a slip | Yes |
| "Same word in book form" | `added()` in `compare.rs` | Nothing. It is for Kannada only | Yes |

## Language by language

| Language | Script to expect | Work after the code exists | Size |
|---|---|---|---|
| Nepali, Maithili | Devanagari | Choose if short and long i, u count. Start with "no" | small |
| Konkani | Devanagari | Start from the Marathi rules | small |
| Dogri | Devanagari | Tone is not judged: say so | small |
| Bodo | Devanagari | Tone is not judged: say so | small |
| Sanskrit | Devanagari | The last vowel is spoken, so take it out of the "silent vowel" rule. The ear drops a last visarga (रामः and राम are the same for it today): this must change for Sanskrit | small |
| Assamese | Bengali | চ and ছ are one sound, শ ষ স are one sound, dental and retroflex letters are one sound: none of them may be a slip | small |
| Manipuri | Meetei Mayek (measured) | A table | middle, done |
| Santali | Ol Chiki (measured) | A table of letters, and a swap table | middle, done |
| Urdu | Arabic (measured) | A new reader | large |
| Sindhi | Devanagari (measured: Saaras v4 wrote it for all 20 clips of real people. ॻ is in 5 of the answers, ॾ in 6, ॿ in 2, ॼ in none) | Four letters that Hindi does not have | small, done |
| Kashmiri | Arabic, with most short vowels written (measured) | The Urdu reader and its vowel marks | large |

The Sarvam pages that we read name the languages, not the scripts. "Measured" means: we sent clips of real people to Saaras v4 and looked at the letters that came back (`lab/languages/REPORT.md`).

**Arabic script has a limit that code cannot remove.** It does not write short vowels, so the ear cannot hear a slip in one (for example "is" and "us" are the same letters). The ear could judge consonants: dental or retroflex, with breath or without, with voice or without. Several letters are one sound (ث س ص, ذ ز ض ظ, ت ط), and a word can have two spellings. The reader must treat them as the same, or the ear blames right words. It must also split off `۔`, `،` and `؟`.

## How to add them without a risk for the 10

1. Codes, the price book and the rules for the languages in Devanagari and Bengali script, in one commit.
2. Replay every cached answer of the bench and of the Kannada tuning set with the old and the new program. Each verdict must be the same.
3. Then Ol Chiki and Meetei Mayek (if Saaras writes it), then the Arabic reader, each in its own commit with the same replay.

A replay proves that the 10 did not change. It does not prove that a new language is heard well. For that, each language needs clips of real people.
