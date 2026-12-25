//! 16-bit PCM mono WAV: read it, cut it, write it. Anything else is refused with a clear reason.

use std::fmt;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum WavError {
    NotWav,
    /// The file stops before the sound that its header promises to describe.
    Broken(&'static str),
    NotPcm16 { format: u16, bits: u16 },
    NotMono(u16),
    Rate { want: u32, got: u32 },
    Empty,
}

impl fmt::Display for WavError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            WavError::NotWav => write!(f, "this is not a WAV file"),
            WavError::Broken(what) => write!(f, "the WAV file is broken: {what}"),
            WavError::NotPcm16 { format, bits } => {
                write!(f, "the WAV must be 16-bit PCM, this one has format {format} with {bits} bits")
            }
            WavError::NotMono(n) => write!(f, "the WAV must have one channel, this one has {n}"),
            WavError::Rate { want, got } => write!(f, "the WAV must be {want} Hz, this one is {got} Hz"),
            WavError::Empty => write!(f, "the WAV has no sound in it"),
        }
    }
}

impl std::error::Error for WavError {}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Wav {
    pub rate: u32,
    pub samples: Vec<i16>,
}

const PCM: u16 = 1;
/// WAVE_FORMAT_EXTENSIBLE: the true format sits in the first two bytes of the sub-format id.
const EXTENSIBLE: u16 = 0xFFFE;

fn u16_at(b: &[u8], at: usize) -> u16 {
    u16::from_le_bytes([b[at], b[at + 1]])
}

fn u32_at(b: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]])
}

