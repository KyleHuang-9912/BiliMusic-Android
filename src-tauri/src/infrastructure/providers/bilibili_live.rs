use super::*;
use serde_json::{Value, json};

const LIVE_ORIGIN: &str = "https://api.live.bilibili.com";
/// Followed creators are read 50 per page; the whole following list is walked
/// so the live page never hides creators simply because they were followed
/// earlier. A short page ends the walk without waiting for an empty one.
const FOLLOWING_PAGE_SIZE: usize = 50;
/// Space out the following pages: a large list must not look like a burst.
const FOLLOWING_PAGE_PAUSE_MS: u64 = 80;
/// `get_status_info_by_uids` accepts many ids at once; 150 keeps the query
/// around 2.7 KB and was measured to return every id in one response.
const STATUS_BATCH: usize = 150;
/// Space out status batches instead of firing them in one burst.
const STATUS_BATCH_PAUSE_MS: u64 = 120;
/// Audio lives in the FLV line whichever video codec it carries, so ask for all
/// of them and keep every HTTPS host as a fallback line.
const LIVE_CODECS: &str = "0,1,2";
/// Quality tiers tried in order. A room that cannot serve 原画 still has sound.
const LIVE_QUALITIES: [u32; 3] = [10000, 250, 80];

/// One page of the following list as the cloud reports it.
pub struct FollowingPage {
    /// Usable account ids on this page.
    pub mids: Vec<i64>,
    /// Entries the page carried, including ids that were not usable.
    pub len: usize,
    /// Cloud total, `0` when the response omitted it.
    pub total: i64,
    /// Whether the page was full, so another page may follow.
    pub full: bool,
}

fn https_cover(value: Option<&str>) -> Value {
    match value {
        Some(url) if url.starts_with("//") => Value::from(format!("https:{url}")),
        Some(url) if url.starts_with("http://") => {
            Value::from(format!("https://{}", &url["http://".len()..]))
        }
        Some(url) if url.starts_with("https://") => Value::from(url),
        _ => Value::Null,
    }
}

impl BilibiliProvider {
    fn live_api_url(&self, path: &str) -> Url {
        Url::parse(&format!("{LIVE_ORIGIN}{path}")).expect("static live URL")
    }

