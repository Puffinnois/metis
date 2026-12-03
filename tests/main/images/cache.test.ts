import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createImageCache, MISS_RETRY_MS, REFUSED_HOLD_MS, type Resizer } from '@main/images/cache'
import { createImageFetcher } from '@main/images/fetch'
import { createPacer } from '@main/images/pacer'
import { startImageHost, type ImageHost } from './server'

let host: ImageHost
let dir: string
let clock: number

beforeAll(async () => {
  host = await startImageHost()
})
afterAll(() => host.close())
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'metis-images-'))
  clock = 1_000_000
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Accepts what starts with the PNG signature, and makes each size `bytes` long; null otherwise. */
const fakeResize =
  (bytes = 100): Resizer =>
  (input, _kind, sizes) =>
    input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? Object.fromEntries(sizes.map((s) => [s, Buffer.alloc(bytes, s.charCodeAt(0))]))
      : null

function cache(
  options: { cap?: number; resizeBytes?: number } = {}
): ReturnType<typeof createImageCache> {
  return createImageCache({
    dir,
    capBytes: options.cap,
    fetcher: createImageFetcher({ origin: host.origin, userAgent: 'test', timeoutMs: 5000 }),
    resize: fakeResize(options.resizeBytes),
    pacer: createPacer({ concurrency: 2, gapMs: 0 }),
    now: () => clock
  })
}

const hitsOf = (path: string): number => host.hits.filter((h) => h === path).length

