//! Live FLV demultiplexing for the audio-only local route.
//!
//! Bilibili publishes no audio-only live stream: every playable line is an FLV
//! (or TS) container that carries an AAC track next to H.264/HEVC video, and the
//! `only_audio` request flag is not honoured by the web endpoints (verified
//! against a live room: the response still contains video tags). The local proxy
//! therefore parses the FLV tag stream, keeps the AAC frames and wraps them in
//! ADTS so the platform audio engine can play them without downloading or
//! decoding any video.

const FLV_HEADER: usize = 9;
const TAG_HEADER: usize = 11;
const TAG_FOOTER: usize = 4;
const MAX_TAG: usize = 4 * 1024 * 1024;
const SAMPLE_RATES: [u32; 13] = [
    96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350,
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct AacConfig {
    /// MPEG-4 audio object type (2 = AAC LC).
    pub(crate) object_type: u8,
    /// Index into `SAMPLE_RATES`.
    pub(crate) frequency_index: u8,
    pub(crate) channels: u8,
}

impl AacConfig {
    /// The AudioSpecificConfig that opens an AAC stream in FLV.
    fn from_asc(bytes: &[u8]) -> Option<Self> {
        if bytes.len() < 2 {
            return None;
        }
        let object_type = (bytes[0] >> 3) & 0x1F;
        let frequency_index = ((bytes[0] & 0x07) << 1) | ((bytes[1] >> 7) & 0x01);
        let channels = (bytes[1] >> 3) & 0x0F;
        (object_type > 0
            && object_type < 5
            && (frequency_index as usize) < SAMPLE_RATES.len()
            && channels > 0)
            .then_some(Self {
                object_type,
                frequency_index,
                channels,
            })
    }

    pub(crate) fn sample_rate(self) -> u32 {
        SAMPLE_RATES[self.frequency_index as usize]
    }
}

/// One AAC frame with its ADTS header, ready for a raw `audio/aac` stream.
pub(crate) fn adts_frame(config: AacConfig, payload: &[u8]) -> Option<Vec<u8>> {
    let length = payload.len() + 7;
    if payload.is_empty() || length > 0x1FFF {
        return None;
    }
    let profile = (config.object_type.saturating_sub(1)) & 0x03;
    let header = [
        0xFF,
        0xF1,
        (profile << 6) | (config.frequency_index << 2) | (config.channels >> 2),
        ((config.channels & 0x03) << 6) | ((length >> 11) & 0x03) as u8,
        ((length >> 3) & 0xFF) as u8,
        (((length & 0x07) << 5) as u8) | 0x1F,
        0xFC,
    ];
    let mut frame = Vec::with_capacity(length);
    frame.extend_from_slice(&header);
    frame.extend_from_slice(payload);
    Some(frame)
}

/// Incremental FLV reader that emits ADTS frames as audio tags arrive.
#[derive(Default)]
pub(crate) struct FlvAacDemuxer {
    buffer: Vec<u8>,
    header_done: bool,
    config: Option<AacConfig>,
    skipped_video: u64,
    skipped_frames: u64,
}

impl FlvAacDemuxer {
    pub(crate) fn new() -> Self {
        Self::default()
    }

    pub(crate) fn config(&self) -> Option<AacConfig> {
        self.config
    }

    pub(crate) fn skipped_video(&self) -> u64 {
        self.skipped_video
    }

    pub(crate) fn skipped_frames(&self) -> u64 {
        self.skipped_frames
    }

    /// Feed arbitrary upstream bytes; returns the ADTS frames completed so far.
    pub(crate) fn push(&mut self, data: &[u8]) -> Result<Vec<Vec<u8>>, &'static str> {
        let mut frames = Vec::new();
        if data.is_empty() {
            return Ok(frames);
        }
        self.buffer.extend_from_slice(data);
        if !self.header_done {
            if self.buffer.len() < FLV_HEADER {
                return Ok(frames);
            }
            if &self.buffer[0..3] != b"FLV" {
                return Err("直播流格式错误");
            }
            let data_offset = u32::from_be_bytes([
                self.buffer[5],
                self.buffer[6],
                self.buffer[7],
                self.buffer[8],
            ]) as usize;
            if !(FLV_HEADER..=1024).contains(&data_offset)
                || self.buffer.len() < data_offset + TAG_FOOTER
            {
                return Ok(frames);
            }
            // Header plus PreviousTagSize0.
            self.buffer.drain(..data_offset + TAG_FOOTER);
            self.header_done = true;
        }
        loop {
            if self.buffer.len() < TAG_HEADER {
                break;
            }
            let tag_type = self.buffer[0];
            let size = ((self.buffer[1] as usize) << 16)
                | ((self.buffer[2] as usize) << 8)
                | self.buffer[3] as usize;
            if size > MAX_TAG {
                return Err("直播流数据异常");
            }
            let total = TAG_HEADER + size + TAG_FOOTER;
            if self.buffer.len() < total {
                break;
            }
            // Audio-only output: video and script tags are dropped unread.
            if tag_type == 8 {
                let mut config = self.config;
                let frame = audio_frame(&mut config, &self.buffer[TAG_HEADER..TAG_HEADER + size]);
                self.config = config;
                match frame? {
                    Some(frame) => frames.push(frame),
                    None => self.skipped_frames += 1,
                }
            } else if tag_type == 9 {
                self.skipped_video += 1;
            }
            self.buffer.drain(..total);
        }
        Ok(frames)
    }
}