    /// One page of the following list, plus the total the cloud reported.
    pub async fn live_following_page(&self, page: u32) -> Result<FollowingPage, ProviderError> {
        self.ensure_visitor_cookies().await;
        let catalog = self.creator_catalog("following", "", 0, page).await?;
        let list = catalog["data"]["list"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        let total = catalog["data"]["total"].as_i64().unwrap_or(0).max(0);
        let mids = list
            .iter()
            .filter_map(|creator| creator["mid"].as_i64())
            .filter(|mid| *mid > 0)
            .collect::<Vec<_>>();
        Ok(FollowingPage {
            full: list.len() >= FOLLOWING_PAGE_SIZE,
            mids,
            total,
            len: list.len(),
        })
    }

    /// The signed-in account's uid, or `NotAuthenticated` when logged out.
    pub async fn live_account_uid(&self) -> Result<i64, ProviderError> {
        let nav: Value = self.get_data(self.api_url("/x/web-interface/nav")).await?;
        nav["mid"]
            .as_i64()
            .filter(|value| *value > 0)
            .ok_or(ProviderError::NotAuthenticated)
    }

    /// Walks the whole following list; there is no page cap.
    ///
    /// A creator followed years ago must still appear, so the only stop
    /// conditions are the reported total, a short page, or an empty one.
    pub async fn live_following_all(&self) -> Result<(Vec<i64>, i64), ProviderError> {
        let mut mids: Vec<i64> = Vec::new();
        let mut seen = std::collections::HashSet::new();
        let mut followed = 0i64;
        let mut page = 1u32;
        loop {
            if page > 1 {
                tokio::time::sleep(std::time::Duration::from_millis(
                    FOLLOWING_PAGE_PAUSE_MS,
                ))
                .await;
            }
            let batch = self.live_following_page(page).await?;
            if batch.total > 0 {
                followed = batch.total;
            }
            if batch.len == 0 {
                break;
            }
            for mid in batch.mids {
                if seen.insert(mid) {
                    mids.push(mid);
                }
            }
            if mids.len() as i64 >= followed || !batch.full {
                break;
            }
            page += 1;
        }
        Ok((mids, followed))
    }

    /// Live rooms among the given accounts, resolved in one pass of batches.
    pub(crate) async fn live_rooms(&self, mids: &[i64]) -> Result<Vec<Value>, ProviderError> {
        self.ensure_visitor_cookies().await;
        let mut rooms = Vec::new();
        for (index, chunk) in mids.chunks(STATUS_BATCH).enumerate() {
            // Spread the batches instead of firing them in one burst.
            if index > 0 {
                tokio::time::sleep(std::time::Duration::from_millis(STATUS_BATCH_PAUSE_MS))
                    .await;
            }
            let mut url = self.live_api_url("/room/v1/Room/get_status_info_by_uids");
            for mid in chunk {
                url.query_pairs_mut()
                    .append_pair("uids[]", &mid.to_string());
            }
            let data: Value = self.get_data(url).await?;
            let Some(map) = data.as_object() else {
                continue;
            };
            for room in map.values() {
                // 1 = live now; 0 = offline, 2 = the room is looping a replay.
                if room["live_status"].as_i64() != Some(1) {
                    continue;
                }
                let Some(room_id) = room["room_id"].as_i64().filter(|value| *value > 0) else {
                    continue;
                };
                let face = room.get("face").and_then(Value::as_str);
                let cover = room.get("cover_from_user").and_then(Value::as_str);
                let area = room
                    .get("area_v2_name")
                    .and_then(Value::as_str)
                    .or_else(|| room.get("area_name").and_then(Value::as_str))
                    .unwrap_or("");
                let uname = room.get("uname").and_then(Value::as_str).unwrap_or("");
                let title = room.get("title").and_then(Value::as_str).unwrap_or("");
                rooms.push(json!({
                    "roomId": room_id,
                    "uid": room["uid"].as_i64().unwrap_or(0),
                    "uname": uname,
                    "face": https_cover(face),
                    "title": title,
                    "cover": https_cover(cover),
                    "online": room["online"].as_i64().unwrap_or(0),
                    "area": area,
                    "liveTime": room["live_time"].as_i64().unwrap_or(0),
                }));
            }
        }
        rooms.sort_by_key(|room| -room["online"].as_i64().unwrap_or(0));
        Ok(rooms)
    }

    /// FLV lines for the audio-only proxy, best first.
    ///
    /// Only HTTPS hosts are kept: the application blocks cleartext traffic
    /// outside the local proxy, and the CDN serves the same signed path over TLS.
    /// A room that serves no 原画 line is asked again at lower qualities instead
    /// of failing the whole playback.
    pub async fn live_audio_urls(&self, room_id: i64) -> Result<Vec<String>, ProviderError> {
        for (index, quality) in LIVE_QUALITIES.iter().enumerate() {
            let data = self.live_play_info(room_id, *quality).await?;
            if data["live_status"].as_i64() != Some(1) {
                return Err(ProviderError::Api {
                    code: -1,
                    message: "直播还未开始".into(),
                });
            }
            let urls = audio_line_candidates(&data);
            if !urls.is_empty() {
                return Ok(urls);
            }
            if index + 1 == LIVE_QUALITIES.len() {
                break;
            }
        }
        Err(ProviderError::NoAudio)
    }

    async fn live_play_info(&self, room_id: i64, quality: u32) -> Result<Value, ProviderError> {
        self.ensure_visitor_cookies().await;
        let mut url = self.live_api_url("/xlive/web-room/v2/index/getRoomPlayInfo");
        url.query_pairs_mut()
            .append_pair("room_id", &room_id.to_string())
            .append_pair("protocol", "0")
            .append_pair("format", "0")
            .append_pair("codec", LIVE_CODECS)
            .append_pair("qn", &quality.to_string())
            .append_pair("platform", "web")
            .append_pair("ptype", "8");
        self.get_data(url).await
    }
}

/// Playable FLV lines inside one `getRoomPlayInfo` response.
///
/// The audio track is carried by the FLV line regardless of the video codec it
/// advertises, so an AV1/HEVC-only room still has sound: every `http_stream` +
/// `flv` codec entry contributes its HTTPS hosts. HLS/TS lines are skipped
/// because the proxy demultiplexes FLV only.
fn audio_line_candidates(data: &Value) -> Vec<String> {
    let mut urls: Vec<String> = Vec::new();
    let streams = data["playurl_info"]["playurl"]["stream"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    for stream in &streams {
        if stream["protocol_name"].as_str() != Some("http_stream") {
            continue;
        }
        for format in stream["format"].as_array().into_iter().flatten() {
            if format["format_name"].as_str() != Some("flv") {
                continue;
            }
            for codec in format["codec"].as_array().into_iter().flatten() {
                let base = codec["base_url"].as_str().unwrap_or_default();
                if base.is_empty() {
                    continue;
                }
                for info in codec["url_info"].as_array().into_iter().flatten() {
                    let host = info["host"].as_str().unwrap_or_default();
                    let extra = info["extra"].as_str().unwrap_or_default();
                    if !host.starts_with("https://") {
                        continue;
                    }
                    let candidate = format!("{host}{base}{extra}");
                    if !urls.contains(&candidate) {
                        urls.push(candidate);
                    }
                }
            }
        }
    }
    urls
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn stream(protocol: &str, format: &str, codecs: Value) -> Value {
        json!({
            "protocol_name": protocol,
            "format": [{ "format_name": format, "codec": codecs }],
        })
    }

    fn codec(name: &str, base: &str, hosts: &[&str]) -> Value {
        json!({
            "codec_name": name,
            "base_url": base,
            "url_info": hosts.iter().map(|host| json!({ "host": host, "extra": "?token=1" })).collect::<Vec<_>>(),
        })
    }

    #[test]
    fn every_flv_codec_and_https_host_becomes_a_candidate() {
        let data = json!({
            "playurl_info": { "playurl": { "stream": [
                stream("http_stream", "flv", json!([
                    codec("avc", "/live/one", &["https://a.example", "http://cleartext.example"]),
                    codec("hevc", "/live/two", &["https://b.example"]),
                ])),
                stream("http_hls", "ts", json!([
                    codec("avc", "/live/hls", &["https://c.example"]),
                ])),
            ] } },
        });
        assert_eq!(
            audio_line_candidates(&data),
            vec![
                "https://a.example/live/one?token=1".to_owned(),
                "https://b.example/live/two?token=1".to_owned(),
            ]
        );
    }

    #[test]
    fn a_hevc_only_room_still_has_audio_lines() {
        let data = json!({
            "playurl_info": { "playurl": { "stream": [
                stream("http_stream", "flv", json!([
                    codec("hevc", "/live/hevc", &["https://only.example"]),
                ])),
            ] } },
        });
        assert_eq!(
            audio_line_candidates(&data),
            vec!["https://only.example/live/hevc?token=1".to_owned()]
        );
    }

    #[test]
    fn repeated_hosts_are_kept_once() {
        let data = json!({
            "playurl_info": { "playurl": { "stream": [
                stream("http_stream", "flv", json!([
                    codec("avc", "/live/one", &["https://same.example", "https://same.example"]),
                ])),
            ] } },
        });
        assert_eq!(audio_line_candidates(&data).len(), 1);
    }

    #[test]
    fn a_response_without_playurl_has_no_candidates() {
        assert!(audio_line_candidates(&json!({ "live_status": 0 })).is_empty());
    }
}
