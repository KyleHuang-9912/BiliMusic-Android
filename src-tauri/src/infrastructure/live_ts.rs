//! MPEG-TS packaging for the live HLS route.
//!
//! Android's `MediaPlayer` opens a progressive ADTS stream by reading the whole
//! body before `prepare()` returns (measured on device: 13-18 s for a realtime
//! live feed, i.e. never for an endless stream). HLS gives the player finite
//! segments instead, so the same AAC frames are published as 2 s MPEG-TS
//! segments and the platform uses its live HLS path.
//!
//! This module is pure `std`: it is also built standalone to validate the
//! packets against the platform extractor on a device.

pub(crate) const TS_PACKET: usize = 188;
pub(crate) const PAT_PID: u16 = 0x0000;
pub(crate) const PMT_PID: u16 = 0x1000;
pub(crate) const AUDIO_PID: u16 = 0x0101;

/// One published segment: the bytes plus what the playlist has to declare.
#[derive(Clone, Debug)]
pub(crate) struct Segment {
    pub(crate) sequence: u64,
    pub(crate) duration_ms: u64,
    pub(crate) data: Vec<u8>,
}

/// Groups AAC frames (already ADTS-wrapped) into fixed-length TS segments.
pub(crate) struct Segmenter {
    sample_rate: u32,
    frames_per_segment: usize,
    pending: Vec<Vec<u8>>,
    sequence: u64,
    next_pts: u64,
    continuity_audio: u8,
    continuity_psi: u8,
    target_ms: u64,
}

impl Segmenter {
    /// 1024 samples per AAC-LC frame, timestamps in 90 kHz ticks.
    pub(crate) fn new(sample_rate: u32, target_ms: u64) -> Self {
        let rate = sample_rate.clamp(8_000, 96_000);
        let target = target_ms.clamp(500, 10_000);
        let frames = ((rate as u64 * target / 1000) / 1024).max(1) as usize;
        Self {
            sample_rate: rate,
            frames_per_segment: frames,
            pending: Vec::with_capacity(frames),
            sequence: 0,
            next_pts: 0,
            continuity_audio: 0,
            continuity_psi: 0,
            target_ms: target,
        }
    }

    /// Adds one ADTS frame; returns a segment once enough frames are queued.
    pub(crate) fn push(&mut self, frame: Vec<u8>) -> Option<Segment> {
        if frame.len() < 7 {
            return None;
        }
        self.pending.push(frame);
        if self.pending.len() < self.frames_per_segment {
            return None;
        }
        let frames = std::mem::take(&mut self.pending);
        Some(self.segment(frames))
    }

    fn segment(&mut self, frames: Vec<Vec<u8>>) -> Segment {
        let ticks_per_frame = (1024u64 * 90_000 / self.sample_rate as u64).max(1);
        let start_pts = self.next_pts;
        let mut data = Vec::with_capacity(frames.len() * TS_PACKET * 3);
        self.write_pat(&mut data);
        self.write_pmt(&mut data);
        for frame in &frames {
            self.write_frame(&mut data, frame, self.next_pts);
            self.next_pts = self.next_pts.wrapping_add(ticks_per_frame);
        }
        let duration_ms = (frames.len() as u64 * 1024 * 1000 / self.sample_rate as u64)
            .max(1)
            .min(self.target_ms * 2);
        let segment = Segment {
            sequence: self.sequence,
            duration_ms,
            data,
        };
        self.sequence += 1;
        let _ = start_pts;
        segment
    }

    fn write_pat(&mut self, out: &mut Vec<u8>) {
        let mut section = vec![0x00, 0xB0, 0x0D, 0x00, 0x01, 0xC1, 0x00, 0x00];
        section.extend_from_slice(&1u16.to_be_bytes());
        section.extend_from_slice(&(0xE000 | PMT_PID).to_be_bytes());
        let crc = crc32_mpeg(&section);
        section.extend_from_slice(&crc.to_be_bytes());
        let mut payload = vec![0x00];
        payload.extend_from_slice(&section);
        emit(
            out,
            PAT_PID,
            &mut self.continuity_psi,
            true,
            None,
            &payload,
        );
    }

