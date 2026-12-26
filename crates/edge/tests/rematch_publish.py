"""python3 -m unittest crates/edge/tests/rematch_publish.py. What may leave the rematch for the public site, and what may not.
All people here are made up."""
import importlib.util, json, pathlib, unittest

HERE = pathlib.Path(__file__).resolve()
spec = importlib.util.spec_from_file_location("rematch", HERE.parents[1] / "rematch.py")
rematch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rematch)

SETS = json.loads((HERE.parents[3] / "content/rematch/lines.json").read_text())["sets"]
START = 1_798_200_000_000  # 25 Dec 2026, in the evening in India
DAY = 86_400_000


def person(n, before="nn", after="mn", next_day="mm", stool="nnn", public=False, speaks=False, judges="A", ear=None):
    """The letters are what the judges heard in each line: m meant, n near, x neither, u unsure, . nobody yet."""
    says = {"m": "meant", "n": "near", "x": "neither", "u": "unsure"}
    clips = []
    for r, heard in enumerate([before, after, next_day]):
        for i, line in enumerate(SETS[(n + r) % 3] if heard else []):
            stands = i == 1
            letter = stool[r] if stands else heard[0 if i == 0 else 1]
            clips.append({
                "round": rematch.ROUNDS[r], "line": line, "text": "", "word": "stool" if stands else "village", "at": START + n * 1000 + (DAY if r == 2 else r * 300_000) + i,
                "ear": {"verdict": "ok" if (ear or letter) == "m" else "slip", "proof": "line", "rupees": 0.18},
                "judges": None if letter == "." else {j: [says[letter]] for j in judges},
            })
    return {"person": n + 1, "speaksOneWithTheHardL": speaks, "public": public, "joinedAt": START + n * 1000, "coaching": {"done": True}, "cameBack": bool(next_day), "hoursBetween": 20.0, "clips": clips}


def answer(people, joined=None, deleted=0):
    """What /v1/rematch/result sends."""
    return {"madeAt": START + 2 * DAY, "words": {}, "links": [{"name": "friends", "joined": joined or len(people), "deletedAll": deleted}], "people": people,
            "samples": [{"sample": "far-lizard", "truth": "near", "judges": {"A": ["near"]}}, {"sample": "far-village", "truth": "meant", "judges": {"A": ["near"]}}]}


def recordings(r, public=1):
    return {rematch.key(p, c): {"public": public, "wav": b"RIFF"} for mine in rematch.shown(r) for p, c in mine}


class Publish(unittest.TestCase):
    def refused(self, r, sounds):
        with self.assertRaises(rematch.Refused):
            rematch.summary(r, sounds)

    def test_only_a_yes_brings_a_recording_out_and_everybody_counts(self):
        r = answer([person(0, public=False), person(1, public=True)])
        public, files = rematch.summary(r, recordings(r))
        self.assertEqual(sorted(files), ["1-before-1.mp3", "1-before-2.mp3", "1-next-day-1.mp3", "1-next-day-2.mp3"])
        self.assertEqual([c["line"] for c in public["pairs"][0]["before"]], ["like", "next"], "the lines of the second person")
        self.assertEqual(public["groups"]["new"]["judges"]["village"], {"before": [0, 4], "after": [2, 4], "next_day": [4, 4]})

    def test_a_recording_without_a_yes_in_the_database_stops_everything(self):
        r = answer([person(0, public=True), person(1, public=True)])
        self.refused(r, recordings(r, public=0))
        one_is_gone = recordings(r)
        one_is_gone.popitem()
        self.refused(r, one_is_gone)

    def test_no_answer_of_a_judge_no_file(self):
        self.refused(answer([person(0, "..", "..", "..", "...")]), {})
        # The judges started, and heard nothing of the second day.
        self.refused(answer([person(0, "nn", "mm", "..", "nn.")]), {})

    def test_the_ear_the_judges_and_the_people_who_knew_the_sound_stay_apart(self):
        r = answer([person(0, "nn", "nn", "nm", ear="m"), person(1, "mm", "mm", "mm", speaks=True), person(2, "mm", "mm", "")], joined=5, deleted=1)
        public, _ = rematch.summary(r, {})
        new = public["groups"]["new"]
        self.assertEqual((new["people"], new["judges"]["village"]["next_day"], new["ear"]["village"]["next_day"]), (1, [1, 2], [2, 2]))
        self.assertEqual(public["groups"]["knew"]["judges"]["village"]["before"], [2, 2])
        self.assertEqual(public["groups"]["stopped"]["judges"]["village"]["next_day"], [0, 0])
        self.assertEqual(public["people"], {"started": 5, "finished": 2, "deleted": 1})

    def test_two_judges_must_agree_and_a_doubt_is_not_right(self):
        p = person(0, "mu", "mm", "mm", judges="AB")
        p["clips"][0]["judges"] = {"A": ["meant", "near"], "B": ["near"]}
        new = rematch.summary(answer([p]), {})[0]["groups"]["new"]
        self.assertEqual(new["judges"]["village"]["before"], [0, 2])
        self.assertEqual(new["each"]["A"]["village"]["before"], [1, 2], "the first answer counts")
        self.assertEqual(new["each"]["B"]["village"]["before"], [0, 2])

    def test_no_money_no_time_and_no_number_of_a_person_goes_out(self):
        r = answer([person(4, public=True)])
        text = json.dumps(rematch.summary(r, recordings(r))[0])
        for private in ["rupees", "0.18", "joinedAt", str(START)[:7], "hoursBetween", "speaks", '"person"', '"5']:
            self.assertNotIn(private, text)


if __name__ == "__main__":
    unittest.main()
