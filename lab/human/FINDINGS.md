# What the ear got wrong on real voices, with ear `ba11efc`

For the owner of `crates/ear`. **Only sets that the ear was already tuned on are listed here.** What the ear got wrong on the clean sets is not in this repository:
who reads those lines and then changes a rule makes the test worthless. For the clean sets, `REPORT.md` has the kinds of mistake.

Each line gives the clip id, the word in the text, and what the ear heard. `whole line` is the first listen, `closer` holds the listens to the word with a neighbour
and alone. Clip ids are those of `clips/<lang>.json`. Sentences: see ATTRIBUTION.md for the licence.
No native speaker has checked these. Some may be real slips of the reader, or errors in the text of the set.

## Patterns, for the owner of the ear

Seen in the first Kannada list (OpenSLR 79, ear af1e811). Rules 1 and 2 have led to changes in the ear since. The words come from the listens, the reading of them is ours and no native speaker has checked it.

1. **Last vowel `ೂ` against `ು`** (ಇದೂ, ಎಂದೂ, ಇನ್ನೂ, ಸಿಕ್ಕರೂ, ಭಂಡಾರವೂ, ರೇಖೆಗಳೂ and more). The largest group. Speech-to-text writes the short vowel in most listens. The ear
   forgives a short last vowel in the northern languages only.
2. **Two spellings of one word** (ಅಲ್ಲದೇ/ಅಲ್ಲದೆ four times, ಅಕೊಲಾ/ಅಕೋಲಾ, ಬಾರ್ಡೊಲಿ/ಬಾರ್ಡೋಲಿ, ತಾಲ್ಲೂಕಿನ/ತಾಲೂಕಿನ, ಏಕೆಂದರೆ/ಯಾಕೆಂದರೆ, ಟೆನಿಸ್/ಟೆನ್ನಿಸ್). Speech-to-text always writes its own form.
3. **A sound of the next or last word gets into the cut** (ಬಲು to ದುಬ್ಬಲು after ಇದು, ಗಿಡಗಳನ್ನು to ತಗಡಗಳನ್ನು, ಶ್ರೀ to ಟ್ರೀ).
4. **An "s" that nobody said**, on a word alone (ರೋಲರ್ to ರೋಲರ್ಸ್, ಮುಸ್ಲಿಂ to ಮುಸ್ಲಿಮ್ಸ್).
5. **The listens to the word alone outvote the context** (ಕುಮಟಾ: the whole line and the word with its left neighbour are right, the two listens alone are wrong).
6. **The text of the set is broken**: a word cut in two (`ಬಲ ಕ್ಕೆ`), so the "word" cannot be said right. We keep these in the count.

## Kannada

False alarms: 9. In 6 of them the whole line already had the other word.

