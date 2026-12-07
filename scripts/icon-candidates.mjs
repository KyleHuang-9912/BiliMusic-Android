// 20 icon candidates: white background, colourful cat-head sketch (upper half).
// Outline-only silhouettes read as "M" at small sizes, so most candidates keep
// a filled or tinted head; the pure-line ones carry inner-ear / forehead detail
// that makes the shape read as a cat.
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const out = resolve('artifacts/icon-candidates')
mkdirSync(out, { recursive: true })

const G = {
  warm: [['0', '#ff6b4d'], ['.26', '#ffb03a'], ['.52', '#3ed6c0'], ['.76', '#5a8cff'], ['1', '#b06bff']],
  rainbow: [['0', '#ff4d4d'], ['.18', '#ff9f1a'], ['.36', '#ffe14d'], ['.55', '#4dd97a'], ['.73', '#3ed6e0'], ['.88', '#5a8cff'], ['1', '#b06bff']],
  mint: [['0', '#2ee6a8'], ['.45', '#3ed6e0'], ['.75', '#5a8cff'], ['1', '#8b7bff']],
  sunset: [['0', '#ff5f4d'], ['.35', '#ff8a5c'], ['.7', '#ff6fa8'], ['1', '#a163ff']],
  ocean: [['0', '#ffb03a'], ['.45', '#3ed6c0'], ['1', '#3a7bff']],
  candy: [['0', '#ff7ac8'], ['.35', '#ffb03a'], ['.7', '#4dd97a'], ['1', '#4db8ff']],
  duo: [['0', '#ff6b4d'], ['.5', '#ff6b4d'], ['.52', '#3ed6c0'], ['1', '#5a8cff']],
}

const defs = (entries) => entries.map(([name, stops, extra = '']) => `
    <linearGradient id="${name}" x1="0.05" y1="0.08" x2="0.95" y2="0.95">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>${extra}`).join('')

const svg = (id, inner, defsMarkup) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="BiliMusic icon ${id}">
  <defs>${defsMarkup}</defs>
  <rect width="1024" height="1024" rx="228" fill="#ffffff"/>
