import { isTauri } from '@tauri-apps/api/core'
// Layout edition is independent from the native audio platform.
export const isLargeScreen = import.meta.env?.VITE_BILIMUSIC_EDITION === 'large-screen'
// Development preview only: `?platform=android` renders the Android shell in a browser.
// Production builds ignore the query so the packaged runtime stays authoritative.
const devPlatform = import.meta.env?.DEV ? new URLSearchParams(location.search).get('platform') : null
// OHOS ArkWeb may advertise an Android UA. The dedicated build sets this marker
// before bundling the same frontend used by the other four platforms.
export const isOHOS = !devPlatform && isTauri() && import.meta.env?.VITE_BILIMUSIC_PLATFORM === 'ohos'
export const isAndroid = devPlatform ? devPlatform === 'android' : isTauri() && !isOHOS && /Android/i.test(navigator.userAgent)
const androidChromium = isAndroid && /\bChrome\/(\d+)/.exec(navigator.userAgent)
// The old car WebView can stall when video is seeked at HAVE_METADATA.
export const needsDecodedFrameBeforeVideoSeek = isLargeScreen && !!androidChromium && Number(androidChromium[1]) < 75
// iPadOS may use a desktop Safari user agent.
export const isIOS = devPlatform ? devPlatform === 'ios' : isTauri() && !isOHOS && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
export const isMobile = isAndroid || isIOS || isOHOS