describe('the image cache (D57)', () => {
  it('fetches a picture once, keeps its size and the row’s, and answers from disk after', async () => {
    const c = cache()
    await c.init()
    const url = `${host.origin}/ok/keep.png`
    const first = await c.get(url, 'team', 'm', 'now')
    expect(first?.length).toBe(100)
    expect(c.has(url, 'm')).toBe(true)
    expect(c.has(url, 's')).toBe(true)
    expect(await c.get(url, 'team', 's', 'now')).not.toBeNull()
    expect(await c.get(url, 'team', 'm', 'now')).not.toBeNull()
    expect(hitsOf('/ok/keep.png')).toBe(1)
    expect(c.counts()).toMatchObject({ requests: 1, ok: 1, cacheFiles: 2, cacheBytes: 200 })
    // A relaunch reads the folder: nothing is fetched again.
    const again = cache()
    await again.init()
    expect(await again.get(url, 'team', 'm', 'now')).not.toBeNull()
    expect(hitsOf('/ok/keep.png')).toBe(1)
  })

  it('asks the same address once when two screens want it together', async () => {
    const c = cache()
    await c.init()
    const url = `${host.origin}/ok/twice.png`
    const [a, b] = await Promise.all([
      c.get(url, 'player', 's', 'now'),
      c.get(url, 'player', 's', 'now')
    ])
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(hitsOf('/ok/twice.png')).toBe(1)
  })

  it('answers a 404 with nothing, and does not ask again for a week, across a relaunch', async () => {
    const c = cache()
    await c.init()
    const url = `${host.origin}/missing/nobody.png`
    expect(await c.get(url, 'player', 's', 'now')).toBeNull()
    expect(await c.get(url, 'player', 's', 'now')).toBeNull()
    expect(hitsOf('/missing/nobody.png')).toBe(1)
    expect(c.counts()).toMatchObject({ requests: 1, notFound: 1, cacheFiles: 0 })
    await c.flushed()
    const again = cache()
    await again.init()
    expect(await again.get(url, 'player', 's', 'now')).toBeNull()
    expect(hitsOf('/missing/nobody.png')).toBe(1)
    clock += MISS_RETRY_MS + 1
    expect(await again.get(url, 'player', 's', 'now')).toBeNull()
    expect(hitsOf('/missing/nobody.png')).toBe(2)
  })

  it('records a refusal, holds every fetch for an hour, and works around nothing', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/refused/x.png`, 'team', 's', 'now')).toBeNull()
    const held = c.counts()
    expect(held).toMatchObject({ requests: 1, refused: 1 })
    expect(held.heldUntil).toBe(new Date(clock + REFUSED_HOLD_MS).toISOString())
    // Another picture is not asked for while held: the screen draws its fallback.
    expect(await c.get(`${host.origin}/ok/after.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/ok/after.png')).toBe(0)
    clock += REFUSED_HOLD_MS + 1
    expect(await c.get(`${host.origin}/ok/after.png`, 'team', 's', 'now')).not.toBeNull()
    expect(hitsOf('/ok/after.png')).toBe(1)
    // The refused address itself waits its week.
    expect(await c.get(`${host.origin}/refused/x.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/refused/x.png')).toBe(1)
  })

  it('answers a broken image with nothing and keeps no file of it', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/broken/b.png`, 'team', 's', 'now')).toBeNull()
    expect(await c.get(`${host.origin}/page/p.png`, 'team', 's', 'now')).toBeNull()
    expect(c.counts()).toMatchObject({ requests: 2, ok: 0, broken: 2, cacheFiles: 0 })
    expect(readdirSync(dir).filter((f) => f.endsWith('.png'))).toEqual([])
  })

  it('tries again soon after no answer, not a week later', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/error/e.png`, 'team', 's', 'now')).toBeNull()
    expect(await c.get(`${host.origin}/error/e.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/error/e.png')).toBe(1)
    clock += 11 * 60 * 1000
    await c.get(`${host.origin}/error/e.png`, 'team', 's', 'now')
    expect(hitsOf('/error/e.png')).toBe(2)
  })

  it('stays under its cap, removing the pictures used longest ago', async () => {
    // Each picture takes 100 bytes at its size; a cap of 1,000 holds ten.
    const c = cache({ cap: 1000 })
    await c.init()
    for (let i = 0; i < 9; i++) {
      clock += 1000
      await c.get(`${host.origin}/ok/p${i}.png`, 'player', 's', 'now')
    }
    expect(c.counts()).toMatchObject({ cacheFiles: 9, cacheBytes: 900, evicted: 0 })
    // The first is used again, so it is not the oldest.
    clock += 1000
    await c.get(`${host.origin}/ok/p0.png`, 'player', 's', 'now')
    for (let i = 9; i < 13; i++) {
      clock += 1000
      await c.get(`${host.origin}/ok/p${i}.png`, 'player', 's', 'now')
    }
    const after = c.counts()
    expect(after.cacheBytes).toBeLessThanOrEqual(1000)
    expect(after.evicted).toBeGreaterThan(0)
    expect(c.has(`${host.origin}/ok/p0.png`, 's')).toBe(true)
    expect(c.has(`${host.origin}/ok/p1.png`, 's')).toBe(false)
    expect(c.has(`${host.origin}/ok/p12.png`, 's')).toBe(true)
    // The folder holds what the cache counts.
    expect(readdirSync(dir).filter((f) => f.endsWith('.png')).length).toBe(after.cacheFiles)
  })

  it('applies the cap to what a relaunch finds, if it was lowered', async () => {
    const c = cache()
    await c.init()
    for (let i = 0; i < 6; i++) {
      clock += 1000
      await c.get(`${host.origin}/ok/q${i}.png`, 'player', 's', 'now')
    }
    const smaller = cache({ cap: 300 })
    await smaller.init()
    expect(smaller.counts().cacheBytes).toBeLessThanOrEqual(300)
  })

  it('drops what waits when pictures are turned off', async () => {
    const pacer = createPacer({ concurrency: 1, gapMs: 50 })
    const c = createImageCache({
      dir,
      fetcher: createImageFetcher({ origin: host.origin, userAgent: 'test' }),
      resize: fakeResize(),
      pacer
    })
    await c.init()
    const all = Promise.all(
      [0, 1, 2, 3].map((i) => c.get(`${host.origin}/ok/w${i}.png`, 'team', 's', 'later'))
    )
    await vi.waitFor(() => expect(pacer.waiting().later).toBe(3))
    c.clearPending()
    const got = await all
    // The first had started; the rest were dropped and answered nothing.
    expect(got.filter((g) => g === null).length).toBe(3)
  })
})