${inner}
</svg>`

// Silhouette of the head: dome, two ears, flat cut at the bottom (upper half).
const silhouette = `M232 700C232 520 268 430 316 392L300 210L452 350C470 336 490 330 512 330C534 330 554 336 572 350L724 210L708 392C756 430 792 520 792 700Z`
const silhouetteNarrow = `M248 700C248 528 280 444 322 404L302 176L464 332C480 322 496 318 512 318C528 318 544 322 560 332L722 176L702 404C744 444 776 528 776 700Z`
const silhouetteWide = `M206 700C206 512 250 412 306 372L282 236L470 356C484 348 498 344 512 344C526 344 540 348 554 356L742 236L718 372C774 412 818 512 818 700Z`
const silhouetteRound = `M236 700C236 512 276 424 328 388L324 250Q344 214 372 246L470 344Q490 330 512 330Q534 330 554 344L652 246Q680 214 700 250L696 388C748 424 788 512 788 700Z`

const fill = (d, g = 'warm') => `<path d="${d}" fill="url(#${g})"/>`
const line = (d, { width = 56, g = 'warm', opacity = 1, caps = 'round' } = {}) =>
  `<path d="${d}" fill="none" stroke="url(#${g})" stroke-width="${width}" stroke-linecap="${caps}" stroke-linejoin="round" opacity="${opacity}"/>`
const innerEars = (g = 'warm', width = 26, opacity = .55) => `
  ${line('M340 306L352 372L408 396', { width, g, opacity })}
  ${line('M684 306L672 372L616 396', { width, g, opacity })}`
const stripes = (g = 'warm', width = 26, opacity = .5) => `
  ${line('M480 430L486 486', { width, g, opacity })}
  ${line('M512 420L512 486', { width, g, opacity })}
  ${line('M544 430L538 486', { width, g, opacity })}`

// "Sketch with colour": tinted head, gradient contour, inner detail.
const hybrid = (g = 'warm', d = silhouette) => `
  <path d="${d}" fill="url(#${g})" opacity=".16"/>
  ${line(d, { width: 46, g })}
  ${innerEars(g, 22)}`

// Candidates ---------------------------------------------------------------
const v = [
  ['01', '填充 · 珊瑚青', ['warm'], () => fill(silhouette)],
  ['02', '填充 · 彩虹', ['rainbow'], () => fill(silhouette, 'rainbow')],
  ['03', '填充 · 薄荷蓝紫', ['mint'], () => fill(silhouette, 'mint')],
  ['04', '填充 · 落日粉紫', ['sunset'], () => fill(silhouette, 'sunset')],
  ['05', '填充 · 琥珀青蓝', ['ocean'], () => fill(silhouette, 'ocean')],
  ['06', '填充 · 糖果', ['candy'], () => fill(silhouette, 'candy')],
  ['07', '填充 · 耳内留白', ['warm'], () => fill(silhouette) + `
    <path d="M344 300L356 366L406 388Z" fill="#ffffff" opacity=".8"/>
    <path d="M680 300L668 366L618 388Z" fill="#ffffff" opacity=".8"/>`],
  ['08', '填充 · 窄高耳', ['warm'], () => fill(silhouetteNarrow)],
  ['09', '填充 · 宽耳', ['warm'], () => fill(silhouetteWide)],
  ['10', '填充 · 圆耳', ['warm'], () => fill(silhouetteRound)],
  ['11', '填充 · 下缘淡出', ['warm', 'fade'], () => `<path d="${silhouette}" fill="url(#fade)"/>`],
  ['12', '填充 · 双色', ['duo'], () => fill(silhouette, 'duo')],
  ['13', '线 + 淡色 · 珊瑚青', ['warm'], () => hybrid('warm')],
  ['14', '线 + 淡色 · 彩虹', ['rainbow'], () => hybrid('rainbow')],
  ['15', '线 + 淡色 · 薄荷', ['mint'], () => hybrid('mint')],
  ['16', '描边 · 耳内线', ['warm'], () => line(silhouette) + innerEars()],
  ['17', '描边 · 耳内线 + 额纹', ['warm'], () => line(silhouette) + innerEars('warm', 22) + stripes('warm', 22)],
  ['18', '描边 · 双线（外粗内细）', ['warm'], () => line(silhouette, { width: 64 }) + line(silhouette, { width: 20, g: 'white', opacity: 0 })],
  ['19', '圆角方形框 + 猫头', ['warm'], () => `
    <rect x="196" y="236" width="632" height="560" rx="120" fill="none" stroke="url(#warm)" stroke-width="46" opacity=".35"/>
    ${fill(silhouette, 'warm')}`],
  ['20', '负空间（白猫 + 渐变底）', ['warm'], () => `
    <rect x="176" y="196" width="672" height="632" rx="150" fill="url(#warm)"/>
    <path d="${silhouette}" fill="#ffffff"/>`],
]

const defsFor = (names) => defs(names.map(name => {
  if (name === 'fade') return ['fade', null, '']
  return [name, G[name]]
}).filter(([name]) => name !== 'fade')) + (names.includes('fade') ? `
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b4d"/><stop offset=".4" stop-color="#3ed6c0"/><stop offset=".8" stop-color="#5a8cff" stop-opacity=".5"/><stop offset="1" stop-color="#b06bff" stop-opacity="0"/></linearGradient>` : '') + (names.includes('duo') ? '' : '')

const rendered = v.map(([id, label, names, render]) => {
  const markup = svg(id, render(), defsFor(names))
  writeFileSync(`${out}/cat-${id}.svg`, markup, 'utf8')
  return { id, label, markup }
})

const cells = rendered.map(({ id, label }) => `
  <figure class="cell">
    <div class="big"><img src="cat-${id}.svg" alt="方案 ${id}"></div>
    <div class="small"><img src="cat-${id}.svg" alt=""><img class="tiny" src="cat-${id}.svg" alt=""></div>
    <figcaption><b>${id}</b><span>${label}</span></figcaption>
  </figure>`).join('')

writeFileSync(`${out}/sheet.html`, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>BiliMusic 图标候选</title>
<style>
  body{margin:0;padding:28px;background:#f2f5f8;font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#16232e}
  h1{margin:0 0 4px;font-size:20px}
  p.sub{margin:0 0 22px;color:#5b6b7a}
  .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:18px}
  .cell{margin:0;padding:12px 12px 10px;background:#fff;border:1px solid #dde5ec;border-radius:14px;display:flex;flex-direction:column;gap:8px;align-items:center}
  .big img{width:132px;height:132px;display:block;border-radius:28px;box-shadow:0 2px 10px #16232e14}
  .small{display:flex;align-items:flex-end;gap:10px}
  .small img{width:44px;height:44px;border-radius:10px;box-shadow:0 1px 4px #16232e14}
  .small img.tiny{width:26px;height:26px;border-radius:7px}
  figcaption{text-align:center}
  figcaption b{display:block;font-size:15px}
  figcaption span{color:#5b6b7a;font-size:11px}
</style></head><body>
  <h1>BiliMusic 图标候选 · 白底彩色猫头上半</h1>
  <p class="sub">每格：132px 实际观感 + 44px / 26px 缩小后效果。挑一个编号（也可以说「03 的配色 + 07 的耳朵」），我出全套资源并重打包。</p>
  <div class="grid">${cells}</div>
</body></html>`, 'utf8')

console.log(`wrote ${v.length} variants + sheet.html`)
