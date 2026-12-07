import { LoudnessSettings } from './LoudnessSettings'
import { SystemTitleLyricsSettings } from './SystemTitleLyricsSettings'
import { WindowCloseSettings } from './WindowCloseSettings'
import { ShortcutSettings } from './ShortcutSettings'
import { FloatingLyricsSettings } from './FloatingLyricsSettings'
import { DiagnosticsSettings } from './DiagnosticsSettings'
import { PlaybackCacheSettings } from './PlaybackCacheSettings'
import { ResumeSettings } from './ResumeSettings'
import { isMobile, isIOS, isOHOS, isAndroid } from '../../services/platform'
import { AndroidDownloadDestinationField } from '../downloads/AndroidDownloadDestination'
import { Clock3, Download, FolderOpen, HardDrive, Info, LoaderCircle, Moon, Sparkles, Sun } from 'lucide-react'
import { SettingsDisclosure } from './SettingsDisclosure'
import { useThemeStore } from '../../services/theme'
import { useEffect, useState } from 'react'
import { commandErrorMessage, inDesktopShell } from '../../services/desktopApi'
import { chooseDownloadDirectory, getDownloadDirectory } from '../../services/settings'
import { currentDisplayVersion } from '../../shared/version'
import { useHomeLayout } from '../../services/homeLayout'

export function SettingsView({ embedded = false, onOpenDownloads }: { embedded?: boolean; onOpenDownloads?: () => void }) {
  const theme = useThemeStore(state => state.theme), setTheme = useThemeStore(state => state.setTheme)
  const homeRecent = useHomeLayout(state => state.recent), homeRecommend = useHomeLayout(state => state.recommend), setHomeVisible = useHomeLayout(state => state.setVisible)
  const [downloadDirectory, setDownloadDirectory] = useState('')
  const [loading, setLoading] = useState(true), [error, setError] = useState('')
  useEffect(() => {
    if (!inDesktopShell || isAndroid) { setLoading(false); return }
    void getDownloadDirectory().then(setDownloadDirectory).catch(cause => setError(commandErrorMessage(cause))).finally(() => setLoading(false))
  }, [])
  const chooseDirectory = async () => {
    setError('')
    try { const selected = await chooseDownloadDirectory(); if (selected) setDownloadDirectory(selected) }
    catch (cause) { setError(commandErrorMessage(cause)) }
  }
  return <section className="settings-view settings-organized">
    {!embedded && <header><h2>设置</h2><p>让音乐按你的习惯播放。</p></header>}
    <section className="settings-group" aria-labelledby="settings-appearance"><h3 id="settings-appearance">外观</h3><div className="settings-group-body">
      <div className="settings-card"><div className="settings-icon"><Sun/></div><div><strong>主题</strong><small>深色适合夜间，浅色更清晰</small></div><div className="theme-options" role="group" aria-label="主题外观"><button type="button" className={theme === 'dark' ? 'selected' : ''} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={14}/><span>深色</span></button><button type="button" className={theme === 'light' ? 'selected' : ''} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={14}/><span>浅色</span></button></div></div>
    </div></section>
    <section className="settings-group" aria-labelledby="settings-home"><h3 id="settings-home">首页</h3><div className="settings-group-body">
      <section className="settings-card"><div className="settings-icon"><Clock3/></div><div><strong id="home-recent-label">显示最近播放</strong><small>主页顶部列出最近听过的歌曲</small></div>
        <button className="auto-resume-switch" type="button" role="switch" aria-labelledby="home-recent-label" aria-checked={homeRecent} onClick={() => setHomeVisible('recent', !homeRecent)}><span aria-hidden="true"/></button></section>
      <section className="settings-card"><div className="settings-icon"><Sparkles/></div><div><strong id="home-recommend-label">显示推荐视频</strong><small>主页显示 B 站推荐视频</small></div>
        <button className="auto-resume-switch" type="button" role="switch" aria-labelledby="home-recommend-label" aria-checked={homeRecommend} onClick={() => setHomeVisible('recommend', !homeRecommend)}><span aria-hidden="true"/></button></section>
    </div></section>
    <section className="settings-group" aria-labelledby="settings-playback"><h3 id="settings-playback">播放与歌词</h3><div className="settings-group-body">
      <WindowCloseSettings/>
      <ResumeSettings/><LoudnessSettings/>
      {isMobile && !isIOS && <SystemTitleLyricsSettings/>}
      {!isIOS && !isOHOS && <FloatingLyricsSettings/>}
      {!isMobile && <ShortcutSettings/>}
    </div></section>
    <section className="settings-group" aria-labelledby="settings-library"><h3 id="settings-library">音乐资料</h3><div className="settings-group-body">
      <SettingsDisclosure icon={<HardDrive/>} title="播放缓存" description="管理缓存容量，清理已听片段"><PlaybackCacheSettings embedded/></SettingsDisclosure>
      {isAndroid ? <SettingsDisclosure icon={<Download/>} title="已下载音乐" description="查看下载，选择保存文件夹"><AndroidDownloadDestinationField onOpenDownloads={onOpenDownloads}/></SettingsDisclosure> : <div className="settings-card"><div className="settings-icon"><Download/></div><div><strong>{isMobile ? '已下载音乐' : '下载目录'}</strong><small>{!inDesktopShell ? '在客户端中管理本地文件' : isMobile ? '保存在这台设备中' : loading ? '正在读取…' : downloadDirectory || '下载时选择保存位置'}</small></div><button onClick={isMobile ? onOpenDownloads : () => void chooseDirectory()} disabled={loading || !inDesktopShell}>{loading ? <LoaderCircle className="spin"/> : <FolderOpen/>}{isMobile ? '查看' : '更改'}</button></div>}
      {error && <p className="settings-error" role="alert">{error}</p>}
    </div></section>
    <section className="settings-group" aria-labelledby="settings-about"><h3 id="settings-about">关于 BiliMusic</h3><div className="settings-group-body">
      <div className="settings-card" aria-label="版本信息"><div className="settings-icon"><Info/></div><div><strong>BiliMusic</strong><small>版本 {currentDisplayVersion}</small></div></div>
      <DiagnosticsSettings/>
    </div></section>
  </section>
}
