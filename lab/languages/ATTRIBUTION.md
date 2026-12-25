# Whose voices these are

Every clip of this test is a real person. No computer voice is used, and no language was filled in with one. The clips and the texts are not in this repository: they stay in a folder that git ignores, and `fetch_talk.py` and `fetch_read.py` fetch them again. We cut the clips to length and changed nothing else.

| Set | Made by | Licence | Languages here | Link |
|---|---|---|---|---|
| Indic DiarBench | Sarvam AI (Interspeech 2026) | CC BY 4.0 | all 12 | https://huggingface.co/datasets/sarvamai/indic-diarbench |
| FLEURS, dev | Google | CC BY 4.0 | Assamese, Nepali, Sindhi, Urdu | https://huggingface.co/datasets/google/fleurs |
| Common Voice 22.0, test | Mozilla and its volunteers | CC0 1.0 | Santali | https://huggingface.co/datasets/fsicoli/common_voice_22_0 (an unofficial copy) |
| Su-srota, in_the_wild_test | prathoshap | CC BY 4.0, the people agreed | Sanskrit | https://huggingface.co/datasets/prathoshap/sushrota-sanskrit-asr-data |
| RESPIN, test | Indian Institute of Science and partners | CC BY 4.0 | Maithili | https://huggingface.co/datasets/ayush-shunyalabs/Indic_ASR_Eval (a collection that holds it) |
| Omnilingual ASR Corpus | Meta | CC BY 4.0 | Konkani, Bodo, Kashmiri | https://huggingface.co/datasets/facebook/omnilingual-asr-corpus |

The licence of RESPIN comes from the tag of the collection and from the tag of another copy. We did not find it on a page of its makers.

Licences: https://creativecommons.org/licenses/by/4.0/ and https://creativecommons.org/publicdomain/zero/1.0/

## Sets we did not use

- Sets that ask for a name and a mail address before the download (AI4Bharat and others).
- IndicTTS for Manipuri and Bodo: it has a licence of its own that must be accepted first.
- Sets with no licence on the page.
- Every set of computer voices.

For Manipuri and Dogri we found no second open set of real people, so each has Indic DiarBench only.
