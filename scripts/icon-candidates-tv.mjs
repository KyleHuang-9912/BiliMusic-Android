// E1 direction: white plate, dark rounded TV body, cat ears instead of antennae,
// no facial features, and a music note cut out of the centre.
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const out = resolve('artifacts/icon-candidates')
mkdirSync(out, { recursive: true })

const branded = [['0', '#ff6b4d'], ['.24', '#ffb03a'], ['.5', '#3ed6c0'], ['.76', '#5a8cff'], ['1', '#b06bff']]
const ink = '#16232e'

const gradient = () => `<linearGradient id="bg" x1="0.1" y1="0" x2="0.9" y2="1">${branded.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`

// Cat ears growing out of the TV's top edge (they replace the antennae).
const ears = `
    <path d="M336 340L300 140L486 340Z"/>
    <path d="M688 340L724 140L538 340Z"/>`

// Eighth note, drawn as a hole: head, stem and flag.
const note = `
    <ellipse cx="452" cy="632" rx="60" ry="46" transform="rotate(-18 452 632)"/>
    <path d="M508 612L508 392" stroke-width="42" stroke-linecap="round"/>
    <path d="M524 402Q612 404 606 508" stroke-width="42" stroke-linecap="round" fill="none"/>`

const body = (rx) => `<rect x="162" y="322" width="700" height="500" rx="${rx}"/>`

const sheet = (id, paint, rx, plate) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="BiliMusic icon ${id}">
  <defs>${gradient()}
    <mask id="holes"><rect width="1024" height="1024" fill="#fff"/><g fill="#000" stroke="#000">${note}</g></mask>
  </defs>
  ${plate}
  <g fill="${paint}" stroke="${paint}" stroke-linejoin="round">
    <g mask="url(#holes)">
      ${body(rx)}
      ${ears}
    </g>
  </g>
</svg>`

const whitePlate = `<rect width="1024" height="1024" rx="300" fill="#ffffff"/>`

const variants = [
  ['f1', '白底 · 深色猫耳电视 + 音符镂空', () => sheet('f1', ink, 170, whitePlate)],
  ['f2', '白底 · 更圆润（圆角 220）', () => sheet('f2', ink, 220, whitePlate)],
  ['f3', '白底 · 渐变猫耳电视 + 音符镂空', () => sheet('f3', 'url(#bg)', 170, whitePlate)],
  ['f4', '深蓝底 · 白色猫耳电视', () => sheet('f4', '#ffffff', 170, `<rect width="1024" height="1024" rx="300" fill="${ink}"/>`)],
]

const rendered = variants.map(([id, label, render]) => {
  writeFileSync(`${out}/tv-${id}.svg`, render(), 'utf8')
  return { id, label }
})

const cells = rendered.map(({ id, label }) => `
  <figure class="cell">
    <div class="big"><img src="tv-${id}.svg" alt="${id}"></div>
    <div class="small"><img src="tv-${id}.svg" alt=""><img class="tiny" src="tv-${id}.svg" alt=""></div>
    <figcaption><b>${id.toUpperCase()}</b><span>${label}</span></figcaption>
  </figure>`).join('')

writeFileSync(`${out}/tv-sheet.html`, `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>猫耳电视 + 音符</title>
<style>
  body{margin:0;padding:28px;background:#f2f5f8;font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#16232e}
  h1{margin:0 0 4px;font-size:20px}
  p.sub{margin:0 0 22px;color:#5b6b7a}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;max-width:1120px}
  .cell{margin:0;padding:14px;background:#fff;border:1px solid #dde5ec;border-radius:14px;display:flex;flex-direction:column;gap:10px;align-items:center}
  .big img{width:190px;height:190px;display:block;border-radius:42px;box-shadow:0 3px 14px #16232e1a}
  .small{display:flex;align-items:flex-end;gap:12px}
  .small img{width:52px;height:52px;border-radius:12px;box-shadow:0 1px 5px #16232e1a}
  .small img.tiny{width:30px;height:30px;border-radius:8px}
  figcaption{text-align:center}
  figcaption b{display:block;font-size:15px}
  figcaption span{color:#5b6b7a;font-size:11px}
</style></head><body>
  <h1>猫耳电视 + 音符镂空</h1>
  <p class="sub">E1 的天线改成猫耳、去掉五官，中心掏空成音符。每格：190px + 52px / 30px 缩小效果。</p>
  <div class="grid">${cells}</div>
</body></html>`, 'utf8')

console.log(`wrote ${variants.length} cat-ear TV variants`)
