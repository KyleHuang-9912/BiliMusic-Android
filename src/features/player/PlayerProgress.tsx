import { useState } from 'react'
import { usePlayerStore } from './playerStore'
import { ChapterSeekRange } from '../chapters/ChapterSeekRange'
import type { PlaybackChapter } from '../../domain/playbackChapters'
import { formatDuration } from '../../shared/time'
import type { ReactNode } from 'react'

export function PlayerProgress({ chapters, endControl }: { chapters?: readonly PlaybackChapter[]; endControl?: ReactNode }) {
  const position = usePlayerStore(state => state.progressSeconds)
  const duration = usePlayerStore(state => state.durationSeconds)
  const id = usePlayerStore(state => state.current?.id)
  const live = usePlayerStore(state => state.live)
  const status = usePlayerStore(state => state.status)
  const [preview, setPreview] = useState<{ id?: string; seconds: number }>()
  // A live edge has no timeline: show the stream's state instead. A sweeping
  // line on its own reads as a loading bar, which is exactly what a silent or
  // paused route looks like.
  if (live) {
    const label = status === 'buffering' || status === 'resolving' ? '直播缓冲中'
      : status === 'error' ? '直播已中断' : status === 'paused' ? '直播已暂停' : '直播中'
    return <div className="progress live-progress" data-state={status} role="status" aria-label={`${label}，无法拖动进度`}>
      <span className="live-eq" aria-hidden="true"><i/><i/><i/></span>
      <small>{label}</small>
      <span className="live-progress-line" aria-hidden="true"><i/></span>
    </div>
  }
  const displayed = preview?.id === id ? preview?.seconds ?? position : position
  return <div className="progress" data-chapter-time={endControl ? true : undefined}><small>{formatDuration(displayed, duration >= 3600)}</small><ChapterSeekRange aria-label="播放进度" duration={duration} trackKey={id}
    value={Math.min(position, duration || 0)} chapters={chapters} onPreview={seconds => setPreview(seconds === undefined ? undefined : { id, seconds })} onSeek={seconds => usePlayerStore.getState().seek(seconds)}/>
    {endControl || <small>{formatDuration(duration)}</small>}</div>
}
