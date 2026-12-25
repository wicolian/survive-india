"""Real people reading known sentences: where the recordings are, and how to get single clips.

    python3 corpora.py            fetch the line lists (small), no audio
    python3 corpora.py kn ta      some languages

Nothing needs a login. The audio stays in lab/human/cache, outside git: its licence is not ours.
OpenSLR zips are read with HTTP ranges, so only the chosen clips are downloaded.
"""
import concurrent.futures as cf, csv, io, json, os, subprocess, sys, tarfile, time, zipfile, zlib
import requests
from client import CACHE, RATE, write

INDEX = os.path.join(CACHE, "index")
CODES = {l: f"{l}-IN" for l in "kn ta te ml mr gu bn hi pa od".split()}
SETS = {"kn-clean": "kn-IN-clean", "ta-clean": "ta-IN-clean"}  # a second set of a language: its file name
NAMES = dict(kn="Kannada", ta="Tamil", te="Telugu", ml="Malayalam", mr="Marathi", gu="Gujarati", bn="Bengali",
             hi="Hindi", pa="Punjabi", od="Odia")
SLR = "https://www.openslr.org/resources"
MIRRORS = ("https://www.openslr.org", "https://openslr.trmal.net", "https://openslr.elda.org")
# language: (zip, line list or None when it is inside the zip, sex)
OPENSLR = {
    "kn": [("79/kn_in_female.zip", "79/line_index_female.tsv", "female"), ("79/kn_in_male.zip", "79/line_index_male.tsv", "male")],
    "ta": [("65/ta_in_female.zip", "65/line_index_female.tsv", "female"), ("65/ta_in_male.zip", "65/line_index_male.tsv", "male")],
    "te": [("66/te_in_female.zip", "66/line_index_female.tsv", "female"), ("66/te_in_male.zip", "66/line_index_male.tsv", "male")],
    "ml": [("63/ml_in_female.zip", "63/line_index_female.tsv", "female"), ("63/ml_in_male.zip", "63/line_index_male.tsv", "male")],
    "gu": [("78/gu_in_female.zip", "78/line_index_female.tsv", "female"), ("78/gu_in_male.zip", "78/line_index_male.tsv", "male")],
    "mr": [("64/mr_in_female.zip", "64/line_index.tsv", "female")],
    "bn": [("37/bn_in.zip", None, "")],
}
# Common Voice 17: the split, and how many rows at most. The Bengali set is large, so only a part of its test split is read.
COMMON_VOICE = {"hi": ("validated", 99999), "mr": ("validated", 99999), "bn": ("test", 4000)}
# Common Voice 22, for the two languages that version 17 does not hold on that mirror.
COMMON_VOICE_22 = {"pa": "pa-IN", "od": "or"}
CV22 = "https://huggingface.co/datasets/fsicoli/common_voice_22_0/resolve/main"
FLEURS = {"pa": "pa_in", "od": "or_in"}
# Only for tune.py: sets that the test of that language does not use. The parts are the splits. "other" clips have less than 2 votes.
TUNE_CV22 = {"ta": ("ta", ("test",)), "te": ("te", ("dev", "test", "train", "other")), "ml": ("ml", ("test", "other")),
             "pa": ("pa-IN", ("other",)), "od": ("or", ("other",))}
TUNE_FLEURS = {"gu": "gu_in"}
CV_ROWS = "https://datasets-server.huggingface.co/rows?dataset=fixie-ai/common_voice_17_0"
_http = requests.Session()


def get(url, **kw):
    for n, wait in enumerate((1, 2, 5, 15, 30, 60, 0)):
        try:
            r = _http.get(url.replace(MIRRORS[0], MIRRORS[n % 3]), timeout=90, **kw)
            if r.status_code in (200, 206):
                return r
            why = r.status_code
        except requests.RequestException as e:
            why = type(e).__name__
        time.sleep(wait)
    raise RuntimeError(f"{url[:120]} gave {why}")


class Remote(io.RawIOBase):
    """A file on a web server, read in ranges of at least 64 KB."""

    def __init__(self, url):
        self.url, self.at, self.buf, self.buf_at = url, 0, b"", 0
        self.size = int(get(url, headers={"Range": "bytes=0-0"}).headers["content-range"].split("/")[1])

    def seekable(self):
        return True

    def readable(self):
        return True

    def seek(self, n, whence=0):
        self.at = {0: 0, 1: self.at, 2: self.size}[whence] + n
        return self.at

    def tell(self):
        return self.at

    def read(self, n=-1):
        n = self.size - self.at if n is None or n < 0 else min(n, self.size - self.at)
        if n <= 0:
            return b""
        if not (self.buf_at <= self.at and self.at + n <= self.buf_at + len(self.buf)):
            end = min(self.size, self.at + max(n, 65536)) - 1
            self.buf, self.buf_at = get(self.url, headers={"Range": f"bytes={self.at}-{end}"}).content, self.at
        out = self.buf[self.at - self.buf_at:][:n]
        self.at += len(out)
        return out

    def readinto(self, b):
        d = self.read(len(b))
        b[:len(d)] = d
        return len(d)


