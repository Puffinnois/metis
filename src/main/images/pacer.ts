/**
 * Requests to the image host, paced: at most `concurrency` at once, and never two starting closer
 * than `gapMs`. A picture on screen goes ahead of the logos fetched in the background after a
 * refresh. Turning pictures off drops what waits.
 */

export type Priority = 'now' | 'later'

export interface PacerOptions {
  concurrency: number
  gapMs: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
}

export interface Pacer {
  run<T>(task: () => Promise<T>, priority: Priority): Promise<T>
  /** Drops what waits; each dropped task's promise rejects with `PacerCleared`. */
  clear(): void
  /** Tasks waiting, by priority. */
  waiting(): { now: number; later: number }
  /** The shortest gap between two starts so far, ms; null before two. */
  shortestGap(): number | null
}

export class PacerCleared extends Error {
  constructor() {
    super('dropped: pictures were turned off')
  }
}

interface Job {
  start: () => void
  drop: () => void
}

/** Two at once and a quarter second between starts: about four pictures a second at most. */
export const IMAGE_CONCURRENCY = 2
export const IMAGE_GAP_MS = 250

export function createPacer(options: PacerOptions): Pacer {
  const now = options.now ?? Date.now
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const queues: Record<Priority, Job[]> = { now: [], later: [] }
  let running = 0
  let lastStart: number | null = null
  let shortest: number | null = null
  let timerSet = false

  const pump = (): void => {
    while (running < options.concurrency) {
      const queue = queues.now.length > 0 ? queues.now : queues.later
      if (queue.length === 0) return
      const t = now()
      const wait = lastStart === null ? 0 : lastStart + options.gapMs - t
      if (wait > 0) {
        if (!timerSet) {
          timerSet = true
          setTimer(() => {
            timerSet = false
            pump()
          }, wait)
        }
        return
      }
      if (lastStart !== null) shortest = Math.min(shortest ?? Infinity, t - lastStart)
      lastStart = t
      const job = queue.shift() as Job
      running += 1
      job.start()
    }
  }

  return {
    run<T>(task: () => Promise<T>, priority: Priority): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        queues[priority].push({
          start: () => {
            task()
              .then(resolve, reject)
              .finally(() => {
                running -= 1
                pump()
              })
          },
          drop: () => reject(new PacerCleared())
        })
        pump()
      })
    },
    clear() {
      for (const p of ['now', 'later'] as const) {
        const jobs = queues[p].splice(0)
        for (const job of jobs) job.drop()
      }
    },
    waiting: () => ({ now: queues.now.length, later: queues.later.length }),
    shortestGap: () => shortest
  }
}
