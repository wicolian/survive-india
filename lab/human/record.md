# Record your own voice (3 minutes for each language)

Every number in [REPORT.md](REPORT.md) about slips comes from cut and joined recordings. This page tests the ear on a person who
really makes the slip. Any person can do it: a native speaker, or a learner.

1. Open the voice recorder of your phone. A quiet room is best, a street is a harder test.
2. Read each line once, at your normal speed. **One recording for each line.**
3. In the lines marked **SLIP**, say the word in the last column in place of the word in bold. Do it on purpose and say it clearly.
4. Name each file by its line: `kn01.m4a`, `kn02.m4a` and so on. Any sound format is fine.
5. Put the files in one folder and run:

```
export SARVAM_API_KEY=...
./build_ear.sh
./run.sh score_recordings.py path/to/folder
```

It costs about 3 rupees for 20 lines. The recordings stay on your machine, but each line is sent to Sarvam speech-to-text.
Lines that you leave out are skipped. If you made a mistake, record the line again: do not keep a wrong one.

The lines come from `content/pairs`. A model wrote them. If a line is not good language, leave it out and tell us.


## Kannada

| File | Read this | In Latin letters | Say it this way |
|---|---|---|---|
| kn01 | ಅಣ್ಣ ಮೆಜೆಸ್ಟಿಕ್ ಗೆ ಬರ್ತೀರಾ | aNNa mejesTik ge bartiiraa | as written |
| kn02 | ನಮ್ಮ **ಹಳ್ಳಿ** ತುಂಬಾ ದೂರ ಇದೆ | namma haLLi tumbaa duura ide | **SLIP**: say ಹಲ್ಲಿ (*halli*, lizard), not ಹಳ್ಳಿ (*haLLi*, village) |
| kn03 | ನನ್ನನ್ನು ಇಲ್ಲಿ ಬಿಡಿ | nannannu illi biDi | as written |
| kn04 | **ಇಲ್ಲಿ** ನಿಲ್ಲಿಸಿ ಅಣ್ಣ | illi nillisi aNNa | **SLIP**: say ಇಲಿ (*ili*, rat), not ಇಲ್ಲಿ (*illi*, here) |
| kn05 | ಸ್ವಲ್ಪ ಬೇಗ ಹೋಗಿ | svalpa beega hoogi | as written |
| kn06 | ಮುಂದೆ ಬಲ ಕಡೆ ತಿರುಗಿ | munde bala kaDe tirugi | as written |
| kn07 | ಒಂದು ಲೋಟ **ಹಾಲು** ಕೊಡಿ | ondu looTa haalu koDi | **SLIP**: say ಹಲ್ಲು (*hallu*, tooth), not ಹಾಲು (*haalu*, milk) |
| kn08 | ಮೆಜೆಸ್ಟಿಕ್ ಎಷ್ಟು ದೂರ ಇದೆ | mejesTik eShTu duura ide | as written |
| kn09 | ನನ್ನ **ಮನೆ** ಇಲ್ಲೇ ಹತ್ತಿರ | nanna mane illee hattira | **SLIP**: say ಮಣೆ (*maNe*, low wooden stool), not ಮನೆ (*mane*, house) |
| kn10 | ನಿಮ್ಮ ಊಟ ಆಯ್ತಾ | nimma uuTa aaytaa | as written |
| kn11 | ಒಟ್ಟು ಎಷ್ಟು ಆಯ್ತು | oTTu eShTu aaytu | as written |
| kn12 | ನನಗೆ ಚಿಲ್ಲರೆ **ಬೇಕು** | nanage chillare beeku | **SLIP**: say ಬೆಕ್ಕು (*bekku*, cat), not ಬೇಕು (*beeku*, want, need) |
| kn13 | ಒಂದು ಕನ್ನಡ ಹಾಡು ಹಾಡಿ | ondu kannaDa haaDu haaDi | as written |
| kn14 | ಇದರ **ಬೆಲೆ** ಎಷ್ಟು | idara bele eShTu | **SLIP**: say ಬೆಳೆ (*beLe*, crop), not ಬೆಲೆ (*bele*, price) |
| kn15 | ಈ ಮಾವಿನಕಾಯಿ ತುಂಬಾ ಹುಳಿ | ii maavinakaayi tumbaa huLi | as written |
| kn16 | ಗೋಡೆ ಮೇಲೆ ಹಲ್ಲಿ ಇದೆ | gooDe meele halli ide | as written |
| kn17 | ಬಸ್ ಬಂತು ಬೇಗ **ಓಡು** | bas bantu beega ooDu | **SLIP**: say ಓದು (*oodu*, read), not ಓಡು (*ooDu*, run) |
| kn18 | ನನ್ನ ಕಾಲು ನೋಯುತ್ತಿದೆ | nanna kaalu nooyuttide | as written |
| kn19 | ನಾನು **ನಾಳೆ** ಬರ್ತೀನಿ | naanu naaLe bartiini | **SLIP**: say ನಾಲೆ (*naale*, canal), not ನಾಳೆ (*naaLe*, tomorrow) |
| kn20 | ರಸ್ತೆಯಲ್ಲಿ ಕಲ್ಲು ಇದೆ ನೋಡಿ | rasteyalli kallu ide nooDi | as written |

## Hindi

