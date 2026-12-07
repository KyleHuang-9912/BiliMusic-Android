import { invoke } from '@tauri-apps/api/core'

export type RecommendedVideo = {
  bvid: string
  cid: number
  title: string
  cover?: string
  owner?: string
  durationSeconds: number
  /** Optional Bilibili reason line for the item, when the feed provides one. */
  reason?: string
}

export type RecommendedFeed = {
  /** personalized when the account feed answered, music for the zone fallback. */
  source: 'personalized' | 'music'
  items: RecommendedVideo[]
}

/**
 * Home feed: the account's own recommendation feed, with the music zone as the
 * fallback when that feed is unavailable (logged out, blocked or empty).
 */
export const listRecommendedVideos = (limit = 12) =>
  invoke<RecommendedFeed>('bili_recommend_videos', { limit })