    fn write_pmt(&mut self, out: &mut Vec<u8>) {
        let mut section = vec![0x02, 0xB0, 0x12, 0x00, 0x01, 0xC1, 0x00, 0x00];
        section.extend_from_slice(&(0xE000 | AUDIO_PID).to_be_bytes());
        section.extend_from_slice(&[0xF0, 0x00]);
        section.push(0x0F);
        section.extend_from_slice(&(0xE000 | AUDIO_PID).to_be_bytes());
        section.extend_from_slice(&[0xF0, 0x00]);
        let crc = crc32_mpeg(&section);
        section.extend_from_slice(&crc.to_be_bytes());
        let mut payload = vec![0x00];
        payload.extend_from_slice(&section);
        emit(
            out,
            PMT_PID,
            &mut self.continuity_psi,
            true,
            None,
            &payload,
        );
    }

    fn write_frame(&mut self, out: &mut Vec<u8>, frame: &[u8], pts: u64) {
        let mut pes = Vec::with_capacity(frame.len() + 14);
        pes.extend_from_slice(&[0x00, 0x00, 0x01, 0xC0]);
        let length = frame.len() + 8;
        pes.extend_from_slice(&(length.min(0xFFFF) as u16).to_be_bytes());
        pes.extend_from_slice(&[0x80, 0x80, 0x05]);
        pes.extend_from_slice(&encode_pts(pts));
        pes.extend_from_slice(frame);
        // PCR leads the PTS so players can derive a stable clock.
        let pcr = pts.saturating_sub(1_800);
        emit(
            out,
            AUDIO_PID,
            &mut self.continuity_audio,
            true,
            Some(pcr),
            &pes,
        );
    }
}

/// Writes one PES/section payload as consecutive 188-byte transport packets.
fn emit(
    out: &mut Vec<u8>,
    pid: u16,
    continuity: &mut u8,
    pusi: bool,
    pcr: Option<u64>,
    payload: &[u8],
) {
    const PACKET: usize = TS_PACKET;
    let mut offset = 0usize;
    let mut first = true;
    while offset < payload.len() {
        let remaining = payload.len() - offset;
        let has_pcr = first && pcr.is_some();
        let pcr_len = if has_pcr { 6 } else { 0 };
        // 184 payload bytes fill a packet exactly; anything shorter needs an
        // adaptation field, which itself costs two bytes before stuffing.
        let plain = PACKET - 4;
        let with_af = plain - 2 - pcr_len;
        let take = if has_pcr || remaining < plain {
            remaining.min(with_af)
        } else {
            plain
        };
        let need_af = has_pcr || remaining < plain;
        debug_assert!(take > 0);
        let mut packet = Vec::with_capacity(PACKET);
        packet.push(0x47);
        packet.push(((if first && pusi { 1 } else { 0 }) << 6) | ((pid >> 8) as u8 & 0x1F));
        packet.push((pid & 0xFF) as u8);
        packet.push(((if need_af { 3 } else { 1 }) << 4) | (*continuity & 0x0F));
        *continuity = continuity.wrapping_add(1) & 0x0F;
        if need_af {
            let stuffing = plain - 2 - pcr_len - take;
            packet.push((1 + pcr_len + stuffing) as u8);
            packet.push(if has_pcr { 0x10 } else { 0x00 });
            if let Some(value) = pcr.filter(|_| has_pcr) {
                packet.extend_from_slice(&encode_pcr(value));
            }
            packet.extend(std::iter::repeat(0xFF).take(stuffing));
        }
        packet.extend_from_slice(&payload[offset..offset + take]);
        debug_assert_eq!(packet.len(), PACKET);
        out.extend_from_slice(&packet);
        offset += take;
        first = false;
    }
}

