import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { LoaderCircle, Pause, Play, Radio, RefreshCw } from 'lucide-react'
import { accountEpoch } from '../../services/accountScope'
import { accountQueryKey } from '../../services/queryKeys'
import { commandErrorMessage, inDesktopShell } from '../../services/desktopApi'
import { listLiveFollowings, type LiveRoom } from '../../services/live'
import { formatAudienceCount } from '../../shared/count'
import { devPreview, previewLiveRooms } from '../../shared/devPreview'
import { Artwork } from '../../shared/Artwork'
import { ListSkeleton } from '../../shared/ListSkeleton'
import { useCompactLayout } from '../../shared/useCompactLayout'
import { usePlayerStore } from '../player/playerStore'

/**
 * Followed creators that are streaming right now. Only the live list is
 * fetched; the same row starts the audio-only live playback in the main player.
 */
export function LiveView({ active }: { active: boolean }) {
  const epoch = accountEpoch()
  const compact = useCompactLayout()
  const live = usePlayerStore(state => state.live)
  const status = usePlayerStore(state => state.status)
  const playLive = usePlayerStore(state => state.playLive)
  const stopLive = usePlayerStore(state => state.stopLive)
  // A manual refresh also compares the cached following list with the cloud;
  // the timer-driven polls only re-read live status.
  const forceCompare = useRef(false)
  const query = useQuery({
    queryKey: [...accountQueryKey('live-following'), epoch],
    // The browser preview has no Rust backend; seed the same fixture mechanism
    // the library and downloads previews use.
    queryFn: devPreview && !inDesktopShell
      ? async () => ({ uid: 0, scanned: 6, followed: 42, live: previewLiveRooms, syncedAt: Date.now(), compared: true })
      : () => {
        const force = forceCompare.current
        forceCompare.current = false
        return listLiveFollowings(force)
      },
    staleTime: 30_000,
    // Only live status is re-read here; the following list itself is cached and
    // compared with the cloud on a timer inside the backend.
    refetchInterval: active ? 60_000 : false,
    retry: false,
  })
  const refresh = () => {
    forceCompare.current = true
    void query.refetch()
  }
  const rooms = query.data?.live ?? []
  const openRoom = (room: LiveRoom) => {
    if (live?.roomId === room.roomId && status !== 'paused') void stopLive()
    else void playLive(room)
  }
  const unauthenticated = /登录/.test(commandErrorMessage(query.error))

  return <section className="live-view" aria-label="正在直播">
    <header className="live-view-head">
      {compact
        // The mobile top bar already carries the page title.
        ? <p className="live-view-summary">{query.data ? `已检查 ${query.data.scanned} 位关注的 UP 主` : '关注的 UP 主正在直播时，会出现在这里。'}</p>
        : <div>
          <span className="eyebrow coral">LIVE NOW</span>
          <h2>正在直播</h2>
          <p>{query.data ? `已检查 ${query.data.scanned} 位关注的 UP 主` : '关注的 UP 主正在直播时，会出现在这里。'}</p>
        </div>}
      <button type="button" className="live-refresh" onClick={refresh} disabled={query.isFetching}
        aria-label="刷新直播列表">
        <RefreshCw size={15} className={query.isFetching ? 'spin' : undefined}/><span>刷新</span>
      </button>
    </header>
    {query.isLoading ? <ListSkeleton label="正在读取关注列表"/> :
      query.isError ? <div className="live-empty" role="alert">
        <Radio size={20}/>
        <strong>{unauthenticated ? '登录后可查看正在直播的 UP 主' : commandErrorMessage(query.error)}</strong>
        {unauthenticated && <small>使用「我的」页的「登录 B站账号」，再回到这里刷新。</small>}
        {!unauthenticated && <button type="button" onClick={refresh}>重试</button>}
      </div> :
      rooms.length === 0 ? <div className="live-empty">
        <Radio size={20}/>
        <strong>关注的 UP 主当前都没有开播</strong>
        <small>{query.data && query.data.followed > query.data.scanned
          ? `已检查 ${query.data.scanned} / ${query.data.followed} 位关注，正在读取全部关注列表。`
          : '开播后刷新这里即可收听直播声音。'}</small>
      </div> :
      <div className="live-list">
        {rooms.map(room => {
          const playing = live?.roomId === room.roomId && status === 'playing'
          return <button type="button" key={room.roomId} className="live-row" aria-current={playing || undefined}
            onClick={() => openRoom(room)} aria-label={`${playing ? '停止' : '收听'} ${room.uname} 的直播：${room.title}`}>
            <span className="live-thumb">
              <Artwork src={room.cover}/>
              <span className="live-badge">直播中</span>
              <span className="live-online">{formatAudienceCount(room.online)}</span>
            </span>
            <span className="live-copy">
              <strong>{room.title || '直播中'}</strong>
              <small>{room.uname}{room.area ? ` · ${room.area}` : ''}</small>
            </span>
            <span className="live-play" aria-hidden="true">{playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}</span>
          </button>
        })}
        {query.isFetching && <div className="live-refreshing" aria-hidden="true"><LoaderCircle size={14} className="spin"/><span>正在刷新</span></div>}
      </div>}
  </section>
}
