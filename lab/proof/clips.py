"""Real people for the page "Try the ear". Writes real-clips.json here and the sound into a folder outside git.

    python3 lab/proof/clips.py [folder]     default ~/.cache/survive-india/real-clips

No key and no network, but it needs the recordings: lab/human/run.sh measure.py kn ta fetches them.
Only recordings from the two sets that the ear was already tuned on (human/tuned.json), never from a clean test. Picked by hand from lines
that the ear passes, so they are EXAMPLES, NOT A TEST. The sound is the original at 16 kHz, cut nowhere.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "human"))
import client, corpora, sample, stats, strict  # noqa: E402

PICKS = [("kn", "knm_06984_00542938847", "Here is a description of how the villages are laid out."),
         ("kn", "knf_09123_00006445114", "An example of this is given below."),
         ("kn", "knf_03574_01380349332", "The number of members is now more than a hundred."),
         ("ta", "tag_03777_01522726354", "I come to the film shoot alone."),
         ("ta", "taf_07064_01477396803", "Nobody can put a price on the applause of fans.")]
CREDIT = {"openslr-79": ("Google crowdsourced Kannada, OpenSLR 79", "https://www.openslr.org/79/"), "openslr-65": ("Google crowdsourced Tamil, OpenSLR 65", "https://www.openslr.org/65/")}


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/.cache/survive-india/real-clips")
    out = []
    for lang, i, english in PICKS:
        c = next(c for c in sample.load(lang) if c["id"] == i)
        r = next(r for r in stats.answers(lang) if r["id"] == i)
        assert stats.tuned_on(lang, c["source"]), "only from sets that are already used"
        words = strict.report(c["text"], corpora.CODES[lang], r["heard"])["words"]
        assert all(w["verdict"] == "ok" for w in words), i
        name, (title, link) = f"real-{lang}-{i.split('_')[1]}.wav", CREDIT[c["source"]]
        with open(corpora.path_of(c), "rb") as f:
            client.write(os.path.join(folder, name), f.read())
        out.append(dict(file=name, lang=corpora.CODES[lang], text=c["text"], english=english, speaker="woman" if c["sex"] == "female" else "man", seconds=r["seconds"],
                        plainSaaras=r["heard"][0]["text"], ear=[dict(word=w["meant"], verdict=w["verdict"]) for w in words], earCommit=strict.VERSION,
                        source=title, link=link, clip=i, licence="CC BY-SA 4.0", licenceLink="https://creativecommons.org/licenses/by-sa/4.0/",
                        credit=f"Real person, {title}, by Google. CC BY-SA 4.0. Changed to 16 kHz."))
    v = dict(note="Real people who read a line aloud. Examples picked by hand from lines that the ear passes, not a test. The English is our own, no native speaker has checked it.",
             where="The sound is not in git. Make it with lab/proof/clips.py", leftOut=[
                 "ReadNet (real slips): CC BY-NC 4.0, and the voices are of children. The set does not say that the children or their parents agreed to replay on a public page. So no real slip is here.",
                 "IISc-MILE (OpenSLR 126 and 127): CC BY 2.0 allows it, but these are our clean test sets.",
                 "Spliced slips: the person never said that sentence."],
             clips=out)
    client.write(os.path.join(HERE, "real-clips.json"), (json.dumps(v, ensure_ascii=False, indent=1) + "\n").encode())
    print(*(f"{c['file']} {c['seconds']} s | {c['text']} | {c['plainSaaras']}" for c in out), sep="\n")


if __name__ == "__main__":
    main()
