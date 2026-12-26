#!/usr/bin/env python3
"""The words of the app in ten more languages, by Sarvam 105B. Machine work: no native speaker has checked it.

  SARVAM_API_KEY=... python3 web/scripts/translate.py hi-IN kn-IN ...

Only a key that is new, or whose English changed, is asked again. A line is kept only when every {hole} and every line
break of the English is still there. Lines corrected by hand live in fixes.json and win over the machine.
"""
import concurrent.futures as cf
import hashlib
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).parent
CACHE = HERE / "cache" / "ui"
OUT = HERE.parent / "src/i18n"
NAMES = {"hi-IN": "Hindi", "kn-IN": "Kannada", "ta-IN": "Tamil", "te-IN": "Telugu", "ml-IN": "Malayalam", "mr-IN": "Marathi",
         "bn-IN": "Bengali", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia"}
SCRIPTS = {"hi-IN": "ऀ-ॿ", "mr-IN": "ऀ-ॿ", "bn-IN": "ঀ-৿", "pa-IN": "਀-੿", "gu-IN": "઀-૿", "od-IN": "଀-୿",
           "ta-IN": "஀-௿", "te-IN": "ఀ-౿", "kn-IN": "ಀ-೿", "ml-IN": "ഀ-ൿ"}
# What a line is for, where the English alone can be read in two ways.
NOTES = {
    "gentle.group": "Title of a group of languages: the program can hear them and cannot speak them.",
    "gentle.lead": "'It' is Sarvam, a company whose program hears speech. It has no computer voice for these languages.",
    "gentle.skip": "Button: go to the next phrase, this one is not said.",
    "gentle.else": "Label under a word: the listening program wrote another word. Neutral, nobody is blamed.",
    "gentle.nothing": "Label under a word: the listening program wrote no word there.",
    "gentle.ear": "How many words of 100 the listening program of Sarvam, a company, wrote wrong in a test with recordings of real people.",
    "gentle.noVoice": "Sarvam, a company, has no computer voice for this language.",
    "gentle.noneSame": "The listening program can be wrong. The player is not blamed.",
    "gentle.done": "{same} of the {tried} phrases that the player said were written down right, each word of them.",
    "gentle.once": "Button: do the ten phrases again.",
    "start.job": "{goal} is a full sentence, such as: Get to Majestic for a fair fare.",
    "start.meet": "The person you will talk to in the game. {role} is a job, such as auto driver.",
    "start.language": "Label of a menu: the language that explanations are shown in.",
    "start.sounds": "{n} is a number: sounds of speech that the player learned to say right.",
    "lend.title": "Lend, as in give for a short time. The voice of the player.",
    "lend.passage": "The player, of any gender, reads this out loud. Simple spoken sentences, with verb forms that every gender can say.",
    "street.sayAgain": "Button. {word} is a word to say out loud.",
    "street.leave": "Label of a button that ends the talk and goes back to the start.",
    "start.how": "Button: try the listening program out.",
    "start.sign": "Button: take a photo of a sign on the street and have it read.",
    "hello.coming": "The person you will talk to is there now.",
    "proof.meant": "Label in front of the word that the player wanted to say.",
    "proof.plain": "Label in front of the word that a usual speech-to-text program wrote. 'Ear' means the listening program.",
    "proof.repaired": "About the usual speech-to-text program: it wrote the right word although a wrong one was said, so the learner never knows.",
    "proof.street": "Label in front of the word that the people of the street heard.",
    "slip.takeHome": "Title over one word that the player can practise.",
    "slip.fixed": "Title over a word that was said wrong first and then right.",
    "slip.right": "Label of a play button: the word, said the right way.",
    "try.compare": "Two sounds: the word said right, and the player's own try. The player listens and decides.",
    "try.heard": "Label in front of the word that Sarvam, a company whose program hears speech, wrote down. Neutral, nobody is blamed.",
    "try.yours": "Label of a play button, one or two words: the player's own recording.",
    "try.same": "Link, said by the player: the two sounds are the same for my ear.",
    "try.open": "'We' is the program. One word alone, and not a full sentence, is hard for it to hear in {language}. The player is not blamed.",
    "try.later": "Button: go on now, and practise this word another time.",
    "file.pick": "Button: choose a sound file from the phone instead of the microphone.",
    "file.voice": "Label under a button, two words at most: a computer voice says the line for the player.",
    "trouble.goOn": "Button: play without a microphone. 'It' is the microphone.",
    "made.ride": "{rupees} is a price, such as ₹0.92: what the ride cost. Sarvam is a company name.",
    "made.line": "{rupees} is a price, such as ₹0.09. Sarvam is a company name.",
    "made.listens": "{n} times the listening program listened.",
    "made.answers": "{n} answers of a language model.",
    "ear.missing": "Kind words to a learner: the word {meant} could not be heard.",
    "ear.unsure": "The listening program could not decide. It blames itself, not the player.",
    "ear.lend": "Button: hear a copy of your own voice say the word right.",
    "won.there": "The player got the thing they wanted, at the full price.",
    "won.again": "Button: play the same scene once more.",
    "lost.title": "The driver or the seller did not agree on a price.",
    "lab.fine": "The listening program found no mistake.",
    "sign.say": "Title over a line that the player can say out loud at that place.",
    "sign.doubt": "Some lines of the photo were hard to read, so a price can be wrong.",
    "sign.script": "Label of a menu: the language that is written on the sign.",
    "watch.lead": "A film of one game.",
    "meter.asks": "Label over a price: the price this person asks.",
    "meter.less": "The price went down by this much.",
    "won.outsider": "Label on a bill: the price a stranger to the city pays.",
    "won.kept": "Label on a bill: the money the player saved.",
    "trouble.wait": "{n} is a number of seconds.",
    "key.offer": "Button. A Sarvam key is an API key: a secret code of the visitor's account at Sarvam, a company. Say 'API key' if that is the usual word.",
    "key.on": "Button: the visitor's own API key pays for the voice. Tap to change that.",
    "key.why": "Sarvam is a company whose voice program costs money for each use. 'Key' is an API key.",
    "key.now": "'Key' is an API key of the company Sarvam.",
    "key.field": "Label of a text field for an API key.",
    "key.where": "{site} is a web address where the visitor can make an API key.",
    "key.use": "Button: the visitor's own API key pays from now on.",
    "key.checking": "The program is testing the API key right now.",
    "key.site": "Button: the owner of this website pays with their API key. That costs the visitor nothing, for a limited time.",
    "key.change": "Button: type another API key.",
    "key.wrong.sarvam_wallet": "The account behind the API key has no money left.",
    "trouble.sarvam_key.title": "Sarvam, a company, refused the visitor's API key.",
    "trouble.sarvam_key.body": "'Line' is the sentence that the player said. 'Key' is an API key.",
    "trouble.sarvam_wallet.title": "The visitor's account at the company Sarvam has no money left.",
    "trouble.sarvam_wallet.body": "'Line' is the sentence that the player said. 'Key' is an API key.",
    "ear.playRight": "Label of a play button: how {who} says the word.",
    "ear.playOwn": "Label of a play button: your own voice, saying the word right.",
    "ear.fixed": "The player said the word {meant} right at last.",
    "strip.gone": "A word that was not heard.",
    "lab.sample": "Button: play the recording of a person who is learning the language.",
    "lab.who": "Name of the listening program.",
    "read.right": "{n} words were read right.",
    "read.changed": "{n} words were read as another word.",
    "read.added": "{n} words were said that are not in the text.",
    "read.skipped": "{n} words were not read.",
    "numbers.of": "{a} is the small number and {of} is the total: 7 out of 24. Put them in the order that your language needs.",
    "numbers.range": "11 to 14, out of a total of 24. {of} is the total.",
    "share.paid": "Label over a price on a picture: the fare, after I talked it down. The price follows on the next line.",
    "start.language": "Say: Language of the explanations.",
    "ear.playYours": "Label of a play button: the recording of what you said.",
    "ear.playBefore": "Label of a play button: how the word sounded before.",
    "earPage.step1": "It is the ear.", "earPage.step2": "It is the ear.", "earPage.step3": "It is the ear.",
    "earPage.step2Body": "Near words are words that sound almost the same.",
    "lab.saved": "The listening program does not answer now, so an older answer is shown.",
    "trouble.offline.body": "The street is the game.",
    "trouble.input.title": "What the player sent could not be used.",
    "street.boarding": "The game looks for an auto. {role} is a job.",
}
# "Sound" is a sound of speech, never a voice or a noise. "Line" is a sentence that a person says.
WORDS = {"hi-IN": "sound = आवाज़, line = लाइन", "mr-IN": "sound = उच्चार, line = वाक्य", "kn-IN": "sound = ಶಬ್ದ, word = ಪದ, line = ಸಾಲು",
         "ta-IN": "sound = ஒலி, line = வரி, voice = குரல்", "te-IN": "sound = శబ్దం, word = పదం, line = వాక్యం",
         "ml-IN": "sound = ശബ്ദം, word = വാക്ക്, line = വാചകം", "bn-IN": "sound = উচ্চারণ, line = কথা, word = শব্দ",
         "gu-IN": "sound = અવાજ, line = લાઇન", "pa-IN": "sound = ਆਵਾਜ਼, line = ਲਾਈਨ", "od-IN": "sound = ଧ୍ୱନି, word = ଶବ୍ଦ, line = ବାକ୍ୟ"}
ASK = """You translate the screens of a phone game into {name}. In the game, a person who is new in an Indian city talks to an auto driver out loud and learns to say each word right. "The ear" is the part that listens.

Rules:
- Everyday spoken {name}, short and warm, in {name} script. Speak to the player politely in every line and on every button (the respectful "you", as in Hindi aap, Tamil neengal, Kannada neevu). No bookish words. Use these words: {words}.
- The player, the learner and the driver can have any gender. Use forms that do not show one.
- A common English word that people really use (mic, network, app, phone, link) stays, written in {name} script.
- Translate the sense, not word by word. Buttons are short.
- Keep every {{hole}} in curly brackets exactly as it is, in Latin letters. Keep ₹ and digits. Where the English has the sign |, put one | at the natural break too.
- No dash as punctuation. Use a full stop or a comma.
- Answer with one JSON object with the same keys and a filled string for each key. Nothing else."""

spent = [0, 0]


def ask(system, user):
    body = {"model": "sarvam-105b", "temperature": 0.2, "reasoning_effort": None, "max_tokens": 4000,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
    raw = json.dumps(body, sort_keys=True).encode()
    at = CACHE / (hashlib.sha256(raw).hexdigest()[:32] + ".json")
    if at.exists():
        return json.loads(at.read_text())
    for wait in (3, 8, 20, None):
        try:
            req = urllib.request.Request("https://api.sarvam.ai/v1/chat/completions", raw,
                                         {"api-subscription-key": os.environ["SARVAM_API_KEY"], "content-type": "application/json"})
            answer = json.load(urllib.request.urlopen(req, timeout=90))
            break
        except (urllib.error.HTTPError, TimeoutError, urllib.error.URLError) as e:
            if wait is None or (isinstance(e, urllib.error.HTTPError) and e.code not in (429, 500, 502, 503)):
                raise
            time.sleep(wait)
    spent[0] += answer["usage"]["prompt_tokens"]
    spent[1] += answer["usage"]["completion_tokens"]
    text = answer["choices"][0]["message"]["content"] or ""
    CACHE.mkdir(parents=True, exist_ok=True)
    at.write_text(json.dumps(text, ensure_ascii=False))
    return text


def wrong(english, got, lang):
    """Why this line cannot be used, or None."""
    if not isinstance(got, str) or not got.strip():
        return "empty"
    if sorted(re.findall(r"\{\w+\}", english)) != sorted(re.findall(r"\{\w+\}", got)):
        return "a hole is lost"
    if english.count("\n") != got.count("\n"):
        return "a line break is lost"
    if re.search("[—–·]| - ", got):
        return "a dash"
    if re.search("[A-Za-z]", re.sub(r"\{\w+\}", "", got)) and not re.search(f"[{SCRIPTS[lang]}]", got):
        return "not in its script"
    return None


def tidy(text):
    return re.sub(r"\s*\|\s*", "\n", re.sub(r"\s*[—–]\s*", ", ", text)).strip() if isinstance(text, str) else text


def batch(lang, part):
    left, done, why = dict(part), {}, {}
    for go in range(4):
        about = [f"- {k}: {NOTES[k]}" for k in left if k in NOTES] + [f"- {k}: your last answer was refused, {why[k]}." for k in left if k in why]
        text = ask(ASK.format(name=NAMES[lang], words=WORDS[lang]), json.dumps({k: v.replace("\n", " | ") for k, v in left.items()}, ensure_ascii=False, indent=1)
                   + ("\n\nAbout some of them:\n" + "\n".join(about) if about else ""))
        # The model sometimes answers with `key = "text"` lines. The text is what counts.
        got = {k: v.replace('\\"', '"') for k, v in re.findall(r'^[\s"{]*([\w.]+)[}"]*\s*[:=]\s*"((?:[^"\\]|\\.)*)"', text, re.M)}
        for k in list(left):
            line = tidy(got.get(k))
            why[k] = wrong(left[k], line, lang)
            if why[k] is None:
                done[k] = line
                del left[k], why[k]
        if not left:
            break
    for k in left:
        print(f"  {lang} {k}: {why.get(k)}. It stays in English.", flush=True)
    return done


def made_from(key, english, lang):
    return hashlib.sha256((english + NOTES.get(key, "") + ASK + WORDS[lang]).encode()).hexdigest()[:12]


def language(lang, english, fixes):
    old_at = CACHE / f"{lang}.json"  # what each line was made from
    old = json.loads(old_at.read_text()) if old_at.exists() else {}
    need = {k: v for k, v in english.items() if k != "app.name" and old.get(k, [None])[0] != made_from(k, v, lang)}
    keys = list(need)
    parts = [{k: need[k] for k in keys[i:i + 32]} for i in range(0, len(keys), 32)]
    for part in parts:
        for k, line in batch(lang, part).items():
            old[k] = [made_from(k, english[k], lang), line]
        CACHE.mkdir(parents=True, exist_ok=True)
        old_at.write_text(json.dumps(old, ensure_ascii=False, indent=1))
    mine = fixes.get(lang, {})
    for k, v in mine.items():
        if k in english and wrong(english[k], v, lang):
            sys.exit(f"fixes.json {lang} {k}: {wrong(english[k], v, lang)}")
    out = {"_note": "Machine-translated by Sarvam 105B (web/scripts/translate.py). No native speaker has checked it."}
    out |= {k: mine.get(k) or old[k][1] for k in english if k in mine or old.get(k, [None])[0] == made_from(k, english[k], lang)}
    (OUT / f"{lang[:2]}.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
    print(f"{lang}: {len(out) - 1} of {len(english)} lines, {len(need)} asked now, {len(mine)} corrected by hand", flush=True)


if __name__ == "__main__":
    english = json.loads((OUT / "en.json").read_text())
    fixes_at = HERE / "fixes.json"
    fixes = json.loads(fixes_at.read_text()) if fixes_at.exists() else {}
    with cf.ThreadPoolExecutor(3) as pool:
        list(pool.map(lambda l: language(l, english, fixes), sys.argv[1:] or NAMES))
    print(f"tokens {spent}, rupees {spent[0] * 1e-5 + spent[1] * 2.5e-5:.2f}")