_zips = {}


def open_zip(part):
    if part not in _zips:
        _zips[part] = zipfile.ZipFile(Remote(f"{SLR}/{part}"))
    return _zips[part]


def kept(name, make):
    """A list kept on disk as JSON lines."""
    path = os.path.join(INDEX, name + ".jsonl")
    if not os.path.exists(path):
        rows = make()
        write(path, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode())
    with open(path) as f:
        return [json.loads(x) for x in f]


def openslr(lang):
    rows = []
    for part, listing, sex in OPENSLR.get(lang, []):
        z = open_zip(part)
        files = {os.path.splitext(os.path.basename(i.filename))[0]: i for i in z.infolist() if i.filename.endswith(".wav")}
        if listing:
            text = get(f"{SLR}/{listing}").content.decode("utf-8")
        else:
            text = z.read(next(n for n in z.namelist() if n.endswith("line_index.tsv"))).decode("utf-8")
        for line in text.splitlines():
            cells = [c.strip() for c in line.split("\t") if c.strip()]
            if cells:
                cells[0] = cells[0].removesuffix(".wav")
            if len(cells) < 2 or cells[0] not in files:
                continue
            i = files[cells[0]]
            # 48 kHz, 16 bit, mono: the size gives the length.
            rows.append(dict(id=cells[0], source="openslr-" + part.split("/")[0], part=part, file=i.filename,
                             speaker=cells[0].rsplit("_", 1)[0], sex=sex, text=cells[-1], seconds=round((i.file_size - 44) / 96000, 2)))
    return rows


def common_voice(lang):
    split, most = COMMON_VOICE[lang]
    rows, at, total = [], 0, 1
    while at < total:
        v = get(f"{CV_ROWS}&config={lang}&split={split}&offset={at}&length=100").json()
        total = min(most, v["num_rows_total"])
        for r in v["rows"]:
            d = r["row"]
            rows.append(dict(id=os.path.splitext(os.path.basename(d["path"]))[0], source="common-voice-17", part=f"{lang}/{split}",
                             file=r["row_idx"], speaker="cv_" + d["client_id"][:12], sex=(d["gender"] or "").split("_")[0],
                             text=d["sentence"], votes=[d["up_votes"], d["down_votes"]]))
        at += 100
        time.sleep(0.4)
    return rows


def common_voice_22(cv, splits=("dev", "test", "train")):
    rows = []
    table = lambda name: csv.DictReader(io.StringIO(get(f"{CV22}/transcript/{cv}/{name}.tsv").content.decode("utf-8")), delimiter="\t", quoting=csv.QUOTE_NONE)
    length = {d["clip"]: int(d["duration[ms]"]) / 1000 for d in table("clip_durations")}
    for split in splits:
        for d in table(split):
            rows.append(dict(id=d["path"].removesuffix(".mp3"), source="common-voice-22", part=f"{cv}/{split}", file=d["path"],
                             speaker="cv_" + d["client_id"][:12], sex=(d["gender"] or "").split("_")[0], text=d["sentence"],
                             seconds=round(length[d["path"]], 2), votes=[int(d["up_votes"]), int(d["down_votes"])]))
    return rows


def fleurs(name):
    rows = []
    for split in ("dev", "test", "train"):
        text = get(f"https://huggingface.co/datasets/google/fleurs/resolve/main/data/{name}/{split}.tsv").content.decode("utf-8")
        for c in csv.reader(io.StringIO(text), delimiter="\t", quoting=csv.QUOTE_NONE):
            # The set gives no speaker ids.
            rows.append(dict(id=c[1].removesuffix(".wav"), source="fleurs", part=f"{name}/{split}", file=c[1], speaker="",
                             sex=c[6].lower(), text=c[2], sentence=int(c[0]), seconds=round(int(c[5]) / RATE, 2)))
    return rows


def lines(lang):
    """Every recording of a language that we can get, with its text."""
    out = []
    if lang in OPENSLR:
        out += kept(f"openslr-{lang}", lambda: openslr(lang))
    if lang in COMMON_VOICE:
        out += kept(f"cv-{lang}", lambda: common_voice(lang))
    if lang in COMMON_VOICE_22:
        out += kept(f"cv22-{lang}", lambda: common_voice_22(COMMON_VOICE_22[lang]))
    if lang in FLEURS:
        out += kept(f"fleurs-{lang}", lambda: fleurs(FLEURS[lang]))
    return out