impl Wav {
    pub fn read(bytes: &[u8]) -> Result<Wav, WavError> {
        if bytes.len() < 12 || &bytes[..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
            return Err(WavError::NotWav);
        }
        let mut rate = None;
        let mut at = 12;
        while at + 8 <= bytes.len() {
            let id = &bytes[at..at + 4];
            let size = u32_at(bytes, at + 4) as usize;
            let body = &bytes[at + 8..];
            match id {
                b"fmt " => {
                    if size < 16 || body.len() < size {
                        return Err(WavError::Broken("the format part is too short"));
                    }
                    let mut format = u16_at(body, 0);
                    let (channels, bits) = (u16_at(body, 2), u16_at(body, 14));
                    if format == EXTENSIBLE && size >= 26 {
                        format = u16_at(body, 24);
                    }
                    if format != PCM || bits != 16 {
                        return Err(WavError::NotPcm16 { format, bits });
                    }
                    if channels != 1 {
                        return Err(WavError::NotMono(channels));
                    }
                    let hz = u32_at(body, 4);
                    if hz == 0 {
                        return Err(WavError::Broken("the sample rate is 0"));
                    }
                    rate = Some(hz);
                }
                b"data" => {
                    let rate = rate.ok_or(WavError::Broken("the sound comes before the format"))?;
                    // A streamed WAV writes its size before it knows it, so the end of the file wins.
                    let end = size.min(body.len());
                    let samples: Vec<i16> =
                        body[..end].chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])).collect();
                    return if samples.is_empty() { Err(WavError::Empty) } else { Ok(Wav { rate, samples }) };
                }
                _ => {}
            }
            // Parts start on even positions.
            at = at.saturating_add(8).saturating_add(size).saturating_add(size & 1);
        }
        Err(WavError::Broken("it has no sound part"))
    }

    pub fn expect_rate(self, want: u32) -> Result<Wav, WavError> {
        if self.rate == want { Ok(self) } else { Err(WavError::Rate { want, got: self.rate }) }
    }

    pub fn seconds(&self) -> f32 {
        self.samples.len() as f32 / self.rate as f32
    }

    /// The sound from `start` to `end` in seconds, with `pad` seconds more on each side where the clip has them.
    /// `None` when nothing is left.
    pub fn cut(&self, start: f32, end: f32, pad: f32) -> Option<Wav> {
        if !(start.is_finite() && end.is_finite() && pad.is_finite()) || end <= start {
            return None;
        }
        let index = |s: f32| ((s.max(0.0) * self.rate as f32).round() as usize).min(self.samples.len());
        let (from, to) = (index(start - pad), index(end + pad));
        (from < to).then(|| Wav { rate: self.rate, samples: self.samples[from..to].to_vec() })
    }

    /// Puts silence before and after. Speech-to-text needs a little room around a single word.
    pub fn with_silence(mut self, seconds: f32) -> Wav {
        let n = (seconds.max(0.0) * self.rate as f32) as usize;
        let mut samples = vec![0; n];
        samples.append(&mut self.samples);
        samples.resize(samples.len() + n, 0);
        Wav { rate: self.rate, samples }
    }

    /// The loudness of the loudest 50 ms, 0 to 1. A clip of pure silence is near 0.
    pub fn peak_level(&self) -> f32 {
        let window = (self.rate as usize / 20).max(1);
        self.samples
            .chunks(window)
            .map(|c| (c.iter().map(|s| (*s as f32 / 32768.0).powi(2)).sum::<f32>() / c.len() as f32).sqrt())
            .fold(0.0, f32::max)
    }

    pub fn write(&self) -> Vec<u8> {
        let size = (self.samples.len() * 2) as u32;
        let mut out = Vec::with_capacity(44 + size as usize);
        out.extend_from_slice(b"RIFF");
        out.extend_from_slice(&(36 + size).to_le_bytes());
        out.extend_from_slice(b"WAVEfmt ");
        out.extend_from_slice(&16u32.to_le_bytes());
        out.extend_from_slice(&PCM.to_le_bytes());
        out.extend_from_slice(&1u16.to_le_bytes());
        out.extend_from_slice(&self.rate.to_le_bytes());
        out.extend_from_slice(&(self.rate * 2).to_le_bytes());
        out.extend_from_slice(&2u16.to_le_bytes());
        out.extend_from_slice(&16u16.to_le_bytes());
        out.extend_from_slice(b"data");
        out.extend_from_slice(&size.to_le_bytes());
        for s in &self.samples {
            out.extend_from_slice(&s.to_le_bytes());
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(seconds: f32) -> Wav {
        let n = (16_000.0 * seconds) as usize;
        Wav { rate: 16_000, samples: (0..n).map(|i| (i % 100) as i16 * 100).collect() }
    }

    #[test]
    fn a_cut_holds_the_span_and_its_padding_and_stays_inside_the_clip() {
        let wav = tone(2.0);
        let mid = wav.cut(0.5, 1.0, 0.1).unwrap();
        assert_eq!(mid.samples, wav.samples[6_400..17_600]);
        assert_eq!(wav.cut(0.0, 5.0, 1.0).unwrap().samples.len(), wav.samples.len());
        for (a, b) in [(1.0, 1.0), (1.5, 1.0), (3.0, 4.0), (f32::NAN, 1.0)] {
            assert_eq!(wav.cut(a, b, 0.0), None, "{a} to {b}");
        }
        assert_eq!(Wav::read(&mid.write()).unwrap(), mid);
    }

    #[test]
    fn reads_what_browsers_and_streams_write() {
        let wav = tone(0.1);
        let plain = wav.write();
        // An extra part with an odd size before the sound.
        let mut odd = plain[..36].to_vec();
        odd.extend_from_slice(b"LIST\x03\0\0\0abc\0");
        odd.extend_from_slice(&plain[36..]);
        assert_eq!(Wav::read(&odd).unwrap(), wav);
        // A stream does not know its size when it writes the header.
        let mut stream = plain.clone();
        stream[40..44].copy_from_slice(&u32::MAX.to_le_bytes());
        assert_eq!(Wav::read(&stream).unwrap(), wav);
    }

    #[test]
    fn refuses_everything_else_and_never_panics() {
        let good = tone(0.1).write();
        let with = |at: usize, v: u16| {
            let mut b = good.clone();
            b[at..at + 2].copy_from_slice(&v.to_le_bytes());
            Wav::read(&b)
        };
        assert_eq!(with(22, 2), Err(WavError::NotMono(2)));
        assert_eq!(with(20, 3), Err(WavError::NotPcm16 { format: 3, bits: 16 }));
        assert_eq!(with(34, 8), Err(WavError::NotPcm16 { format: 1, bits: 8 }));
        assert_eq!(Wav::read(b"ID3\x04 this is an mp3 file"), Err(WavError::NotWav));
        assert_eq!(Wav::read(&good[..44]), Err(WavError::Empty));
        assert_eq!(tone(0.1).expect_rate(8_000), Err(WavError::Rate { want: 8_000, got: 16_000 }));
        for n in 0..good.len().min(200) {
            let _ = Wav::read(&good[..n]);
        }
    }
}