fn audio_frame(
    config: &mut Option<AacConfig>,
    body: &[u8],
) -> Result<Option<Vec<u8>>, &'static str> {
    if body.len() < 2 {
        return Ok(None);
    }
    // SoundFormat 10 = AAC; the second byte selects config (0) or raw audio (1).
    if body[0] >> 4 != 10 {
        return Ok(None);
    }
    match body[1] {
        0 => {
            if let Some(parsed) = AacConfig::from_asc(&body[2..]) {
                *config = Some(parsed);
            }
            Ok(None)
        }
        1 => {
            let Some(active) = *config else {
                // Without the sequence header the sample rate is unknown.
                return Ok(None);
            };
            if body.len() <= 2 {
                return Ok(None);
            }
            Ok(adts_frame(active, &body[2..]))
        }
        _ => Ok(None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tag(tag_type: u8, body: &[u8]) -> Vec<u8> {
        let mut tag = Vec::new();
        tag.push(tag_type);
        tag.extend_from_slice(&(body.len() as u32).to_be_bytes()[1..]);
        // Timestamp (3) + timestamp extended (1) + stream id (3).
        tag.extend_from_slice(&[0; 7]);
        tag.extend_from_slice(body);
        tag.extend_from_slice(&((body.len() + TAG_HEADER) as u32).to_be_bytes());
        tag
    }

    fn flv() -> Vec<u8> {
        let mut flv = vec![b'F', b'L', b'V', 1, 1, 0, 0, 0, FLV_HEADER as u8];
        flv.extend_from_slice(&0u32.to_be_bytes()); // PreviousTagSize0
        flv.extend_from_slice(&tag(18, b"\x02\x00\x0aondMeta")); // script data
        flv.extend_from_slice(&tag(8, &[0xAF, 0x00, 0x11, 0x90])); // AAC sequence header (48 kHz stereo)
        flv.extend_from_slice(&tag(9, &[0x17, 0x00, 0x00, 0x00, 0x01])); // AVC video
        flv.extend_from_slice(&tag(8, &[0xAF, 0x01, 1, 2, 3, 4])); // raw AAC frame
        flv.extend_from_slice(&tag(8, &[0xAF, 0x01, 5, 6])); // raw AAC frame
        flv
    }

    #[test]
    fn keeps_only_aac_frames_and_wraps_them_in_adts() {
        let mut demuxer = FlvAacDemuxer::new();
        let frames = demuxer.push(&flv()).unwrap();
        assert_eq!(frames.len(), 2);
        assert_eq!(demuxer.skipped_video(), 1);
        let config = demuxer.config().unwrap();
        assert_eq!((config.object_type, config.frequency_index, config.channels), (2, 3, 2));
        assert_eq!(config.sample_rate(), 48000);
        // ADTS: 0xFFF, MPEG-4, no CRC, AAC LC profile, 48 kHz, stereo, 11 bytes.
        assert_eq!(&frames[0][..7], &[0xFF, 0xF1, 0x4C, 0x80, 0x01, 0x7F, 0xFC]);
        assert_eq!(&frames[0][7..], &[1, 2, 3, 4]);
        assert_eq!(frames[0].len(), 7 + 4);
        assert_eq!(&frames[1][7..], &[5, 6]);
    }

    #[test]
    fn fragmented_upstream_bytes_produce_the_same_frames() {
        let source = flv();
        let mut demuxer = FlvAacDemuxer::new();
        let mut frames = Vec::new();
        for chunk in source.chunks(3) {
            frames.extend(demuxer.push(chunk).unwrap());
        }
        assert_eq!(frames.len(), 2);
        assert_eq!(frames[1].len(), 7 + 2);
    }

    #[test]
    fn rejects_non_flv_input_and_oversized_tags() {
        let mut demuxer = FlvAacDemuxer::new();
        assert!(demuxer.push(b"<html>not a stream").is_err());

        let mut oversized = vec![b'F', b'L', b'V', 1, 1, 0, 0, 0, FLV_HEADER as u8];
        oversized.extend_from_slice(&0u32.to_be_bytes());
        // Tag type + a 0xFFFFFF payload size: larger than any real tag.
        oversized.extend_from_slice(&[8, 0xFF, 0xFF, 0xFF]);
        oversized.extend_from_slice(&[0; 7]);
        let mut demuxer = FlvAacDemuxer::new();
        assert!(demuxer.push(&oversized).is_err());
    }

    #[test]
    fn raw_frames_before_the_sequence_header_are_dropped() {
        let mut demuxer = FlvAacDemuxer::new();
        let mut flv = vec![b'F', b'L', b'V', 1, 1, 0, 0, 0, FLV_HEADER as u8];
        flv.extend_from_slice(&0u32.to_be_bytes());
        flv.extend_from_slice(&tag(8, &[0xAF, 0x01, 9, 9]));
        assert!(demuxer.push(&flv).unwrap().is_empty());
        let next = [
            tag(8, &[0xAF, 0x00, 0x11, 0x90]),
            tag(8, &[0xAF, 0x01, 7]),
        ]
        .concat();
        assert_eq!(demuxer.push(&next).unwrap().len(), 1);
    }
}