def tune_lines(lang):
    """More recordings, only for the tuning set of a language."""
    out = []
    if lang in TUNE_CV22:
        out += kept(f"tune-cv22-{lang}", lambda: common_voice_22(*TUNE_CV22[lang]))
    if lang in TUNE_FLEURS:
        out += kept(f"tune-fleurs-{lang}", lambda: fleurs(TUNE_FLEURS[lang]))
    return out


def code_of(lang):
    return CODES[lang.split("-")[0]]


def file_of(lang):
    """The name of the files of a language, or of a second set of it."""
    return SETS.get(lang) or CODES[lang]


def path_of(c):
    return os.path.join(CACHE, "audio", c["source"], c["id"] + ".wav")


def _ffmpeg(command, data):
    for wait in (2, 5, 10, 20, 0):
        try:
            return subprocess.run(command, input=data, capture_output=True, check=True).stdout
        except (BlockingIOError, subprocess.CalledProcessError):  # often: the machine has no free process now
            time.sleep(wait)
    raise RuntimeError("ffmpeg could not start")


def _save(c, data):
    wav = _ffmpeg(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(RATE), "-c:a", "pcm_s16le", "-f", "wav", "-fflags", "+bitexact", "-threads", "1", "pipe:1"], data)
    # A streamed WAV holds a wrong length. Write the header again.
    import numpy as np
    from client import wav_bytes
    raw = wav[wav.find(b"data") + 8:]
    write(path_of(c), wav_bytes(np.frombuffer(raw[: len(raw) // 2 * 2], "<i2").astype(np.float32) / 32767))


def _from_zip(part, name):
    """One file of a remote zip, with one request. Safe to run in parallel."""
    i = open_zip(part).getinfo(name)
    end = i.header_offset + 30 + 1024 + i.compress_size
    b = get(f"{SLR}/{part}", headers={"Range": f"bytes={i.header_offset}-{end}"}).content
    at = 30 + int.from_bytes(b[26:28], "little") + int.from_bytes(b[28:30], "little")
    data = b[at: at + i.compress_size]
    data = zlib.decompress(data, -15) if i.compress_type == zipfile.ZIP_DEFLATED else data
    assert zlib.crc32(data) == i.CRC, f"{name} came broken"
    return data


def fetch(clips):
    """Downloads the clips that are not on disk yet, as 16 kHz mono WAV."""
    todo = [c for c in clips if not os.path.exists(path_of(c))]
    tars = {}
    zipped = [c for c in todo if c["source"].startswith("openslr")]
    for part in {c["part"] for c in zipped}:
        open_zip(part)
    with cf.ThreadPoolExecutor(2) as ex:
        list(ex.map(lambda c: _save(c, _from_zip(c["part"], c["file"])), zipped))
    for c in todo:
        if c["source"].startswith("openslr"):
            continue
        if c["source"] == "common-voice-17":
            row = get(f"{CV_ROWS}&config={c['part'].split('/')[0]}&split={c['part'].split('/')[1]}&offset={c['file']}&length=1").json()["rows"][0]["row"]
            assert row["sentence"] == c["text"], f"the row of {c['id']} moved"
            _save(c, get(row["audio"][0]["src"]).content)
            time.sleep(0.3)
        else:
            tars.setdefault(c["part"], {})[c["file"]] = c
    for part, want in tars.items():
        where, split = part.split("/")
        packed = where.endswith("_in")
        url = (f"https://huggingface.co/datasets/google/fleurs/resolve/main/data/{where}/audio/{split}.tar.gz" if packed
               else f"{CV22}/audio/{where}/{split}/{where}_{split}_0.tar")
        r = _http.get(url, stream=True, timeout=90)
        r.raise_for_status()
        with tarfile.open(fileobj=r.raw, mode="r|gz" if packed else "r|") as t:
            for m in t:
                c = want.pop(os.path.basename(m.name), None)
                if c:
                    _save(c, t.extractfile(m).read())
                if not want:
                    break
        r.close()
        assert not want, f"not in the archive: {list(want)[:3]}"
    return len(todo)


if __name__ == "__main__":
    for l in sys.argv[1:] or CODES:
        rows = lines(l)
        speakers = {r["speaker"] for r in rows if r["speaker"]}
        print(l, len(rows), "recordings,", len(speakers) or "no ids for", "speakers,", {s: sum(r["sex"] == s for r in rows) for s in {r["sex"] for r in rows}})
