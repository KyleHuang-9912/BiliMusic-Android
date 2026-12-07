import { invoke } from '@tauri-apps/api/core'

/** One followed creator who is streaming right now. */
export type LiveRoom = {
  roomId: number
  uid: number
  uname: string
  face?: string
  title: string
  cover?: string
  online: number
  area?: string
  liveTime?: number
}

export type LiveFollowing = {
  uid: number
  /** How many followed creators were checked for a live status. */
  scanned: number
  followed: number
  live: LiveRoom[]
  /** When the cached following list was last compared with the cloud. */
  syncedAt: number
  /** Whether this call also compared the list with the cloud. */
  compared: boolean
}

/**
 * Followed creators that are live now. The list itself is cached locally and
 * compared with the cloud on a timer; every call re-reads live status for the
 * cached ids only. `force` compares the list with the cloud right away, which
 * is what the refresh button does.
 */
export const listLiveFollowings = (force = false) =>
  invoke<LiveFollowing>('bili_live_following', { force })

/**
 * Local audio-only route for a live room. The Rust proxy pulls the FLV line and
 * drops every video tag. Mobile players get HLS segments (Android MediaPlayer
 * cannot open an endless progressive ADTS body); a desktop WebView keeps the
 * progressive ADTS route because Chromium has no native HLS.
 */
export const livePlayUrl = (roomId: number, hls = false) =>
  invoke<{ url: string; roomId: number }>('bili_live_play_url', { roomId, hls })
