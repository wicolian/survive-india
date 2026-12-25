"""WAV files with the standard library only."""
import array
import math
import operator
import struct
import sys

from ._errors import EarError

RATE = 16_000


def read_wav(data):
    """Gives the samples of a WAV file as one channel of floats (-1 to 1), and the sample rate."""
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise EarError("audio", "this is not a WAV file. Convert it first: ffmpeg -i in.m4a -ac 1 -ar 16000 out.wav")
    at, kind = 12, None
    while at + 8 <= len(data):
        name, size = data[at:at + 4], struct.unpack_from("<I", data, at + 4)[0]
        body = at + 8
        if name == b"fmt " and size >= 16 and body + size <= len(data):
            code, channels, rate = struct.unpack_from("<HHI", data, body)
            bits = struct.unpack_from("<H", data, body + 14)[0]
            if code == 0xFFFE and size >= 26:  # WAVE_FORMAT_EXTENSIBLE: the true format is in the sub-format id
                code = struct.unpack_from("<H", data, body + 24)[0]
            kind = code, bits
        elif name == b"data":
            if kind not in _READ or not channels or not rate:
                raise EarError("audio", "this kind of WAV cannot be read. Convert it first: ffmpeg -i in.wav -ac 1 -ar 16000 out.wav")
            # A streamed WAV writes its size before it knows it, so the end of the file wins.
            frame = kind[1] // 8 * channels
            raw = data[body:body + min(size, len(data) - body) // frame * frame]
            samples = _READ[kind](raw)
            if channels > 1:
                samples = [sum(samples[i:i + channels]) / channels for i in range(0, len(samples), channels)]
            return samples, rate
        at = body + size + size % 2
    raise EarError("audio", "the WAV file has no sound part")


def _numbers(code, scale, bias=0):
    def read(raw):
        a = array.array(code, raw)
        if sys.byteorder == "big":
            a.byteswap()
        return [(s - bias) / scale for s in a]
    return read


def _read_24(raw):
    # A 24-bit number is the top of a 32-bit one.
    wide = bytearray(len(raw) // 3 * 4)
    for i in range(3):
        wide[i + 1::4] = raw[i::3]
    return _numbers("i", 2_147_483_648)(bytes(wide))


_READ = {(1, 8): _numbers("B", 128, 128), (1, 16): _numbers("h", 32_768), (1, 24): _read_24, (1, 32): _numbers("i", 2_147_483_648), (3, 32): _numbers("f", 1)}


def resample(samples, rate):
    """To 16 kHz, with a windowed sinc that keeps high tones from folding down."""
    if rate == RATE:
        return samples
    step = math.gcd(rate, RATE)
    up, down = RATE // step, rate // step
    cut = min(1.0, up / down) * 0.95
    reach = math.ceil(16 / cut)
    tables = {}
    ends = [0.0] * reach
    wide = [*ends, *samples, *ends, 0.0]
    out = []
    for i in range(len(samples) * up // down):
        whole, part = divmod(i * down, up)
        table = tables.get(part)
        if table is None:
            weights = [_weight(j - part / up, cut, reach) for j in range(1 - reach, reach + 1)]
            total = sum(weights)
            table = tables[part] = [w / total for w in weights]
        out.append(sum(map(operator.mul, table, wide[whole + 1:whole + 1 + 2 * reach])))
    return out


def _weight(x, cut, reach):
    if abs(x) >= reach:
        return 0.0
    turn = math.pi * x * cut
    return (math.sin(turn) / turn if turn else 1.0) * (0.5 + 0.5 * math.cos(math.pi * x / reach))


def peak_level(samples, rate):
    """The loudness of the loudest 50 ms, 0 to 1."""
    size = max(1, rate // 20)
    parts = (samples[i:i + size] for i in range(0, len(samples), size))
    return math.sqrt(max((sum(map(operator.mul, p, p)) / len(p) for p in parts), default=0.0))


def write_wav(samples, rate):
    """A 16-bit mono WAV file."""
    pcm = array.array("h", (max(-32_768, min(32_767, round(s * 32_768))) for s in samples))
    if sys.byteorder == "big":
        pcm.byteswap()
    raw = pcm.tobytes()
    return struct.pack("<4sI8sIHHIIHH4sI", b"RIFF", 36 + len(raw), b"WAVEfmt ", 16, 1, 1, rate, rate * 2, 2, 16, b"data", len(raw)) + raw
