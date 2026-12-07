import { Home, Library, ListMusic, Radio, Search, UserRound, type LucideIcon } from 'lucide-react'
import { isAndroid } from '../services/platform'

// `id` is the route key used across the shell; `label` is what the user reads.
// Keeping them apart lets one platform rename an entry without touching routes.
export type NavItem = { id: string; label: string; icon: LucideIcon }

const desktopNavigation: NavItem[] = [
  { id: '此刻', label: '此刻', icon: Home },
  { id: '搜索', label: '搜索', icon: Search },
  { id: '直播', label: '正在直播', icon: Radio },
  { id: '音乐库', label: '音乐库', icon: Library },
  { id: '收藏库', label: '收藏库', icon: ListMusic },
  { id: '我的', label: '我的', icon: UserRound },
]

// Android merges the old home page into the profile page: search becomes the
// home tab, the middle destination lists followed creators who are live, and
// the last tab holds the account, recent plays and downloads.
const androidNavigation: NavItem[] = [
  { id: '搜索', label: '主页', icon: Home },
  { id: '直播', label: '正在直播', icon: Radio },
  { id: '此刻', label: '我的', icon: UserRound },
]

export const navigation: NavItem[] = isAndroid ? androidNavigation : desktopNavigation

/** The route a cold start lands on. */
export const HOME_ROUTE = isAndroid ? '搜索' : '此刻'
/** The route that owns the account card and, on desktop, the settings page. */
export const PROFILE_ROUTE = isAndroid ? '此刻' : '我的'

export function navLabel(id: string) {
  return navigation.find(item => item.id === id)?.label ?? id
}
