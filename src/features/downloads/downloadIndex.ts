import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { accountQueryKey } from '../../services/queryKeys'
import { listDownloads } from '../../services/desktopApi'
import { devPreview, previewDownloadedTrackIds } from '../../shared/devPreview'

/**
 * One index of finished downloads shared by playlists, favorites and the player
 * dock, so a track that exists offline can be marked wherever it is listed.
 */
export function useDownloadedTrackIds() {
  const { data } = useQuery({ queryKey: accountQueryKey('downloads'), queryFn: listDownloads, staleTime: 30_000 })
  return useMemo(() => {
    const ids = new Set((data || []).filter(row => row.status === 'completed').map(row => row.trackId))
    if (devPreview) previewDownloadedTrackIds.forEach(id => ids.add(id))
    return ids
  }, [data])
}