| File | Read this | In Latin letters | Say it this way |
|---|---|---|---|
| hi01 | इसका दाम क्या है | iskaa daam kyaa hai | as written |
| hi02 | थोड़ा **कम** कीजिए भैया | thoRaa kam kiijie bhaiyaa | **SLIP**: say काम (*kaam*, work), not कम (*kam*, less) |
| hi03 | मेरा चाय पीने का मन है | meraa chaay piine kaa man hai | as written |
| hi04 | मैं **हर** दिन यहाँ आता हूँ | main har din yahaan aataa huun | **SLIP**: say हार (*haar*, necklace, defeat), not हर (*har*, every) |
| hi05 | मुझे बाल कटवाने हैं | mujhe baal kaTvaane hain | as written |
| hi06 | कुएँ का तल दिखता नहीं | kuen kaa tal dikhtaa nahiin | as written |
| hi07 | कल फिर **मिल** लेंगे | kal phir mil lenge | **SLIP**: say मील (*miil*, mile), not मिल (*mil*, meet, find) |
| hi08 | मैं कल फिर आऊँगा | main kal phir aauungaa | as written |
| hi09 | दीवार पर **बेल** चढ़ी है | diivaar par bel chaRhii hai | **SLIP**: say बैल (*bail*, ox), not बेल (*bel*, vine, wood apple) |
| hi10 | आज का दिन अच्छा है | aaj kaa din acchhaa hai | as written |
| hi11 | मुझे गाने का शौक है | mujhe gaane kaa shauk hai | as written |
| hi12 | बस एक **पल** दीजिए | bas ek pal diijie | **SLIP**: say फल (*phal*, fruit), not पल (*pal*, moment) |
| hi13 | यह शेर की खाल नकली है | yah sher kii khaal naklii hai | as written |
| hi14 | मेरी **बात** सुनिए | merii baat sunie | **SLIP**: say भात (*bhaat*, cooked rice), not बात (*baat*, talk, matter) |
| hi15 | मंदिर के लिए फूल दीजिए | mandir ke lie phuul diijie | as written |
| hi16 | बर्तन से भाप निकल रही है | bartan se bhaap nikal rahii hai | as written |
| hi17 | अब मेरी **बारी** है | ab merii baarii hai | **SLIP**: say भारी (*bhaarii*, heavy), not बारी (*baarii*, turn) |
| hi18 | यह बाग बहुत सुंदर है | yah baag bahut sundar hai | as written |
| hi19 | उस **ओर** मुड़ जाइए | us or muR jaaie | **SLIP**: say और (*aur*, and, more), not ओर (*or*, direction, side) |
| hi20 | वह आदमी झूठा है | vah aadmii jhuuThaa hai | as written |

## Tamil

| File | Read this | In Latin letters | Say it this way |
|---|---|---|---|
| ta01 | வயல்ல களை எடுக்கணும் | vayalla kaLai eDukkaNum | as written |
| ta02 | என் **பள்ளி** பக்கத்துல இருக்கு | en paLLi pakkattula irukku | **SLIP**: say பல்லி (*palli*, lizard), not பள்ளி (*paLLi*, school) |
| ta03 | கடல்ல பெரிய அலை வருது | kaDalla periya alai varudu | as written |
| ta04 | இன்னைக்கு **மழை** வரும் | innaikku mazhai varum | **SLIP**: say மலை (*malai*, hill, mountain), not மழை (*mazhai*, rain) |
| ta05 | ஒரு வாழை மரம் இருக்கு | oru vaazhai maram irukku | as written |
| ta06 | கோயில் மணி ஒலி கேக்குது | kooyil maNi oli keekkudu | as written |
| ta07 | மெரினாவுக்கு **வழி** எது | merinaavukku vazhi edu | **SLIP**: say வலி (*vali*, pain), not வழி (*vazhi*, way) |
| ta08 | என் தோள் வலிக்குது | en tooL valikkudu | as written |
| ta09 | ரசத்துக்கு **புளி** போடுங்க | rasattukku puLi pooDunga | **SLIP**: say புலி (*puli*, tiger), not புளி (*puLi*, tamarind) |
| ta10 | பொங்கலுக்கு வெல்லம் வேணும் | pongalukku vellam veeNum | as written |
| ta11 | எனக்கு வேலை இருக்கு | enakku veelai irukku | as written |
| ta12 | நாளைக்கு **காலை** வாங்க | naaLaikku kaalai vaanga | **SLIP**: say காளை (*kaaLai*, bull), not காலை (*kaalai*, morning) |
| ta13 | தோட்டத்துக்கு வேலி போடணும் | tooTTattukku veeli pooDaNum | as written |
| ta14 | ஒரு டம்ளர் **பால்** குடுங்க | oru TamLar paal kuDunga | **SLIP**: say பாழ் (*paazh*, ruined, waste), not பால் (*paal*, milk) |
| ta15 | அந்த ஆள் யாரு | anda aaL yaaru | as written |
| ta16 | சாலை பணி நடக்குது | saalai paNi naDakkudu | as written |
| ta17 | காபி **மணம்** சூப்பர் | kaabi maNam suuppar | **SLIP**: say மனம் (*manam*, mind, heart), not மணம் (*maNam*, good smell) |
| ta18 | பத்து நிமிஷம் இருங்க | pattu nimiSham irunga | as written |
| ta19 | அந்த புடவை **காட்டு** | anda puDavai kaaTTu | **SLIP**: say காத்து (*kaattu*, wind, air), not காட்டு (*kaaTTu*, show) |
| ta20 | கதவுக்கு பூட்டு போடு | kadavukku puuTTu pooDu | as written |
