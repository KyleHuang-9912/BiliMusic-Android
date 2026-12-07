/**
 * Bounded automatic reconnection for interrupted playback.
 *
 * A single interruption is retried a few times inside a couple of seconds
 * instead of giving up after one silent attempt. The budget is shared across
 * consecutive failures so a dead network cannot loop forever; sustained
 * playback resets it (`markHealthy`), and an explicit user action resets it
 * immediately (`reset`).
 */

export type ReconnectPhase = 'idle' | 'waiting' | 'connecting' | 'exhausted'

export type ReconnectProgress = {
  phase: ReconnectPhase
  /** 1-based index of the attempt being waited for or executed. */
  attempt: number
  total: number
  /** Milliseconds until the next attempt while `phase === 'waiting'`. */
  waitMs: number
}

const idleProgress = (total: number): ReconnectProgress => ({ phase: 'idle', attempt: 0, total, waitMs: 0 })

/** Audio: four attempts inside roughly nine seconds. */
export const playbackReconnectDelays: readonly number[] = [600, 1400, 2600, 4000]
/** Video: the picture can wait on a slower line, but only briefly. */
export const videoReconnectDelays: readonly number[] = [500, 1200, 2500]

/** Delay before `attempt` (1-based), with ±15% jitter so retries do not synchronise. */
export function reconnectDelay(attempt: number, delays: readonly number[] = playbackReconnectDelays, random: () => number = Math.random) {
  const index = Math.min(Math.max(Math.round(attempt), 1), delays.length) - 1
  const base = delays[index]
  const jitter = random() * 0.3 - 0.15
  return Math.max(0, Math.round(base * (1 + jitter)))
}

export type ReconnectScheduler = ReturnType<typeof createReconnectScheduler>

export function createReconnectScheduler(options: {
  /** Resolve `true` once playback restarted; throwing or `false` continues the budget. */
  attempt: (attempt: number) => Promise<boolean> | boolean
  onProgress?: (progress: ReconnectProgress) => void
  onRecovered?: (attempt: number) => void
  onExhausted?: (failure: unknown, attempts: number) => void
  delays?: readonly number[]
  random?: () => number
}) {
  const delays = options.delays ?? playbackReconnectDelays
  const total = delays.length
  const random = options.random ?? Math.random
  let attemptsUsed = 0
  let running = false
  let cancelled = false
  let wake: (() => void) | undefined
  let interrupt: (() => void) | undefined
  let progress: ReconnectProgress = idleProgress(total)

  const publish = (next: ReconnectProgress) => {
    progress = next
    options.onProgress?.(next)
  }

  // A cancellable wait. `hurry()` (network back online) resolves it early,
  // `cancel()` rejects the chain by resolving with `false`.
  const wait = (ms: number) => new Promise<boolean>(resolve => {
    let settled = false
    const finish = (elapsed: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      wake = undefined
      interrupt = undefined
      resolve(elapsed)
    }
    const timer = setTimeout(() => finish(true), ms)
    wake = () => finish(true)
    interrupt = () => finish(false)
  })

  async function run() {
    running = true
    let failure: unknown
    while (!cancelled && attemptsUsed < total) {
      const attempt = attemptsUsed + 1
      const waitMs = reconnectDelay(attempt, delays, random)
      publish({ phase: 'waiting', attempt, total, waitMs })
      if (!await wait(waitMs) || cancelled) break
      publish({ phase: 'connecting', attempt, total, waitMs: 0 })
      let recovered = false
      try {
        recovered = await options.attempt(attempt)
      } catch (error) {
        failure = error
      }
      if (cancelled) break
      if (recovered) {
        attemptsUsed = attempt
        running = false
        publish(idleProgress(total))
        options.onRecovered?.(attempt)
        return
      }
      attemptsUsed = attempt
    }
    running = false
    if (cancelled) return
    publish({ phase: 'exhausted', attempt: attemptsUsed, total, waitMs: 0 })
    options.onExhausted?.(failure, attemptsUsed)
  }

  return {
    /** Continue the shared budget. Returns false when it is already spent. */
    start() {
      if (running || attemptsUsed >= total) return false
      cancelled = false
      void run()
      return true
    },
    /** Skip the remaining wait (for example when the network comes back). */
    hurry() { wake?.() },
    cancel() {
      if (!running && !wake) return
      cancelled = true
      running = false
      interrupt?.()
      publish(idleProgress(total))
    },
    /** Clear the budget; use for a new song or an explicit retry. */
    reset() {
      cancelled = true
      running = false
      interrupt?.()
      attemptsUsed = 0
      publish(idleProgress(total))
    },
    /** Sustained playback: the next interruption starts from the first attempt. */
    markHealthy() {
      if (running) return
      attemptsUsed = 0
      if (progress.phase !== 'idle') publish(idleProgress(total))
    },
    active: () => running,
    remaining: () => Math.max(0, total - attemptsUsed),
    progress: () => progress,
  }
}
