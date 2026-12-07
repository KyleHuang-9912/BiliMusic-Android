import { createOperationScope } from '../player/operationScope'
import { createReconnectScheduler, videoReconnectDelays, type ReconnectProgress } from '../player/playbackReconnect'

export function createVideoRefreshScope() {
  const operations = createOperationScope()
  let active = false
  return {
    activate() {
      active = true
      return () => { active = false; operations.invalidate() }
    },
    async refresh<T>(isCurrent: () => boolean, load: () => Promise<T>, commit: (value: T) => void) {
      if (!active || !isCurrent()) return false
      const latest = operations.begin('video-source')
      const valid = () => active && latest() && isCurrent()
      try {
        const value = await load()
        if (!valid()) return false
        commit(value)
        return true
      } catch (error) {
        if (!valid()) return false
        throw error
      }
    },
  }
}

// A dropped picture line is retried a few times inside a couple of seconds.
// The budget survives source URL changes: re-loading an expired CDN URL alone
// cannot recover a decoder or network error.
export function createVideoRecovery(options: {
  refresh: () => Promise<boolean | void>
  restart: () => void
  busy: (value: boolean) => void
  progress?: (progress: ReconnectProgress | null) => void
  failed: (cause: unknown) => void
  delays?: readonly number[]
  random?: () => number
}) {
  let disposed = false
  let busy = false
  let settle: ((recovered: boolean) => void) | undefined
  let chain: Promise<boolean> | undefined
  const setBusy = (value: boolean) => {
    if (busy === value) return
    busy = value
    options.busy(value)
  }
  const finish = (recovered: boolean) => {
    const done = settle
    settle = undefined
    chain = undefined
    done?.(recovered)
  }
  const scheduler = createReconnectScheduler({
    delays: options.delays ?? videoReconnectDelays,
    random: options.random,
    attempt: async () => {
      // A refresh that reports `false` was superseded; keep retrying within
      // the budget instead of restarting a stale source.
      const refreshed = await options.refresh()
      if (disposed || refreshed === false) return false
      options.restart()
      return true
    },
    onProgress: progress => {
      if (disposed) return
      setBusy(progress.phase === 'waiting' || progress.phase === 'connecting')
      options.progress?.(progress.phase === 'idle' ? null : progress)
      if (progress.phase === 'idle') finish(true)
    },
    onExhausted: cause => {
      if (disposed) return
      options.progress?.(null)
      finish(false)
      // A refresh that only reported "superseded" has no failure to show.
      if (cause !== undefined) options.failed(cause)
    },
  })
  return {
    /** Retry the current line. Concurrent calls join the running chain. */
    recover(manual = false): Promise<boolean> {
      if (disposed) return Promise.resolve(false)
      if (chain) return chain
      if (manual) scheduler.reset()
      if (!scheduler.start()) return Promise.resolve(false)
      chain = new Promise<boolean>(resolve => { settle = resolve })
      return chain
    },
    healthy() { scheduler.markHealthy() },
    progress: () => scheduler.progress(),
    dispose() {
      disposed = true
      scheduler.reset()
      finish(false)
    },
  }
}
