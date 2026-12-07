// Clash-style candidates: gradient badge + white cat head with cut-out eyes and
// nose (Clash Verge Rev idiom), recoloured with BiliMusic's own gradient.
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const out = resolve('artifacts/icon-candidates')
mkdirSync(out, { recursive: true })

const branded = [['0', '#ff6b4d'], ['.24', '#ffb03a'], ['.5', '#3ed6c0'], ['.76', '#5a8cff'], ['1', '#b06bff']]
const coral = [['0', '#ff5f6d'], ['.45', '#ff8a5c'], ['.75', '#c96bff'], ['1', '#8b6bff']]
const cool = [['0', '#2ee6a8'], ['.45', '#3ed6c0'], ['.78', '#5a8cff'], ['1', '#8b7bff']]
const deep = [['0', '#16232e'], ['1', '#24384a']]

// Cat head traced from the Clash mark: wide rounded head, two pointed ears,
// chin curve. Eyes and nose are holes, so the badge gradient shows through.
const head = `M240 600C240 470 250 386 270 300L316 230L430 356C452 380 480 390 512 390C544 390 572 380 594 356L708 230L754 300C774 386 784 470 784 600C784 706 664 764 512 764C360 764 240 706 240 600Z`
const eyes = `
    <ellipse cx="408" cy="548" rx="54" ry="44" transform="rotate(-8 408 548)"/>
    <ellipse cx="616" cy="548" rx="54" ry="44" transform="rotate(8 616 548)"/>
    <path d="M512 612L548 654Q512 676 476 654Z"/>`

const defs = (stops) => `<linearGradient id="bg" x1="0.1" y1="0" x2="0.9" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
    <linearGradient id="line" x1="0.1" y1="0" x2="0.9" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
    <mask id="holes"><rect width="1024" height="1024" fill="#fff"/><g fill="#000">${eyes}</g></mask>`

const svg = (id, inner, stops) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="BiliMusic icon ${id}">
  <defs>${defs(stops)}</defs>
${inner}
</svg>`

// White cat on a gradient badge (circle or squircle).
const badge = (shape, stops) => svg('badge', `
  ${shape === 'circle' ? '<circle cx="512" cy="512" r="470" fill="url(#bg)"/>' : '<rect x="42" y="42" width="940" height="940" rx="230" fill="url(#bg)"/>'}
  <g mask="url(#holes)" transform="translate(512 512) scale(1.16) translate(-512 -500)"><path d="${head}" fill="#ffffff"/></g>`, stops)

// White plate, gradient cat (keeps the "white background" brief).
const plate = (stops) => svg('plate', `
  <rect width="1024" height="1024" rx="228" fill="#ffffff"/>
  <g transform="translate(512 512) scale(1.08) translate(-512 -500)"><path d="${head}" fill="url(#bg)"/><g fill="#ffffff">${eyes}</g></g>`, stops)

// White plate, dark silhouette (Clash for Windows tray cat).
const mono = (stops) => svg('mono', `
  <rect width="1024" height="1024" rx="228" fill="#ffffff"/>
  <g transform="translate(512 512) scale(1.08) translate(-512 -500)"><path d="${head}" fill="#16232e"/><g fill="#ffffff">${eyes}</g></g>`, stops)

const variants = [
  ['c1', '圆底 · 品牌渐变（珊瑚→青→紫）', () => badge('circle', branded)],
  ['c2', '圆底 · 珊瑚紫（更接近 Clash 原配色）', () => badge('circle', coral)],
  ['c3', '圆角方底 · 青蓝', () => badge('squircle', cool)],
  ['c4', '白底 + 渐变猫（保留白底）', () => plate(branded)],
  ['c5', '白底 + 深色猫（Clash 托盘猫）', () => mono(deep)],
  ['c6', '圆底 · 深蓝', () => badge('circle', deep)],
]

const rendered = variants.map(([id, label, render]) => {
  writeFileSync(`${out}/clash-${id}.svg`, render(), 'utf8')
  return { id, label }
})

const cells = rendered.map(({ id, label }) => `
  <figure class="cell">
    <div class="big"><img src="clash-${id}.svg" alt="${id}"></div>
    <div class="small"><img src="clash-${id}.svg" alt=""><img class="tiny" src="clash-${id}.svg" alt=""></div>
    <figcaption><b>${id.toUpperCase()}</b><span>${label}</span></figcaption>
  </figure>`).join('')

writeFileSync(`${out}/clash-sheet.html`, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Clash 风格候选</title>
<style>
  body{margin:0;padding:28px;background:#f2f5f8;font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#16232e}
  h1{margin:0 0 4px;font-size:20px}
  p.sub{margin:0 0 22px;color:#5b6b7a}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;max-width:900px}
  .cell{margin:0;padding:14px;background:#fff;border:1px solid #dde5ec;border-radius:14px;display:flex;flex-direction:column;gap:10px;align-items:center}
  .big img{width:180px;height:180px;display:block;border-radius:40px;box-shadow:0 3px 14px #16232e1a}
  .small{display:flex;align-items:flex-end;gap:12px}
  .small img{width:52px;height:52px;border-radius:12px;box-shadow:0 1px 5px #16232e1a}
  .small img.tiny{width:30px;height:30px;border-radius:8px}
  figcaption{text-align:center}
  figcaption b{display:block;font-size:15px}
  figcaption span{color:#5b6b7a;font-size:11px}
</style></head><body>
  <h1>BiliMusic 图标 · Clash 风格</h1>
  <p class="sub">参考 Clash Verge 的「渐变底 + 白色猫头 + 镂空眼鼻」。每格：180px + 52px / 30px 缩小效果。</p>
  <div class="grid">${cells}</div>
</body></html>`, 'utf8')

console.log(`wrote ${variants.length} clash-style variants`)
