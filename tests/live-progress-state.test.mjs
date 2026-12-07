import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

// A live route has no timeline, so the progress row is the only place that can
// tell the listener whether the stream is playing, buffering, paused or gone.
test('a live session names its state instead of showing a bare sweep', async () => {
  const component = await readFile('src/features/player/PlayerProgress.tsx', 'utf8')
  assert.match(component, /const status = usePlayerStore\(state => state\.status\)/)
  assert.match(component, /data-state=\{status\}/)
  assert.match(component, /'直播缓冲中'/)
  assert.match(component, /'直播已暂停'/)
  assert.match(component, /'直播已中断'/)
  // A buffering live route is the state that used to look like an endless load.
  assert.match(component, /status === 'buffering' \|\| status === 'resolving' \? '直播缓冲中'/)
})

test('only a playing live route keeps the sweeping live-edge bar', async () => {
  const css = await readFile('src/styles/live.css', 'utf8')
  for (const state of ['paused', 'error']) {
    const selector = `.live-progress[data-state="${state}"] .live-progress-line i`
    const start = css.indexOf(selector)
    assert.ok(start >= 0, `missing ${state} rule`)
    assert.match(css.slice(start, css.indexOf('}', start)), /animation:\s*none/)
  }
  // Buffering keeps the sweep: the route is still expected to deliver audio.
  assert.ok(!css.includes('.live-progress[data-state="buffering"] .live-progress-line i'))
})