fn encode_pts(pts: u64) -> [u8; 5] {
    let p = pts & 0x1_FFFF_FFFF;
    [
        0x21 | (((p >> 30) & 0x07) as u8) << 1,
        (p >> 22) as u8,
        0x01 | ((((p >> 15) & 0x7F) as u8) << 1),
        (p >> 7) as u8,
        0x01 | (((p & 0x7F) as u8) << 1),
    ]
}

fn encode_pcr(pcr: u64) -> [u8; 6] {
    let base = pcr & 0x1_FFFF_FFFF;
    [
        (base >> 25) as u8,
        (base >> 17) as u8,
        (base >> 9) as u8,
        (base >> 1) as u8,
        (((base & 0x01) as u8) << 7) | 0x7E,
        0x00,
    ]
}

fn crc32_mpeg(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFF_FFFF;
    for byte in data {
        crc ^= (*byte as u32) << 24;
        for _ in 0..8 {
            crc = if crc & 0x8000_0000 != 0 {
                (crc << 1) ^ 0x04C1_1DB7
            } else {
                crc << 1
            };
        }
    }
    crc
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frame(payload_len: usize) -> Vec<u8> {
        let length = payload_len + 7;
        let mut frame = vec![
            0xFF,
            0xF1,
            0x4C,
            0x80 | ((length >> 11) & 0x03) as u8,
            ((length >> 3) & 0xFF) as u8,
            (((length & 0x07) << 5) as u8) | 0x1F,
            0xFC,
        ];
        frame.extend(std::iter::repeat(0x11).take(payload_len));
        frame
    }

    #[test]
    fn every_transport_packet_is_exactly_188_bytes_and_starts_with_the_sync_byte() {
        let mut segmenter = Segmenter::new(48_000, 2_000);
        let mut segment = None;
        for _ in 0..segmenter.frames_per_segment {
            segment = segmenter.push(frame(342));
        }
        let segment = segment.expect("segment");
        assert_eq!(segment.data.len() % TS_PACKET, 0);
        for packet in segment.data.chunks(TS_PACKET) {
            assert_eq!(packet[0], 0x47);
        }
        // PAT, PMT plus at least one packet per frame.
        assert!(segment.data.len() / TS_PACKET >= segmenter.frames_per_segment + 2);
        assert_eq!(segment.sequence, 0);
        assert!(segment.duration_ms >= 1_900 && segment.duration_ms <= 2_100);
    }

    #[test]
    fn a_segment_carries_pat_and_pmt_for_the_audio_pid() {
        let mut segmenter = Segmenter::new(48_000, 2_000);
        let mut segment = None;
        for _ in 0..segmenter.frames_per_segment {
            segment = segmenter.push(frame(342));
        }
        let data = segment.expect("segment").data;
        let first_pid = u16::from_be_bytes([(data[1] & 0x1F) as u8 | 0, data[2]]);
        assert_eq!(first_pid, PAT_PID);
        let pmt = &data[TS_PACKET..TS_PACKET * 2];
        let pmt_pid = ((pmt[1] as u16 & 0x1F) << 8) | pmt[2] as u16;
        assert_eq!(pmt_pid, PMT_PID);
        // The PMT section names stream_type 0x0F (ADTS AAC) on the audio PID.
        let payload = &pmt[5..];
        assert!(payload.windows(2).any(|pair| pair == [0x0F, 0xE1]));
    }

    #[test]
    fn the_sequence_number_advances_with_each_published_segment() {
        let mut segmenter = Segmenter::new(44_100, 2_000);
        let mut sequences = Vec::new();
        for _ in 0..(segmenter.frames_per_segment * 3) {
            if let Some(segment) = segmenter.push(frame(200)) {
                sequences.push(segment.sequence);
            }
        }
        assert_eq!(sequences, vec![0, 1, 2]);
    }
}
