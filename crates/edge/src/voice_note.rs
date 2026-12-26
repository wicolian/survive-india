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
    let mut previous = 0;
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
        let page_start = total;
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
            if !file.is_empty() {
                return None;
            }
            // Phone clocks can jump between pages. Only use the final
            // page's elapsed time to remove padding from its last packet.
            // Never allocate silence for gaps or trim earlier packets.
            let elapsed = granule.checked_sub(previous)?;
            let padding = (total - page_start).saturating_sub(elapsed);
            if padding > packets.last()?.1 {
                return None;
            }
            break total - padding;
        }
        if seq >= 2 {
            previous = granule;
            // Some phones never mark the last page: Telegram for iPhone before
            // 26 Oct 2026, and often its older Android recorder. A file that
            // stops right after a whole page of sound is complete. Without the
            // mark there is no padding to remove.
            if file.is_empty() {
                break total;
            }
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
        if got != n / ratio {
            return None;
        }
        samples.extend_from_slice(pcm.get(..got)?);
    }
    // The decoded count, after pre-skip and final padding, sets the limit.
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
                "-af",
                "aresample=48000,asetpts=N/SR/TB",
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
    fn refuses_invalid_opus_without_interrupting_the_player() {
        assert!(decode(include_bytes!("../tests/data/invalid-opus.ogg")).is_none());
    }

    #[test]
    fn a_gap_in_the_phone_clock_does_not_add_samples() {
        let mut file = note("2.5");
        let mut rest = file.as_mut_slice();
        while !rest.is_empty() {
            let sizes = &rest[27..27 + rest[26] as usize];
            let size = 27 + sizes.len() + sizes.iter().map(|&n| n as usize).sum::<usize>();
            let (page, tail) = rest.split_at_mut(size);
            let time = u64::from_le_bytes(page[6..14].try_into().unwrap());
            if time > 0 {
                page[6..14].copy_from_slice(&(time + 240).to_le_bytes());
                let crc = checksum(page);
                page[22..26].copy_from_slice(&crc.to_le_bytes());
            }
            rest = tail;
        }
        assert_eq!(decode(&file).unwrap().samples.len(), 40_000);
    }

    #[test]
    fn pre_skip_can_exceed_a_tenth_of_a_second() {
        let mut file = note("1");
        let header = &mut file[..27 + 1 + 19];
        let skip = u16::from_le_bytes(header[38..40].try_into().unwrap());
        header[38..40].copy_from_slice(&(skip + 9600).to_le_bytes());
        let crc = checksum(header);
        header[22..26].copy_from_slice(&crc.to_le_bytes());
        assert_eq!(decode(&file).unwrap().samples.len(), 12_800);
    }

    #[test]
    fn a_phone_may_leave_out_the_end_mark() {
        let mut file = note("1");
        let last = file.windows(5).rposition(|w| w == b"OggS\0").unwrap();
        file[last + 5] = 0;
        let crc = checksum(&file[last..]);
        file[last + 22..last + 26].copy_from_slice(&crc.to_le_bytes());
        // 51 packets of 20 ms, less the 312 ticks before the sound starts.
        assert_eq!(decode(&file).unwrap().samples.len(), (51 * 960 - 312) / 3);
        // Cut in the middle of its last page, it is not whole.
        assert!(decode(&file[..file.len() - 1]).is_none());
        assert!(decode(&file[..last + 27]).is_none());
    }

    #[test]
    fn refuses_a_long_truncated_or_corrupt_note() {
        assert_eq!(decode(&note("11.9")).unwrap().samples.len(), 190_400);
        assert!(decode(&note("12.1")).is_none());
        let mut file = note("1");
        assert!(decode(&file[..file.len() - 1]).is_none());
        *file.last_mut().unwrap() ^= 1;
        assert!(decode(&file).is_none());
    }
}
