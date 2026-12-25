# Whose voices these are

No recording is in this repository. `corpora.py` downloads the clips from the addresses below into `cache/`, which git ignores.

The files `clips/*.json`, `answers/*.jsonl`, `mined-pairs/*.json`, `splice-plan/*.json` and the clip lists in `FINDINGS.md` hold
sentences from these sets. For those sentences the licence of the set applies, not the MIT licence of this repository.
Sentences from the OpenSLR sets are under CC BY-SA 4.0: share them under the same licence.

| Languages | Set | Licence | Link |
|---|---|---|---|
| Kannada, Tamil, Telugu, Malayalam, Marathi, Gujarati | Google crowdsourced multi-speaker speech, OpenSLR 79, 65, 66, 63, 64, 78 | CC BY-SA 4.0 | https://www.openslr.org/79/ (and 65, 66, 63, 64, 78) |
| Kannada (clean test) | IISc-MILE Kannada ASR Corpus, OpenSLR 126, test part | CC BY 2.0 | https://www.openslr.org/126/ |
| Tamil (clean test) | IISc-MILE Tamil ASR Corpus, OpenSLR 127, training part | CC BY 2.0 | https://www.openslr.org/127/ |
| Bengali | Google multi-speaker speech for Indian Bengali, OpenSLR 37, `bn_in.zip` | CC BY-SA 4.0 | https://www.openslr.org/37/ |
| Hindi, Marathi, Bengali | Mozilla Common Voice 17.0, read through the mirror `fixie-ai/common_voice_17_0` | CC0 1.0 (Mozilla's terms: do not try to find out who a speaker is) | https://commonvoice.mozilla.org/ |
| Punjabi, Odia | Mozilla Common Voice 22.0, read through the mirror `fsicoli/common_voice_22_0` | CC0 1.0 (the same terms) | https://commonvoice.mozilla.org/ |
| Punjabi, Odia | FLEURS, `google/fleurs` | CC BY 4.0 | https://huggingface.co/datasets/google/fleurs |
| Hindi, Marathi (children, single words) | ReadNet, `PrathamOrgAI/ReadNet` | CC BY-NC 4.0. Only for a measurement: no sound, no clip id and no word list of the set is in this repository, only counts and at most 15 single words as examples | https://huggingface.co/datasets/PrathamOrgAI/ReadNet |

What we changed: we chose some clips, converted them to 16 kHz mono, and cut and joined some of them (`splice.py`).
The makers of these sets did not check or approve this work.

The Common Voice mirrors are copies made by other people, not by Mozilla. The Punjabi and Odia mirror states CC0 1.0. The page of the
other mirror states no licence, so there we rely on the licence that Mozilla gives to the set.

## Citations

- F. He, S.-H. C. Chu, O. Kjartansson, C. Rivera, A. Katanova, A. Gutkin, I. Demirsahin, C. Johny, M. Jansche, S. Sarin, K. Pipatsrisawat.
  Open-source Multi-speaker Speech Corpora for Building Gujarati, Kannada, Malayalam, Marathi, Tamil and Telugu Speech Synthesis Systems.
  LREC 2020, pages 6494 to 6503. https://www.aclweb.org/anthology/2020.lrec-1.800
- K. Sodimana, K. Pipatsrisawat, L. Ha, M. Jansche, O. Kjartansson, P. De Silva, S. Sarin. A Step-by-Step Process for Building TTS Voices Using
  Open Source Data and Framework for Bangla, Javanese, Khmer, Nepali, Sinhala, and Sundanese. SLTU 2018, pages 66 to 70.
  http://dx.doi.org/10.21437/SLTU.2018-14
- R. Ardila, M. Branson, K. Davis, M. Henretty, M. Kohler, J. Meyer, R. Morais, L. Saunders, F. M. Tyers, G. Weber. Common Voice: A
  Massively-Multilingual Speech Corpus. LREC 2020. https://arxiv.org/abs/1912.06670
- A. Conneau, M. Ma, S. Khanuja, Y. Zhang, V. Axelrod, S. Dalmia, J. Riesa, C. Rivera, A. Bapna. FLEURS: Few-shot Learning Evaluation of
  Universal Representations of Speech. SLT 2022. https://arxiv.org/abs/2205.12446
- A. Madhavaraj, B. Pilar, A. G. Ramakrishnan. Subword Dictionary Learning and Segmentation Techniques for Automatic Speech Recognition in
  Tamil and Kannada. 2022. https://arxiv.org/abs/2207.13331
- A. Madhavaraj, B. Pilar, A. G. Ramakrishnan. Knowledge-driven Subword Grammar Modeling for Automatic Speech Recognition in Tamil and
  Kannada. 2022. https://arxiv.org/abs/2207.13333
- ReadNet, Pratham Education Foundation and the ASER Centre, funded by Schmidt Futures and the Sarva Mangal Family trust.
  https://huggingface.co/datasets/PrathamOrgAI/ReadNet
