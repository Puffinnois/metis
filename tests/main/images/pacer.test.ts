import { describe, expect, it } from 'vitest'
import { createPacer, IMAGE_CONCURRENCY, IMAGE_GAP_MS, PacerCleared } from '@main/images/pacer'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

describe('pacing the image host', () => {
  it('is two at once and a quarter second apart', () => {
    expect(IMAGE_CONCURRENCY).toBe(2)
    expect(IMAGE_GAP_MS).toBe(250)
  })

  it('never starts two closer than the gap, nor more than the limit at once', async () => {
    const pacer = createPacer({ concurrency: 2, gapMs: 40 })
    const starts: number[] = []
    let running = 0
    let most = 0
    const task = async (): Promise<void> => {
      starts.push(Date.now())
      running += 1
      most = Math.max(most, running)
      await sleep(80)
      running -= 1
    }
    await Promise.all(Array.from({ length: 6 }, () => pacer.run(task, 'now')))
    expect(most).toBe(2)
    for (let i = 1; i < starts.length; i++) {
      // A timer may fire a millisecond early.
      expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(36)
    }
    expect(pacer.shortestGap()).toBeGreaterThanOrEqual(36)
  })

  it('puts a picture on screen ahead of the background’s logos', async () => {
    const pacer = createPacer({ concurrency: 1, gapMs: 5 })
    const order: string[] = []
    const job = (name: string) => async (): Promise<void> => {
      order.push(name)
      await sleep(10)
    }
    const all = [
      pacer.run(job('later 1'), 'later'),
      pacer.run(job('later 2'), 'later'),
      pacer.run(job('later 3'), 'later'),
      pacer.run(job('now'), 'now')
    ]
    await Promise.all(all)
    // The first background job had started; the one on screen goes next.
    expect(order).toEqual(['later 1', 'now', 'later 2', 'later 3'])
  })

  it('drops what waits when cleared', async () => {
    const pacer = createPacer({ concurrency: 1, gapMs: 0 })
    const first = pacer.run(() => sleep(20).then(() => 'done'), 'now')
    const second = pacer.run(() => Promise.resolve('never'), 'later')
    expect(pacer.waiting()).toEqual({ now: 0, later: 1 })
    pacer.clear()
    await expect(second).rejects.toBeInstanceOf(PacerCleared)
    expect(await first).toBe('done')
  })
})
