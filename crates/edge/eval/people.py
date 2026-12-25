"""How many people can speak at the same time? Rides at the pace of a person, each from its own address.

    python3 crates/edge/eval/people.py --edge http://127.0.0.1:8824 --voices http://127.0.0.1:8825     # the mock: free

All start at the same moment and say the same line first, which is the worst case. The limit that shows here is our own
lane of listens (see "The lane of listens" in the README), so the mock gives the same counts as the real Sarvam, as long as
nobody else uses the key. The times are not those of the real one.
"""
import argparse, collections.abc, concurrent.futures, json, os, threading, time

import play
from play import Play, Voices, pct

ME = threading.local()


class Name(collections.abc.Mapping):
    """The headers of `play.call`, with one address for each person."""

    def all(self):
        return {"user-agent": "survive-india-check/1.0", "cf-connecting-ip": getattr(ME, "address", "10.8.0.1")}

    def __getitem__(self, k):
        return self.all()[k]

    def __iter__(self):
        return iter(self.all())

    def __len__(self):
        return len(self.all())


class Person(Play):
    lost = 0

    def judge(self, text, slipped, ear, out):
        super().judge(text, slipped, ear, out)
        self.lost += ear["lost"] if ear else 0


def main():
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--edge", default="http://127.0.0.1:8820")
    a.add_argument("--voices", default="https://api.sarvam.ai")
    a.add_argument("--people", default="1,3,5,10")
    a.add_argument("--scene", default="bengaluru-auto")
    a = a.parse_args()
    play.NAME = Name()
    Play.person = 1
    scene = json.load(open(os.path.join(play.ROOT, "content", "scenes", a.scene + ".json"), encoding="utf8"))
    voices = Voices(a.voices)
    print("| People at the same time | Turns | Close listens lost | Clean words not sure | Blamed by mistake | Planted slips heard | Busy | First sound, median and worst |")
    print("|---|---|---|---|---|---|---|---|")
    for people in map(int, a.people.split(",")):
        all_ = [Person(a.edge, voices, scene, n, lambda _: None) for n in range(people)]

        def ride(p):
            ME.address = f"10.8.{people}.{p.n + 1}"
            return p.run()

        with concurrent.futures.ThreadPoolExecutor(people) as pool:
            errors = [r["error"] for r in pool.map(ride, all_) if "error" in r]
        add = lambda k: sum(getattr(p, k) for p in all_)
        ms = [t["all"] for p in all_ for t in p.turns]
        print(f"| {people} | {len(ms)} | {add('lost')} | {add('unsure')} of {add('words')} | {sum(len(p.blamed) for p in all_)} | {add('caught')} of {add('slips')}"
              f" | {add('busy')} | {pct(ms, 0.5)} and {pct(ms, 1)} ms |{' ' + str(errors) if errors else ''}", flush=True)
        time.sleep(45)  # The lane is empty again.


if __name__ == "__main__":
    main()
