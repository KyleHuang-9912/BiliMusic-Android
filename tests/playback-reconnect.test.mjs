import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

// Playback interruptions must be retried a few times inside a few seconds,
// but a dead line must not loop forever. These cases pin both halves.
const { outputFiles: [output] } = await build({
  entryPoints: ['src/features/player/playbackReconnect.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { createReconnectScheduler, reconnectDelay, playbackReconnectDelays, videoReconnectDelays } =
  await import(`data:text/javascript;base64,${Buffer.from(output.text).toString('base64')}`)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function waitFor(predicate, timeout = 2000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error('timeout waiting for condition')
    await sleep(5)
  }
}

test('a dropped connection is retried several times before giving up', async () => {
  const attempts = []
  const phases = []
  let exhaust
  const exhausted = new Promise(resolve => { exhaust = resolve })
  const scheduler = createReconnectScheduler({
    delays: [5, 5, 5],
    random: () => 0.5,
    attempt: attempt => { attempts.push(attempt); return false },
    onProgress: progress => phases.push(progress.phase),
    onExhausted: (_failure, count) => exhaust(count),
  })
  assert.equal(scheduler.start(), true)
  assert.equal(await exhausted, 3)
  assert.deepEqual(attempts, [1, 2, 3])
  assert.equal(phases.at(-1), 'exhausted')
  assert.equal(scheduler.remaining(), 0)
  // The budget is spent: nothing retries again until an explicit reset.
  assert.equal(scheduler.start(), false)
})

test('an attempt report of success ends the chain immediately', async () => {
  const attempts = []
  let recovered
  const done = new Promise(resolve => { recovered = resolve })
  const scheduler = createReconnectScheduler({
    delays: [5, 5, 5],
    random: () => 0.5,
    attempt: attempt => { attempts.push(attempt); return attempt === 2 },
    onRecovered: attempt => recovered(attempt),
  })
  scheduler.start()
  assert.equal(await done, 2)
  assert.deepEqual(attempts, [1, 2])
  // Two attempts were used; the next outage continues with the last one.
  assert.equal(scheduler.remaining(), 1)
  assert.equal(scheduler.progress().phase, 'idle')
})

test('cancel stops pending retries without reporting a failure', async () => {
  const attempts = []
  let exhausted = false
  const scheduler = createReconnectScheduler({
    delays: [20, 20],
    random: () => 0.5,
    attempt: attempt => { attempts.push(attempt); return false },
    onExhausted: () => { exhausted = true },
  })
  scheduler.start()
  scheduler.cancel()
  await sleep(60)
  assert.deepEqual(attempts, [])
  assert.equal(exhausted, false)
  assert.equal(scheduler.progress().phase, 'idle')
  assert.equal(scheduler.active(), false)
})

test('coming back online skips the remaining wait', async () => {
  const started = Date.now()
  let attempted
  const done = new Promise(resolve => { attempted = resolve })
  const scheduler = createReconnectScheduler({
    delays: [5000],
    random: () => 0.5,
    attempt: () => { attempted(Date.now() - started); return true },
  })
  scheduler.start()
  scheduler.hurry()
  const elapsed = await done
  assert.ok(elapsed < 1000, `expected an immediate retry, waited ${elapsed}ms`)
})

test('reset restores the budget and sustained playback clears it', async () => {
  const scheduler = createReconnectScheduler({
    delays: [1, 1],
    random: () => 0.5,
    attempt: () => false,
  })
  scheduler.start()
  await waitFor(() => scheduler.remaining() === 0)
  scheduler.reset()
  assert.equal(scheduler.remaining(), 2)
  // markHealthy is the post-playback reset; it never interrupts a running chain.
  scheduler.start()
  assert.equal(scheduler.markHealthy(), undefined)
  assert.equal(scheduler.remaining(), 2)
  scheduler.cancel()
})

test('a throwing attempt counts as a failure and keeps the error for the caller', async () => {
  const failure = new Error('socket closed')
  let received
  let done
  const exhausted = new Promise(resolve => { done = resolve })
  const scheduler = createReconnectScheduler({
    delays: [1, 1],
    random: () => 0.5,
    attempt: () => { throw failure },
    onExhausted: cause => { received = cause; done() },
  })
  scheduler.start()
  await exhausted
  assert.equal(received, failure)
})

test('retry delays stay ordered, bounded and jittered', async () => {
  const steady = () => 0.5
  assert.deepEqual(playbackReconnectDelays.map((_, index) => reconnectDelay(index + 1, playbackReconnectDelays, steady)), [...playbackReconnectDelays])
  assert.deepEqual(videoReconnectDelays.map((_, index) => reconnectDelay(index + 1, videoReconnectDelays, steady)), [...videoReconnectDelays])
  // Clamped to the last configured delay instead of growing forever.
  assert.equal(reconnectDelay(99, [600, 1400], steady), 1400)
  assert.equal(reconnectDelay(1, [1000], () => 1), 1150)
  assert.equal(reconnectDelay(1, [1000], () => 0), 850)
  // The whole audio budget lands inside a few seconds.
  assert.ok(playbackReconnectDelays.reduce((total, delay) => total + delay, 0) <= 10000)
})
