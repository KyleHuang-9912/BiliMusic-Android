//! Live HLS publishing.
//!
//! Android's `MediaPlayer` reads a progressive ADTS body to the end before
//! `prepare()` returns (measured on a device: 13-18 s for a realtime live feed,
//! i.e. never for an endless stream), so the live route publishes finite
//! MPEG-TS segments and a sliding playlist instead. Every segment is a small,
//! fully buffered response the platform can open in milliseconds.

use super::live_ts::{Segment, Segmenter};
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Segments kept in the sliding window (about 12 s of audio).
pub(crate) const LIVE_HLS_WINDOW: usize = 6;
/// Target segment length; the player starts after the first one.
pub(crate) const LIVE_HLS_SEGMENT_MS: u64 = 2_000;
/// A room without playlist requests for this long stops pulling the CDN.
pub(crate) const LIVE_HLS_IDLE_LIMIT: Duration = Duration::from_secs(45);

pub(crate) struct LiveHlsRoom {
    segments: Mutex<VecDeque<Arc<Segment>>>,
    sample_rate: Mutex<u32>,
    segmenter: Mutex<Option<Segmenter>>,
    error: Mutex<Option<String>>,
    finished: AtomicBool,
    pumping: AtomicBool,
    published: AtomicBool,
    reported: AtomicBool,
    bytes_published: AtomicU64,
    last_request: Mutex<Instant>,
}

impl LiveHlsRoom {
    pub(crate) fn new() -> Arc<Self> {
        Arc::new(Self {
            segments: Mutex::new(VecDeque::new()),
            sample_rate: Mutex::new(48_000),
            segmenter: Mutex::new(None),
            error: Mutex::new(None),
            finished: AtomicBool::new(false),
            pumping: AtomicBool::new(false),
            published: AtomicBool::new(false),
            reported: AtomicBool::new(false),
            bytes_published: AtomicU64::new(0),
            last_request: Mutex::new(Instant::now()),
        })
    }

    /// A playlist request keeps the pump alive.
    pub(crate) fn touch(&self) {
        *self.last_request.lock().unwrap() = Instant::now();
    }

    pub(crate) fn idle_for(&self) -> Duration {
        self.last_request.lock().unwrap().elapsed()
    }

    pub(crate) fn finished(&self) -> bool {
        self.finished.load(Ordering::SeqCst)
    }

    pub(crate) fn error(&self) -> Option<String> {
        self.error.lock().unwrap().clone()
    }

    pub(crate) fn finish(&self, message: String) {
        *self.error.lock().unwrap() = Some(message);
        self.finished.store(true, Ordering::SeqCst);
        self.pumping.store(false, Ordering::SeqCst);
    }

    /// A new attempt after a finished room (the player reopens the playlist).
    pub(crate) fn restart(&self) {
        self.finished.store(false, Ordering::SeqCst);
        *self.error.lock().unwrap() = None;
    }

    /// True once, so one route reports its outcome a single time.
    pub(crate) fn mark_reported(&self) -> bool {
        !self.reported.swap(true, Ordering::SeqCst)
    }

    /// Returns true for the caller that has to spawn the pump.
    pub(crate) fn begin_pump(&self) -> bool {
        !self.pumping.swap(true, Ordering::SeqCst)
    }

    pub(crate) fn end_pump(&self) {
        self.pumping.store(false, Ordering::SeqCst);
    }

    pub(crate) fn set_sample_rate(&self, rate: u32) {
        *self.sample_rate.lock().unwrap() = rate;
    }

    /// Queues one ADTS frame; returns the segment that just became available.
    pub(crate) fn push_frame(&self, frame: Vec<u8>) -> Option<Arc<Segment>> {
        let mut slot = self.segmenter.lock().unwrap();
        let rate = *self.sample_rate.lock().unwrap();
        let segmenter = slot.get_or_insert_with(|| Segmenter::new(rate, LIVE_HLS_SEGMENT_MS));
        let segment = Arc::new(segmenter.push(frame)?);
        self.bytes_published
            .fetch_add(segment.data.len() as u64, Ordering::Relaxed);
        let mut window = self.segments.lock().unwrap();
        window.push_back(segment.clone());
        while window.len() > LIVE_HLS_WINDOW {
            window.pop_front();
        }
        self.published.store(true, Ordering::SeqCst);
        Some(segment)
    }

    pub(crate) fn has_segments(&self) -> bool {
        !self.segments.lock().unwrap().is_empty()
    }

    pub(crate) fn published(&self) -> bool {
        self.published.load(Ordering::SeqCst)
    }

    pub(crate) fn bytes_published(&self) -> u64 {
        self.bytes_published.load(Ordering::Relaxed)
    }

    pub(crate) fn playlist(&self) -> Option<String> {
        let window = self.segments.lock().unwrap();
        let first = window.front()?.sequence;
        let target_ms = window
            .iter()
            .map(|segment| segment.duration_ms)
            .max()
            .unwrap_or(LIVE_HLS_SEGMENT_MS);
        let target = target_ms.div_ceil(1000).max(1);
        let mut text = String::from("#EXTM3U\n#EXT-X-VERSION:3\n");
        text.push_str(&format!("#EXT-X-TARGETDURATION:{target}\n"));
        text.push_str(&format!("#EXT-X-MEDIA-SEQUENCE:{first}\n"));
        for segment in window.iter() {
            text.push_str(&format!(
                "#EXTINF:{:.3},\n{}.ts\n",
                segment.duration_ms as f64 / 1000.0,
                segment.sequence
            ));
        }
        Some(text)
    }

    pub(crate) fn segment(&self, sequence: u64) -> Option<Arc<Segment>> {
        self.segments
            .lock()
            .unwrap()
            .iter()
            .find(|segment| segment.sequence == sequence)
            .cloned()
    }
}

pub(crate) type LiveHlsRooms = std::sync::Mutex<HashMap<i64, Arc<LiveHlsRoom>>>;
