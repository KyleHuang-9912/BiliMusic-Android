//! Home recommendations.
//!
//! The account's own feed (`wbi/index/top/feed/rcmd`) comes first because it is
//! what the app shows by default. It is not restricted to 音乐区 — its items do
//! not even carry `tid`/`tname` — so whenever it cannot be read (logged out,
//! blocked, empty) the home page falls back to the music zone: its latest
//! videos, then the music ranking.

use super::*;
use serde_json::{Value, json};

/// 音乐区.
const MUSIC_ZONE_RID: u32 = 3;

impl BilibiliProvider {
    /// Videos for the home page plus which source answered: `personalized` for
    /// the account's own feed, `music` for the music-zone fallback.
    pub async fn recommend_videos(
        &self,
        limit: usize,
    ) -> Result<(Vec<Value>, &'static str), ProviderError> {
        let limit = limit.clamp(1, 20);
        if let Ok(items) = self.personalized_videos(limit).await {
            if !items.is_empty() {
                return Ok((items, "personalized"));
            }
        }
        if let Ok(items) = self.music_zone_latest(limit).await {
            if !items.is_empty() {
                return Ok((items, "music"));
            }
        }
        Ok((self.music_zone_ranking(limit).await?, "music"))
    }

    async fn personalized_videos(&self, limit: usize) -> Result<Vec<Value>, ProviderError> {
        let mut url = self.api_url("/x/web-interface/wbi/index/top/feed/rcmd");
        url.query_pairs_mut()
            .append_pair("ps", &limit.to_string())
            .append_pair("fresh_type", "4")
            .append_pair("feed_version", "V8");
        let data: Value = self.get_data(url).await?;
        Ok(unique_videos(
            data["item"]
                .as_array()
                .into_iter()
                .flatten()
                // Live rooms, bangumi and ads are not playable as audio tracks.
                .filter(|item| item["goto"].as_str() == Some("av")),
            limit,
        ))
    }

    /// 分区最新：fresher than a fixed weekly ranking and strictly 音乐区.
    async fn music_zone_latest(&self, limit: usize) -> Result<Vec<Value>, ProviderError> {
        let mut url = self.api_url("/x/web-interface/newlist");
        url.query_pairs_mut()
            .append_pair("rid", &MUSIC_ZONE_RID.to_string())
            .append_pair("pn", "1")
            .append_pair("ps", &limit.max(20).to_string());
        let data: Value = self.get_data(url).await?;
        Ok(unique_videos(
            data["archives"].as_array().into_iter().flatten(),
            limit,
        ))
    }

    /// 音乐区排行：last resort when the fresh list is unavailable.
    async fn music_zone_ranking(&self, limit: usize) -> Result<Vec<Value>, ProviderError> {
        let mut url = self.api_url("/x/web-interface/ranking/v2");
        url.query_pairs_mut()
            .append_pair("rid", &MUSIC_ZONE_RID.to_string())
            .append_pair("type", "all");
        let data: Value = self.get_data(url).await?;
        Ok(unique_videos(
            data["list"].as_array().into_iter().flatten(),
            limit,
        ))
    }
}

fn unique_videos<'a>(items: impl Iterator<Item = &'a Value>, limit: usize) -> Vec<Value> {
    let mut seen = std::collections::HashSet::new();
    let mut videos = Vec::with_capacity(limit);
    for item in items {
        let Some(video) = video_item(item) else { continue };
        let bvid = video["bvid"].as_str().unwrap_or_default().to_owned();
        if !seen.insert(bvid) {
            continue;
        }
        videos.push(video);
        if videos.len() >= limit {
            break;
        }
    }
    videos
}

fn video_item(item: &Value) -> Option<Value> {
    let bvid = item["bvid"].as_str().filter(|value| value.starts_with("BV"))?;
    let cid = item["cid"].as_i64().filter(|value| *value > 0)?;
    let title = item["title"].as_str().unwrap_or("").trim();
    if title.is_empty() {
        return None;
    }
    Some(json!({
        "bvid": bvid,
        "cid": cid,
        "title": title,
        "cover": https(item["pic"].as_str()),
        "owner": item["owner"]["name"].as_str().unwrap_or(""),
        "durationSeconds": item["duration"].as_i64().unwrap_or(0),
        "reason": item["rcmd_reason"].as_str().filter(|value| !value.is_empty()),
    }))
}

fn https(value: Option<&str>) -> Option<String> {
    match value {
        Some(url) if url.starts_with("//") => Some(format!("https:{url}")),
        Some(url) if url.starts_with("http://") => {
            Some(format!("https://{}", &url["http://".len()..]))
        }
        Some(url) if url.starts_with("https://") => Some(url.to_owned()),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn feed_items_become_playable_video_summaries() {
        let item = json!({
            "goto": "av",
            "bvid": "BV1xx411c7mD",
            "cid": 123,
            "title": "  夜曲  ",
            "pic": "http://i0.hdslb.com/cover.jpg",
            "owner": { "name": "某UP" },
            "duration": 245,
            "rcmd_reason": "因为你喜欢周杰伦",
        });
        let summary = video_item(&item).unwrap();
        assert_eq!(summary["bvid"], "BV1xx411c7mD");
        assert_eq!(summary["cid"], 123);
        assert_eq!(summary["title"], "夜曲");
        assert_eq!(summary["cover"], "https://i0.hdslb.com/cover.jpg");
        assert_eq!(summary["owner"], "某UP");
        assert_eq!(summary["durationSeconds"], 245);
        assert_eq!(summary["reason"], "因为你喜欢周杰伦");
    }

    #[test]
    fn items_without_a_video_identity_are_skipped() {
        assert!(video_item(&json!({"bvid": "BV1"})).is_none());
        assert!(video_item(&json!({"cid": 1})).is_none());
        assert!(video_item(&json!({"bvid": "BV1xx411c7mD", "cid": 0})).is_none());
        assert!(video_item(&json!({"bvid": "BV1xx411c7mD", "cid": 1, "title": " "})).is_none());
    }

    #[test]
    fn duplicate_videos_from_one_page_are_kept_once() {
        let page = vec![
            json!({"bvid": "BV1xx411c7mD", "cid": 1, "title": "A"}),
            json!({"bvid": "BV1xx411c7mD", "cid": 1, "title": "A"}),
            json!({"bvid": "BV1yy411c7mE", "cid": 2, "title": "B"}),
        ];
        let videos = unique_videos(page.iter(), 10);
        assert_eq!(videos.len(), 2);
        assert_eq!(videos[1]["bvid"], "BV1yy411c7mE");
    }
}
