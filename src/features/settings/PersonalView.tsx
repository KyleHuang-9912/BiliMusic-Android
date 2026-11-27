import type { ReactNode } from 'react'
import { ChevronRight, Clock3, Download } from 'lucide-react'
import { AccountControl } from '../account/AccountControl'

/**
 * Android profile page: the account card stays on top, the two library entries
 * sit between it and the playlist hub, and each entry opens its own sub page.
 */
export function PersonalView({ hub, onOpenRecent, onOpenDownloads }: {
  hub: ReactNode
  onOpenRecent: () => void
  onOpenDownloads: () => void
}) {
  return <section className="personal-view">
    <AccountControl expanded />
    <div className="personal-entries">
      <button type="button" className="personal-entry" onClick={onOpenRecent}>
        <span className="settings-icon"><Clock3 size={19}/></span>
        <span className="personal-entry-copy"><strong>最近播放</strong></span>
        <ChevronRight size={17}/>
      </button>
      <button type="button" className="personal-entry" onClick={onOpenDownloads}>
        <span className="settings-icon"><Download size={19}/></span>
        <span className="personal-entry-copy"><strong>下载</strong></span>
        <ChevronRight size={17}/>
      </button>
    </div>
    {hub}
  </section>
}
