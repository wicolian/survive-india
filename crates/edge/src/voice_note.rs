//! The small subset of Ogg Opus that fits a phone voice note. Validate the
//! entire stream, including the work implied by each packet, before decoding.
use crate::desk::{clip, LONGEST_CLIP, RATE, SHORTEST_CLIP};
use opus_decoder::OpusDecoder;
use sarvam::wav::Wav;

pub const MAX_BYTES: usize = 400 * 1024;
const CLOCK: usize = 48_000;
const MAX_TICKS: usize = CLOCK * LONGEST_CLIP as usize;
const MAX_PACKET_TICKS: usize = 5760; // 120 ms

// Ogg uses the non-reflected CRC-32, with its own field set to zero.
fn checksum(page: &[u8]) -> u32 {
    let mut crc = 0u32;
    for (i, &byte) in page.iter().enumerate() {
        if !(22..26).contains(&i) {
            crc ^= (byte as u32) << 24;
        }
        for _ in 0..8 {
            crc = if crc >> 31 == 1 { (crc << 1) ^ 0x04c11db7 } else { crc << 1 };
        }
    }
    crc
}

// RFC 6716, section 3.1. Even a tiny packet can describe many frames.
fn ticks(packet: &[u8]) -> Option<usize> {
    let toc = *packet.first()?;
    let frame = match toc >> 3 {
        0..=11 => [480, 960, 1920, 2880][(toc >> 3 & 3) as usize],
        12..=15 => 480 << (toc >> 3 & 1),
        _ => 120 << (toc >> 3 & 3),
    };
    let count = match toc & 3 {
        0 => 1,
        3 => (packet.get(1)? & 63) as usize,
        _ => 2,
    };
    let n = frame * count;
    (n > 0 && n <= MAX_PACKET_TICKS && packet.len() <= 4096).then_some(n)
}

pub fn decode(mut file: &[u8]) -> Option<Wav> {
    if file.len() > MAX_BYTES {
        return None;
    }
    let serial = file.get(14..18)?;
    let mut seq = 0u32;
    let mut skip = 0;
    let mut packets = Vec::new();
    let mut total = 0;
    let end = loop {
        let header = file.get(..27)?;
        let flags = header[5];
        // Single stream, complete packets per page, one page per header.
        if &header[..5] != b"OggS\0"
            || &header[14..18] != serial
            || header[18..22] != seq.to_le_bytes()
            || !matches!((seq, flags), (0, 2) | (1, 0) | (2.., 0 | 4))
        {
            return None;
        }
        let granule = usize::try_from(u64::from_le_bytes(header[6..14].try_into().ok()?)).ok()?;
        let mut at = 27 + header[26] as usize;
        let sizes = file.get(27..at)?;
        if *sizes.last()? == 255 {
            return None;
        }
        let mut start = at;
        for &n in sizes {
            at += n as usize;
            if n == 255 {
                continue;
            }
            let packet = file.get(start..at)?;
            match seq {
                0 if packet.len() == 19
                    && packet.starts_with(b"OpusHead\x01\x01")
                    && packet[16..] == [0, 0, 0]
                    && at == 27 + sizes.len() + 19 =>
                {
                    skip = u16::from_le_bytes([packet[10], packet[11]]) as usize;
                    if skip > CLOCK / 10 {
                        return None;
                    }
                }
                1 if start == 27 + sizes.len() && packet.starts_with(b"OpusTags") => (),
                0 | 1 => return None,
                _ => {
                    let n = ticks(packet)?;
                    total += n;
                    if total > MAX_TICKS + skip + MAX_PACKET_TICKS {
                        return None;
                    }
                    packets.push((packet, n));
                }
            }
            start = at;
        }
        if header[22..26] != checksum(&file[..at]).to_le_bytes() {
            return None;
        }
        file = &file[at..];
        if flags == 4 {
            if !file.is_empty() || granule > total || granule < total - packets.last()?.1 {
                return None;
            }
            break granule;
        }
        if granule != total {
            return None;
        }
        seq += 1;
    };
    let length = end.checked_sub(skip)?;
    if !((SHORTEST_CLIP * CLOCK as f32) as usize..=MAX_TICKS).contains(&length) {
        return None;
    }
    let ratio = CLOCK / RATE as usize;
    let mut decoder = OpusDecoder::new(RATE, 1).ok()?;
    let mut samples = Vec::with_capacity(total / ratio);
    let mut pcm = [0; MAX_PACKET_TICKS / 3];
    for (packet, n) in packets {
        let got = decoder.decode(packet, &mut pcm, false).ok()?;
        if got * ratio != n {
            return None;
        }
        samples.extend_from_slice(&pcm[..got]);
    }
    samples.truncate(end / ratio);
    samples.drain(..skip / ratio);
    clip(&Wav { rate: RATE, samples }.write(), LONGEST_CLIP).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn note(seconds: &str) -> Vec<u8> {
        let mp3 = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web/public/literal/village-slip.mp3");
        let output = Command::new("ffmpeg")
            .args([
                "-v",
                "error",
                "-stream_loop",
                "-1",
                "-i",
                mp3,
                "-t",
                seconds,
                "-ar",
                "48000",
                "-ac",
                "1",
                "-c:a",
                "libopus",
                "-f",
                "ogg",
                "-",
            ])
            .output()
            .unwrap();
        assert!(output.status.success());
        output.stdout
    }

    #[test]
    fn the_ear_gets_one_second_of_the_lizard_recording() {
        let wav = decode(&note("1")).unwrap();
        assert_eq!((wav.rate, wav.samples.len()), (16_000, 16_000));
        assert!(wav.peak_level() > 0.02);
    }

    #[test]
    fn refuses_a_long_truncated_or_corrupt_note() {
        assert!(decode(&note("12.1")).is_none());
        let mut file = note("1");
        assert!(decode(&file[..file.len() - 1]).is_none());
        *file.last_mut().unwrap() ^= 1;
        assert!(decode(&file).is_none());
    }
}
