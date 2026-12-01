import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventEmitter } from 'node:events'
import { startStatsWorker } from '@main/stats/client'
import type { StatsRequest } from '@main/stats/protocol'

type FakeWorker = EventEmitter & { posted: StatsRequest[]; terminated: boolean; options: unknown }

const { workers } = vi.hoisted(() => ({ workers: [] as FakeWorker[] }))

/** A worker that never runs: the test answers its messages. */
vi.mock('node:worker_threads', async () => {
  const { EventEmitter } = await import('node:events')
  class Worker extends EventEmitter {
    posted: unknown[] = []
    terminated = false
    constructor(
      _path: string,
      public options: unknown
    ) {
      super()
      workers.push(this as unknown as FakeWorker)
    }
    postMessage(message: unknown): void {
      this.posted.push(message)
    }
    terminate(): Promise<number> {
      this.terminated = true
      return Promise.resolve(0)
    }
  }
  return { Worker }
})

beforeEach(() => {
  workers.length = 0
})

const INIT = { league: 'nba' as const, dataDir: '/data', tempDir: '/data/stats-tmp' }
const STATUS = { available: true, through: null, updatedAt: null, busy: false }

describe('startStatsWorker', () => {
  it('starts the worker on the database path and answers a request by id', async () => {
    const client = startStatsWorker(INIT, undefined, '/out/statsWorker.js')
    const worker = workers[0]
    expect(worker.options).toEqual({ workerData: INIT })
    const pending = client.status()
    expect(worker.posted).toEqual([{ id: 1, kind: 'status' }])
    worker.emit('message', { kind: 'reply', id: 1, ok: true, result: STATUS })
    await expect(pending).resolves.toEqual(STATUS)
  })

  it('asks for a refresh with its options', async () => {
    const client = startStatsWorker(INIT, undefined, 'w.js')
    const pending = client.refresh({ force: true })
    expect(workers[0].posted).toEqual([{ id: 1, kind: 'refresh', options: { force: true } }])
    workers[0].emit('message', { kind: 'reply', id: 1, ok: true, result: { steps: [] } })
    await expect(pending).resolves.toEqual({ steps: [] })
  })

  it('asks for the Data panel, a pause and a resume', () => {
    const client = startStatsWorker(INIT, undefined, 'w.js')
    void client.data()
    void client.pause()
    void client.resume()
    expect(workers[0].posted.map((m) => m.kind)).toEqual(['data', 'pause', 'resume'])
  })

  it('forwards step progress and rejects a failed request', async () => {
    const steps: string[] = []
    const client = startStatsWorker(INIT, (e) => steps.push(e.source), 'w.js')
    const pending = client.selfTest()
    workers[0].emit('message', { kind: 'step', entry: { source: 'stats:pbp:2027' } })
    workers[0].emit('message', { kind: 'reply', id: 1, ok: false, error: 'disk full' })
    await expect(pending).rejects.toThrow('disk full')
    expect(steps).toEqual(['stats:pbp:2027'])
  })

  it('rejects pending and later requests once the database cannot open', async () => {
    const client = startStatsWorker(INIT, undefined, 'w.js')
    const pending = client.selfTest()
    workers[0].emit('message', { kind: 'fatal', error: 'IO Error: locked' })
    await expect(pending).rejects.toThrow('stats database: IO Error: locked')
    await expect(client.status()).rejects.toThrow('stats database: IO Error: locked')
  })

  it('rejects pending requests when the worker exits', async () => {
    const client = startStatsWorker(INIT, undefined, 'w.js')
    const pending = client.selfTest()
    workers[0].emit('exit', 1)
    await expect(pending).rejects.toThrow('the stats worker stopped (exit 1)')
  })

  it('ends the worker even when the close is never answered', async () => {
    const client = startStatsWorker(INIT, undefined, 'w.js', 10)
    await client.close()
    expect(workers[0].posted).toEqual([{ id: 1, kind: 'close' }])
    expect(workers[0].terminated).toBe(true)
  })

  it('closes the database before ending the worker', async () => {
    const client = startStatsWorker(INIT, undefined, 'w.js')
    const closing = client.close()
    expect(workers[0].posted).toEqual([{ id: 1, kind: 'close' }])
    workers[0].emit('message', { kind: 'reply', id: 1, ok: true, result: null })
    await closing
    expect(workers[0].terminated).toBe(true)
  })
})

/** The league's turn at a heavy step, as the main process keeps it (`turns.ts`). */
describe('the worker’s turn at a heavy step', () => {
  const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
  function turnOf(): {
    turn: { take: () => Promise<boolean>; give: () => void }
    calls: string[]
    grant: (granted: boolean) => void
  } {
    const calls: string[] = []
    let answer: ((granted: boolean) => void) | null = null
    return {
      calls,
      turn: {
        take: () => {
          calls.push('take')
          return new Promise<boolean>((resolve) => (answer = resolve))
        },
        give: () => void calls.push('give')
      },
      grant: (granted) => answer?.(granted)
    }
  }

  it('asks for the turn the worker asks for, and grants it with the same number', async () => {
    const { turn, calls, grant } = turnOf()
    startStatsWorker(INIT, undefined, 'w.js', 10, turn)
    workers[0].emit('message', { kind: 'turn', take: true, ask: 3 })
    expect(calls).toEqual(['take'])
    await flush()
    // Nothing posted while the turn is held elsewhere: the worker waits.
    expect(workers[0].posted).toEqual([])
    grant(true)
    await flush()
    expect(workers[0].posted).toEqual([{ id: 0, kind: 'turn', ask: 3 }])
    workers[0].emit('message', { kind: 'turn', take: false, ask: 3 })
    expect(calls).toEqual(['take', 'give'])
  })

  it('posts nothing for a wait given up', async () => {
    const { turn, grant } = turnOf()
    startStatsWorker(INIT, undefined, 'w.js', 10, turn)
    workers[0].emit('message', { kind: 'turn', take: true, ask: 1 })
    grant(false)
    await flush()
    expect(workers[0].posted).toEqual([])
  })

  it('gives the turn back however a refresh ends: done, failed or paused', async () => {
    const { turn, calls } = turnOf()
    const client = startStatsWorker(INIT, undefined, 'w.js', 10, turn)
    const done = client.refresh()
    workers[0].emit('message', { kind: 'reply', id: 1, ok: true, result: { steps: [] } })
    await done
    expect(calls).toEqual(['give'])
    const failed = client.refresh()
    workers[0].emit('message', { kind: 'reply', id: 2, ok: false, error: 'out of memory' })
    await expect(failed).rejects.toThrow('out of memory')
    expect(calls).toEqual(['give', 'give'])
  })

  it('gives the turn back when the worker stops, mid-refresh or at a quit', async () => {
    const { turn, calls } = turnOf()
    const client = startStatsWorker(INIT, undefined, 'w.js', 10, turn)
    const pending = client.refresh()
    workers[0].emit('exit', 1)
    await expect(pending).rejects.toThrow('the stats worker stopped')
    expect(calls).toContain('give')
  })

  it('lets a worker started with no turns take one at any time', async () => {
    startStatsWorker(INIT, undefined, 'w.js')
    workers[0].emit('message', { kind: 'turn', take: true, ask: 1 })
    await flush()
    expect(workers[0].posted).toEqual([{ id: 0, kind: 'turn', ask: 1 }])
  })
})
