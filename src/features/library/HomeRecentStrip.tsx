import { AudioLines, ChevronRight, Play } from 'lucide-react'
import type { Track } from '../../domain/track'
import { Artwork } from '../../shared/Artwork'
import { trackSubtitle } from '../../domain/sourceTitle'

/**
 * The Android home tab lands on search, which used to leave most of the screen
 * empty. Recent plays are local, need no network and give the page a reason to
 * be opened without typing anything.
 */
export function HomeRecentStrip({ tracks, currentId, onOpen, onPlay }: {
  tracks: Track[] | undefined
  currentId?: string
  onOpen: () => void
  onPlay: (track: Track) => void
}) {
  const recent = (tracks ?? []).slice(0, 10)
  return <section className="home-recent" aria-label="最近播放">
    <header>
      <div><span className="eyebrow">RECENTLY PLAYED</span><h3>最近播放</h3></div>
      {recent.length > 0 && <button type="button" onClick={onOpen} aria-label="查看全部最近播放">全部<ChevronRight size={15}/></button>}
    </header>
    {recent.length ? <div className="home-recent-rail">
      {recent.map(track => <button key={track.id} type="button" className="home-recent-card"
        aria-current={currentId === track.id || undefined} aria-label={`播放 ${track.title}`} onClick={() => onPlay(track)}>
        <span className="home-recent-art">
          <Artwork src={track.coverUrl} adaptAspect/>
          <span className="home-recent-play" aria-hidden="true">{currentId === track.id ? <AudioLines size={13}/> : <Play size={13} fill="currentColor"/>}</span>
        </span>
        <strong>{track.title}</strong>
        <small>{trackSubtitle(track) || '歌手未知'}</small>
      </button>)}
    </div> : <div className="home-recent-empty"><span>播放过的歌曲会出现在这里</span></div>}
  </section>
}
