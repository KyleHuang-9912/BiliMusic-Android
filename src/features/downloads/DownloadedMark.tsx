/** Marks tracks that already exist offline, wherever the track is listed. */
export function DownloadedMark({ className = '' }: { className?: string }) {
  return <span className={`downloaded-mark ${className}`.trim()}>已下载</span>
}
