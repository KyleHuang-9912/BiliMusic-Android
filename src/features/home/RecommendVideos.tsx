import { useQuery } from '@tanstack/react-query'
import { Play, RefreshCw } from 'lucide-react'
import { usePlayerStore } from '../player/playerStore'
import { toTrack } from '../../services/collectionTrack'
import { getVideoParts } from '../../services/desktopApi'
import { accountQueryKey } from '../../services/queryKeys'
import { listRecommendedVideos, type RecommendedVideo } from '../../services/recommend'
import { formatDuration } from '../../shared/time'
import { Artwork } from '../../shared/Artwork'

/**
 * Home feed: the account's own Bilibili feed, or the music zone when that feed
 * is unavailable (see `services/recommend`).
 */
export function RecommendVideos({ limit = 12 }: { limit?: number }) {
  const feed = useQuery({ queryKey: accountQueryKey('recommended-videos', limit), queryFn: () => listRecommendedVideos(limit), staleTime: 10 * 60_000, retry: 1 })
  const play = usePlayerStore(state => state.playFromList)
  const playing = usePlayerStore(state => state.current?.source.bvid)
  const open = async (item: RecommendedVideo) => {
    const detail = await getVideoParts(item.bvid)
    const tracks = detail.parts.map(part => toTrack(detail, part))
    if (!tracks.length) return
    await play(tracks, tracks[0].id, { kind: 'video', title: detail.title })
  }
  const refresh = () => { void feed.refetch() }
  const music = feed.data?.source === 'music'
  const title = music ? '音乐区推荐' : '为你推荐'
  const subtitle = music ? 'B 站音乐区最新的视频' : '根据你的 B 站兴趣挑选'
  return <section className="recommend-videos" aria-label="推荐视频">
    <header>
      <div><span className="eyebrow">{music ? 'MUSIC' : 'FOR YOU'}</span><h3>{title}</h3>{feed.data && <p>{subtitle}</p>}</div>
      <button type="button" onClick={refresh} disabled={feed.isFetching} aria-label="换一批推荐">
        <RefreshCw size={15} className={feed.isFetching ? 'spin' : undefined}/><span>换一批</span>
      </button>
    </header>
    {feed.isPending ? <div className="recommend-grid" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => <div className="recommend-card skeleton" key={index}><span className="recommend-cover"/><span className="recommend-line"/><span className="recommend-line short"/></div>)}
    </div> : feed.isError ? <div className="recommend-empty" role="status">
      <p>推荐暂时读取失败</p><button type="button" onClick={refresh}>重试</button>
    </div> : <div className="recommend-grid">
      {feed.data.items.map(item => <button type="button" key={item.bvid} className="recommend-card" data-playing={playing === item.bvid || undefined} onClick={() => void open(item)} aria-label={`播放 ${item.title}`}>
        <span className="recommend-cover"><Artwork src={item.cover} adaptAspect/><span className="recommend-play"><Play size={16} fill="currentColor"/></span>{item.durationSeconds > 0 && <small className="recommend-duration">{formatDuration(item.durationSeconds)}</small>}</span>
        <strong>{item.title}</strong>
        <small className="recommend-owner">{item.reason || item.owner || 'B站音乐'}</small>
      </button>)}
    </div>}
  </section>
}