| Clip | Text | Heard | Kind | Whole line | Closer |
|---|---|---|---|---|---|
| `knm_01796_01313954424` | ಉದಕ | ಊದಕ | length | ಇವರ ರಥದಲ್ಲಿ ಮಧುರವಾದ ಊದಕ ಪ್ರಕಾಶಿಸುತ್ತದೆ. | ಮಧುರವಾದ ಊದಕ / ಊದಕ ಪ್ರಕಾಶಿಸುತ್ತದೆ / ಊದಕ / ಊದಕ. |
| `knf_01796_00926620790` | ಅಕೊಲಾ | ಅಕೋಲಾ | length | ಅಕೋಲಾ ಎನ್ನುವ ಮರದಿಂದ ಈ ಹೆಸರು ಬಂದಿದೆ. | ಅಕೋಲಾ ಎನ್ನುವ / ಅಕೋಲಾ. / ಅಕೋಲಾ. |
| `knf_06123_00218711222` | ತಾಲ್ಲೂಕಿನ | ತಾಲೂಕಿನ | double | ಅಂಕೋಲಾ ಮೊದಲು ಕುಮಟಾ ತಾಲೂಕಿನ ಭಾಗವಾಗಿತ್ತು. | ಕುಮಟ ತಾಲೂಕಿನ / ತಾಲೂಕಿನ ಭಾಗವಾಗಿತ್ತು. / ತಾಲೂಕಿನ / ತಾಲೂಕಿನ. |
| `knm_04526_00771556754` | ಅಂತಾರಾಷ್ಟ್ರೀಯ | ಅಂತರಾಷ್ಟ್ರೀಯ | length | ಅಂತಾರಾಷ್ಟ್ರೀಯ ವ್ಯಾಪಾರವು ಅರ್ಥಶಾಸ್ತ್ರದ ಒಂದು ಶಾಖೆ. | ಅಂತರಾಷ್ಟ್ರೀಯ ವ್ಯಾಪಾರವು / ಅಂತರ್ರಾಷ್ಟ್ರೀಯ / ಅಂತರ್ರಾಷ್ಟ್ರೀಯ. |
| `knm_01402_00467335772` | ಪುನಾರಚನೆ | ಪುನರ್ರಚನೆ | length | ಅಂತಾರಾಷ್ಟ್ರೀಯ ಪುನರ್ರಚನೆ ಹಾಗೂ ಅಭಿವೃದ್ಧಿ ಬ್ಯಾಂಕು. | ಅಂತರಾಷ್ಟ್ರೀಯ ಪುನರ್ರಚನೆ / ಪುನರ್ರಚನೆ / ಪುನರ್ರಚನೆ. |
| `knf_06123_01788115096` | ಬಾರ್ಡೊಲಿ | ಬಾರ್ಡೋಲಿ | length | ಕರ್ನಾಟಕದ ಬಾರ್ಡೋಲಿ ಎಂದು ಸಹ ಕರೆಯುವರು. | ಕರ್ನಾಟಕದ ಬಾರ್ಡೋಲಿ / ಬಾರ್ಡೋಲಿ / ಬಾರ್ಡೋಲಿ. |
| `knf_07598_01875763845` | ಸಾದನ | ಸಾಧನ | aspiration | ಇದು ಸಂಪರ್ಕ ಸಾಧನ. | ಸಂಪರ್ಕ ಸಾಧನ / ಸಾಧನ / ಸಾಧನ. |
| `knf_03844_01653326745` | ಶುಲ್ವಸೂತ್ರಗಳ | ಶೂಲ್ವಸೂತ್ರಗಳ | length | ಶೂಲ್ವ ಸೂತ್ರಗಳ ಕಾಲ ಕ್ರಿ.ಶ. | ಶೂಲ್ವ ಸೂತ್ರಗಳ ಕಾಲ / ಶೂಲ್ವ ಸೂತ್ರಗಳ ಕಾಲ / ಶೂಲ್ವ ಸೂತ್ರಗಳ ಕಾಲ. |
| `knf_01493_01136805833` | ಆದ | ಅದಾ | length | ಅಂದರೆ ಅದಕ್ಕೆ ತನ್ನದೇ ಆದ ಅಸ್ತಿತ್ವವಿದೆ. | ಅದಾ ಅಸ್ತಿತ್ವವಿದೆ / ಅದಾ / ಅದಾ. |

## Tamil

False alarms: 5. In 2 of them the whole line already had the other word.

| Clip | Text | Heard | Kind | Whole line | Closer |
|---|---|---|---|---|---|
| `taf_00008_01731336129` | நிலமை | நிலைமை | vowel | மழை பெய்த பின்னர் நிலைமை சீரடையும் வாய்ப்புள்ளது என்றார். | பின்னர் நிலைமை / நிலைமை / நிலைமை. |
| `tag_09720_00747403932` | நல்லம்பாக்கம் | நலம்பாக்கம் | double | வண்டலூர் அருகேயுள்ள நலம்பாக்கம் ஏரி உடைந்தது. | நலம்பாக்கம் ஏரி / நலம்பாக்கம் மீது / நலம்பாக்கம் மீது. |
| `tag_09720_00747403932` | ஏரி | மேரி | nasal | வண்டலூர் அருகேயுள்ள நலம்பாக்கம் ஏரி உடைந்தது. | நலம்பாக்கம் ஏரி / மீறி உடைந்தது / மேரி / மேரி / மேரி. |
| `tag_01469_01376649985` | அலகு | அழகு | retroflex | டூகான் பறவைக்கு ஏன் இவ்வளவு பெரிய அலகு? | மிகப்பெரிய அழகு / அழகு / அழகு. |
| `tag_04140_01400664631` | பேட்டி | பெட்டி | length | ரஜினியுடன் நடிக்க எனக்கு ஆசை இருக்கிறது. ஹன்சிகா பேட்டி. | ஹன்சிகா பேட்டி / பெட்டி / பெட்டி / பெட்டி. |
