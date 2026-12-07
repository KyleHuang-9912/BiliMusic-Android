import type { DownloadRecord } from '../domain/downloads'
import type { Track } from '../domain/track'
import type { LiveRoom } from '../services/live'

/**
 * Development-only fixtures so the browser preview can show populated lists
 * (`npm run dev` + `?platform=android&demo=1`). Production builds always read
 * `false`, and no fixture is ever written to the database.
 */
const env = (import.meta as { env?: { DEV?: boolean } }).env
const hasLocation = typeof location !== 'undefined'

export const devPreview = Boolean(env?.DEV) && hasLocation && new URLSearchParams(location.search).has('demo')

const previewTracks: Track[] = [
  { id: 'demo-1', source: { provider: 'bilibili' as const, bvid: 'BV-DEMO-1', cid: 1, page: 1 }, title: '暮色来信', artist: '林川', album: '潮汐手记', durationSeconds: 252, liked: false },
  { id: 'demo-2', source: { provider: 'bilibili' as const, bvid: 'BV-DEMO-2', cid: 2, page: 1 }, title: '城市的回声', artist: '鹿川', album: '在路上', durationSeconds: 225, liked: true },
  { id: 'demo-3', source: { provider: 'bilibili' as const, bvid: 'BV-DEMO-3', cid: 3, page: 1 }, title: '晚风信号', artist: '夏野', album: '下一个清晨', durationSeconds: 268, liked: false },
  { id: 'demo-4', source: { provider: 'bilibili' as const, bvid: 'BV-DEMO-4', cid: 4, page: 1 }, title: '银河便利店', artist: '温柔扫描', album: '城市漂流', durationSeconds: 197, liked: false },
  { id: 'demo-5', source: { provider: 'bilibili' as const, bvid: 'BV-DEMO-5', cid: 5, page: 1 }, title: '某个午后', artist: '陈知尔', album: '日常诗集', durationSeconds: 243, liked: false },
]

const directory = '/storage/emulated/0/Music'

export const previewDownloads: DownloadRecord[] = [
  { id: 'pv-1', trackId: 'demo-2', targetPath: `${directory}/城市的回声.m4a`, status: 'downloading', receivedBytes: 5_400_000, totalBytes: 12_800_000, track: previewTracks[1] },
  { id: 'pv-2', trackId: 'demo-4', targetPath: `${directory}/银河便利店.m4a`, status: 'queued', receivedBytes: 0, totalBytes: 9_600_000, track: previewTracks[3] },
  { id: 'pv-3', trackId: 'demo-5', targetPath: `${directory}/某个午后.m4a`, status: 'failed', receivedBytes: 1_200_000, totalBytes: 11_400_000, errorMessage: '网络中断', track: previewTracks[4] },
  { id: 'pv-4', trackId: 'demo-1', targetPath: `${directory}/暮色来信.m4a`, status: 'completed', receivedBytes: 13_400_000, totalBytes: 13_400_000, track: previewTracks[0] },
  { id: 'pv-5', trackId: 'demo-3', targetPath: `${directory}/晚风信号.flac`, status: 'completed', receivedBytes: 48_900_000, totalBytes: 48_900_000, track: previewTracks[2] },
]

export const previewDownloadedTrackIds = new Set(previewDownloads.filter(row => row.status === 'completed').map(row => row.trackId))

export const previewLibraryTracks: Track[] = previewTracks

/** Browser preview of the followed-creators live list. */
export const previewLiveRooms: LiveRoom[] = [
  { roomId: 5050, uid: 1001, uname: '林川', title: '深夜电台 · 一起听歌', online: 128400, area: '唱见电台' },
  { roomId: 22637261, uid: 1002, uname: '鹿川', title: '城市夜跑直播｜随机歌单', online: 8642, area: '生活娱乐' },
  { roomId: 5440, uid: 1003, uname: '夏野', title: '钢琴即兴 · 点歌中', online: 1290, area: '音乐现场' },
]
