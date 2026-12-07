import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const output = await build({ entryPoints: ['src/features/lyrics/videoRecovery.ts'], bundle: true, write: false, format: 'esm' })
const { createVideoRecovery, createVideoRefreshScope } = await import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`)

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
// Short delays keep the suite fast; production uses videoReconnectDelays.
function setup(refresh = async () => {}, delays = [1, 1, 1]) {
  const calls = [], errors = []
  return {
    calls, errors,
    recovery: createVideoRecovery({
      delays, random: () => 0.5,
      refresh: () => { calls.push('refresh'); return refresh() },
      restart: () => calls.push('restart'),
      busy: value => calls.push(value),
      failed: error => errors.push(error),
    }),
  }
}

test('refreshes before restarting, coalesces concurrent clicks and bounds automatic attempts', async () => {
  let done
  const { calls, recovery } = setup(() => new Promise(resolve => { done = resolve }))
  const first = recovery.recover(), duplicate = recovery.recover()
  assert.equal(first, duplicate)
  await sleep(40)
  assert.deepEqual(calls, [true, 'refresh'])
  done(); assert.equal(await first, true)
  assert.deepEqual(calls, [true, 'refresh', 'restart', false])
  // A following interruption continues with what is left of the budget…
  const again = recovery.recover()
  await sleep(40); done(); assert.equal(await again, true)
  assert.equal(calls.filter(value => value === 'refresh').length, 2)
  // …until the budget is spent; then nothing retries automatically.
  const third = recovery.recover()
  await sleep(40); done(); assert.equal(await third, true)
  assert.equal(await recovery.recover(), false)
  assert.equal(calls.filter(value => value === 'refresh').length, 3)
  // An explicit retry always re-spends the budget.
  const manual = recovery.recover(true)
  await sleep(40); done(); assert.equal(await manual, true)
  assert.equal(calls.filter(value => value === 'restart').length, 4)
})

test('a dead line is retried several times before the failure surfaces', async () => {
  const { calls, errors, recovery } = setup(async () => { throw Error('offline') })
  assert.equal(await recovery.recover(), false)
  assert.equal(calls.filter(value => value === 'refresh').length, 3)
  assert.equal(calls.filter(value => value === 'restart').length, 0)
  assert.equal(errors.length, 1)
  assert.match(errors[0].message, /offline/)
})

test('the retry budget survives repeated failures and is replenished by sustained playback', async () => {
  let fail = true
  const { calls, errors, recovery } = setup(async () => { if (fail) throw Error('offline') })
  assert.equal(await recovery.recover(), false)
  assert.match(errors[0].message, /offline/)
  assert.equal(calls.filter(value => value === 'refresh').length, 3)
  // Retrying right after the budget is spent does not hit the network again.
  assert.equal(await recovery.recover(), false)
  assert.equal(calls.filter(value => value === 'refresh').length, 3)
  // Sustained healthy playback clears the budget for the next interruption.
  fail = false
  recovery.healthy()
  assert.equal(await recovery.recover(), true)
  assert.equal(calls.filter(value => value === 'restart').length, 1)
})

test('unmounting during a refresh cannot restart the next song or write stale errors', async () => {
  const deferred = Promise.withResolvers()
  const { calls, errors, recovery } = setup(() => deferred.promise)
  const pending = recovery.recover()
  await sleep(40)
  recovery.dispose()
  deferred.reject(Error('offline'))
  assert.equal(await pending, false)
  assert.deepEqual(errors, [])
  assert.equal(await recovery.recover(true), false)
  assert.equal(calls.filter(value => value === 'restart').length, 0)
})

test('a superseded source refresh keeps its budget but never restarts a stale source', async () => {
  const { calls, errors, recovery } = setup(async () => false)
  assert.equal(await recovery.recover(), false)
  assert.equal(calls.filter(value => value === 'restart').length, 0)
  assert.deepEqual(errors, [])
})

test('an old track refresh loses ownership after an A → B → A playback transition', async () => {
  const source = createVideoRefreshScope()
  source.activate()
  let playback = 1
  const current = () => playback === 1
  const deferred = Promise.withResolvers()
  const writes = []
  const pending = source.refresh(current, () => deferred.promise, value => writes.push(value))
  playback += 2
  deferred.resolve('original A source')
  assert.equal(await pending, false)
  assert.deepEqual(writes, [])
})

test('reopening the same cover/video view protects its source and ready frame from the old view', async () => {
  const oldView = createVideoRefreshScope()
  const closeOldView = oldView.activate()
  const deferred = Promise.withResolvers()
  let url = 'cached', readyFrame = 'cached'
  const commit = value => { url = value; readyFrame = undefined }
  const current = () => true
  const pending = oldView.refresh(current, () => deferred.promise, commit)

  closeOldView()
  const reopened = createVideoRefreshScope()
  reopened.activate()
  assert.equal(await oldView.refresh(current, () => assert.fail('Unmounted views must not load a source'), commit), false)
  assert.equal(await reopened.refresh(current, async () => 'reopened source', commit), true)
  readyFrame = url
  deferred.resolve('old view source')
  assert.equal(await pending, false)
  assert.equal(url, 'reopened source')
  assert.equal(readyFrame, url)
})

test('only the latest refresh of an active view can commit or surface a failure', async () => {
  const scope = createVideoRefreshScope()
  scope.activate()
  const deferred = Promise.withResolvers()
  const current = () => true
  const commit = () => assert.fail('A failed refresh must not write the source')
  const old = scope.refresh(current, () => deferred.promise, commit)
  await assert.rejects(scope.refresh(current, async () => { throw Error('current failure') }, commit), /current failure/)
  deferred.reject(Error('old failure'))
  assert.equal(await old, false)
})
