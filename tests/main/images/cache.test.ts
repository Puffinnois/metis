import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { rename } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createImageCache,
  FAILED_RETRY_MS,
  fileName,
  HOLD_MAX_MS,
  HOLD_MIN_MS,
  MISS_RETRY_MS,
  RECHECK_AFTER_MS,
  RENAME_RETRY_MS,
  type Resizer
} from '@main/images/cache'
import { createImageFetcher } from '@main/images/fetch'
import { createPacer } from '@main/images/pacer'
import type { PictureSize } from '@shared/pictures'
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
  host.etag.version = 1
  host.etag.failing = false
})
afterEach(() => {
  chmodSync(dir, 0o700)
  rmSync(dir, { recursive: true, force: true })
})

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

/**
 * Accepts what starts with the PNG signature, and makes each size `bytes` long, filled with the size's
 * letter and the source's last byte (so a new version of a picture writes new bytes); null otherwise.
 */
const fakeResize =
  (bytes = 100, calls: PictureSize[][] = []): Resizer =>
  (input, _kind, sizes) => {
    calls.push(sizes)
    if (!input.subarray(0, 8).equals(SIGNATURE)) return null
    return Object.fromEntries(
      sizes.map((s) => [
        s,
        Buffer.concat([Buffer.alloc(bytes - 1, s.charCodeAt(0)), input.subarray(-1)])
      ])
    )
  }

function cache(
  options: {
    cap?: number
    resizeBytes?: number
    resizeCalls?: PictureSize[][]
    fetching?: () => boolean
    renameFile?: (from: string, to: string) => Promise<void>
    log?: (message: string) => void
  } = {}
): ReturnType<typeof createImageCache> {
  return createImageCache({
    dir,
    capBytes: options.cap,
    fetcher: createImageFetcher({ origin: host.origin, userAgent: 'test', timeoutMs: 5000 }),
    resize: fakeResize(options.resizeBytes, options.resizeCalls),
    pacer: createPacer({ concurrency: 2, gapMs: 0 }),
    fetching: options.fetching,
    renameFile: options.renameFile,
    now: () => clock,
    log: options.log
  })
}

const hitsOf = (path: string): number => host.hits.filter((h) => h === path).length
const pngsOnDisk = (): string[] => readdirSync(dir).filter((f) => f.endsWith('.png'))
const bytesOnDisk = (): number =>
  pngsOnDisk().reduce((sum, f) => sum + statSync(join(dir, f)).size, 0)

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
    await c.flushed()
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

  it('asks an address once when two sizes are wanted together, and writes each size once', async () => {
    const calls: PictureSize[][] = []
    const c = cache({ resizeCalls: calls })
    await c.init()
    const url = `${host.origin}/slow/sizes.png`
    const [s, m] = await Promise.all([
      c.get(url, 'team', 's', 'now'),
      c.get(url, 'team', 'm', 'now')
    ])
    expect(s).not.toBeNull()
    expect(m).not.toBeNull()
    expect(hitsOf('/slow/sizes.png')).toBe(1)
    expect(calls).toEqual([['s', 'm']])
    expect(readdirSync(dir).filter((f) => f.endsWith('.part'))).toEqual([])
  })

  it('does not rewrite a size already kept when a larger one is fetched', async () => {
    const calls: PictureSize[][] = []
    const c = cache({ resizeCalls: calls })
    await c.init()
    const url = `${host.origin}/ok/grow.png`
    await c.get(url, 'player', 's', 'now')
    const sPath = join(dir, fileName(url, 's'))
    // A rewrite renames a new file into place, a new inode; using a file only touches its times.
    const before = statSync(sPath).ino
    await c.get(url, 'player', 'l', 'now')
    expect(calls).toEqual([['s'], ['l']])
    expect(statSync(sPath).ino).toBe(before)
    expect(c.counts()).toMatchObject({ requests: 2, cacheFiles: 2, cacheBytes: 200 })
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

  it('records a redirect as a miss for that address, follows nothing and holds nothing', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/redirect/r.png`, 'team', 's', 'now')).toBeNull()
    expect(c.counts()).toMatchObject({ requests: 1, redirected: 1, heldUntil: null })
    expect(await c.get(`${host.origin}/redirect/r.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/redirect/r.png')).toBe(1)
    // Other pictures are fetched as before.
    expect(await c.get(`${host.origin}/ok/after-redirect.png`, 'team', 's', 'now')).not.toBeNull()
  })

  it('holds every fetch an hour after a refusal with no wait given, then tries the refused address again', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/refused/x.png`, 'team', 's', 'now')).toBeNull()
    const held = c.counts()
    expect(held).toMatchObject({ requests: 1, refused: 1 })
    expect(held.heldUntil).toBe(new Date(clock + HOLD_MIN_MS).toISOString())
    // Another picture is not asked for while held: the screen draws its fallback.
    expect(await c.get(`${host.origin}/ok/after.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/ok/after.png')).toBe(0)
    clock += HOLD_MIN_MS + 1
    expect(await c.get(`${host.origin}/ok/after.png`, 'team', 's', 'now')).not.toBeNull()
    // The refused address is not on the week's list: it is asked again once the hold is over.
    expect(await c.get(`${host.origin}/refused/x.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/refused/x.png')).toBe(2)
  })

  it('holds for the host’s Retry-After, at least an hour and at most a day', async () => {
    const hold = async (wait: string): Promise<number> => {
      const c = cache()
      await c.init()
      await c.get(`${host.origin}/retry-after/${wait}/x.png`, 'team', 's', 'now')
      return Date.parse(c.counts().heldUntil as string) - clock
    }
    expect(await hold('7200')).toBe(7_200_000)
    expect(await hold('30')).toBe(HOLD_MIN_MS)
    expect(await hold(String(3 * 24 * 3600))).toBe(HOLD_MAX_MS)
    const dated = await hold('date')
    expect(dated).toBeGreaterThan(3 * 60 * 60 * 1000 - 5000)
    expect(dated).toBeLessThanOrEqual(3 * 60 * 60 * 1000)
  })

  it('keeps the hold across a relaunch', async () => {
    const c = cache()
    await c.init()
    await c.get(`${host.origin}/retry-after/7200/x.png`, 'team', 's', 'now')
    await c.flushed()
    const again = cache()
    await again.init()
    expect(again.counts().heldUntil).toBe(new Date(clock + 7_200_000).toISOString())
    expect(await again.get(`${host.origin}/ok/relaunch.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/ok/relaunch.png')).toBe(0)
  })

  it('answers a broken image with nothing and keeps no file of it', async () => {
    const c = cache()
    await c.init()
    expect(await c.get(`${host.origin}/broken/b.png`, 'team', 's', 'now')).toBeNull()
    expect(await c.get(`${host.origin}/page/p.png`, 'team', 's', 'now')).toBeNull()
    expect(c.counts()).toMatchObject({ requests: 2, ok: 0, broken: 2, cacheFiles: 0 })
    expect(pngsOnDisk()).toEqual([])
  })

  it('counts no request for an address it never sends', async () => {
    const c = cache()
    await c.init()
    expect(await c.get('https://elsewhere.example/x.png', 'team', 's', 'now')).toBeNull()
    expect(c.counts()).toMatchObject({ requests: 0, notAllowed: 1 })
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

  it('sends nothing when fetching is not allowed (pictures off)', async () => {
    let on = true
    const c = cache({ fetching: () => on })
    await c.init()
    on = false
    expect(await c.get(`${host.origin}/ok/off.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/ok/off.png')).toBe(0)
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
    expect(pngsOnDisk().length).toBe(after.cacheFiles)
  })

  it('counts exactly what is on disk when evictions overlap', async () => {
    const c = cache({ cap: 1000 })
    await c.init()
    await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        c.get(`${host.origin}/ok/o${i}.png`, 'player', i % 2 ? 'm' : 's', 'now')
      )
    )
    const after = c.counts()
    expect(after.cacheBytes).toBe(bytesOnDisk())
    expect(after.cacheFiles).toBe(pngsOnDisk().length)
    expect(after.cacheBytes).toBeLessThanOrEqual(1000)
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
    // A long gap: the three behind the first are still waiting however slow the machine.
    const pacer = createPacer({ concurrency: 1, gapMs: 5000 })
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

  // Windows ignores a folder's read-only mode, so chmod 0o500 does not stop the write there and
  // this test cannot make the folder unwritable. The cache's own stop is the same code on every
  // platform, and it is tested here wherever the folder can be made unwritable.
  it.skipIf(process.platform === 'win32')(
    'stops fetching for the session when the folder cannot be written, saying so once',
    async () => {
      const said: string[] = []
      const c = cache({ log: (m) => said.push(m) })
      await c.init()
      chmodSync(dir, 0o500)
      expect(await c.get(`${host.origin}/ok/unwritable-1.png`, 'team', 's', 'now')).toBeNull()
      expect(await c.get(`${host.origin}/ok/unwritable-2.png`, 'team', 's', 'now')).toBeNull()
      expect(hitsOf('/ok/unwritable-1.png')).toBe(1)
      expect(hitsOf('/ok/unwritable-2.png')).toBe(0)
      expect(c.counts().stopped).toBe(true)
      expect(said.filter((m) => m.includes('no more pictures are fetched'))).toHaveLength(1)
    }
  )

  it('tries a failed rename once more before stopping, so one held file stops nothing', async () => {
    let failures = 1
    const c = cache({
      renameFile: async (from, to) => {
        if (failures-- > 0) throw new Error('EBUSY: held by a scanner')
        await rename(from, to)
      }
    })
    await c.init()
    const started = Date.now()
    expect(await c.get(`${host.origin}/ok/held-once.png`, 'team', 's', 'now')).not.toBeNull()
    expect(Date.now() - started).toBeGreaterThanOrEqual(RENAME_RETRY_MS - 5)
    expect(c.counts().stopped).toBe(false)
    expect(c.has(`${host.origin}/ok/held-once.png`, 's')).toBe(true)
    expect(readdirSync(dir).filter((f) => f.endsWith('.part'))).toEqual([])
    expect(await c.get(`${host.origin}/ok/held-after.png`, 'team', 's', 'now')).not.toBeNull()
  })

  it('stops fetching when the folder cannot be made', async () => {
    const said: string[] = []
    const file = join(dir, 'a-file')
    writeFileSync(file, 'x')
    const c = createImageCache({
      dir: join(file, 'images'),
      fetcher: createImageFetcher({ origin: host.origin, userAgent: 'test' }),
      resize: fakeResize(),
      pacer: createPacer({ concurrency: 1, gapMs: 0 }),
      log: (m) => said.push(m)
    })
    await c.init()
    expect(await c.get(`${host.origin}/ok/nofolder.png`, 'team', 's', 'now')).toBeNull()
    expect(hitsOf('/ok/nofolder.png')).toBe(0)
    expect(c.counts().stopped).toBe(true)
    expect(said).toHaveLength(1)
  })

  it('writes its state whole and drops expired misses when it starts', async () => {
    const old = `${host.origin}/missing/old.png`
    const recent = `${host.origin}/missing/recent.png`
    writeFileSync(
      join(dir, 'state.json'),
      JSON.stringify({
        misses: {
          [old]: { at: clock - MISS_RETRY_MS - 1, kind: 'notFound' },
          [recent]: { at: clock - 1000, kind: 'notFound' }
        }
      })
    )
    const c = cache()
    await c.init()
    const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
    expect(Object.keys(saved.misses)).toEqual([recent])
    expect(readdirSync(dir).filter((f) => f.endsWith('.part'))).toEqual([])
  })

  it('clears every kept picture and miss, keeping a refusal’s hold', async () => {
    const c = cache()
    await c.init()
    await c.get(`${host.origin}/ok/c1.png`, 'team', 'm', 'now')
    await c.get(`${host.origin}/missing/c2.png`, 'team', 's', 'now')
    await c.get(`${host.origin}/refused/c3.png`, 'team', 's', 'now')
    await c.clear()
    expect(c.counts()).toMatchObject({ cacheFiles: 0, cacheBytes: 0 })
    expect(c.counts().heldUntil).not.toBeNull()
    expect(pngsOnDisk()).toEqual([])
    const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
    expect(saved.misses).toEqual({})
    expect(saved.heldUntil).toBe(clock + HOLD_MIN_MS)
  })
})

describe('a kept picture checked again after 30 days', () => {
  it('starts the 30 days of a kept picture with no record when it starts, asking nothing at once', async () => {
    const url = `${host.origin}/etag/face-d.png`
    const c = cache()
    await c.init()
    await c.get(url, 'player', 's', 'now')
    // The state lost: the file stays, its record does not.
    rmSync(join(dir, 'state.json'), { force: true })
    clock += RECHECK_AFTER_MS + 1
    const again = cache()
    await again.init()
    expect(await again.get(url, 'player', 's', 'now')).not.toBeNull()
    expect(hitsOf('/etag/face-d.png')).toBe(1)
    clock += RECHECK_AFTER_MS + 1
    await again.get(url, 'player', 's', 'now')
    await vi.waitFor(() => expect(again.counts().notModified + again.counts().ok).toBe(1))
  })

  it('asks with the validators the host sent, and keeps the file on a 304 for 30 days more', async () => {
    const url = (): string => `${host.origin}/etag/face-a.png`
    const path = '/etag/face-a.png'
    const c = cache()
    await c.init()
    const first = await c.get(url(), 'player', 's', 'now')
    expect(hitsOf(path)).toBe(1)
    clock += RECHECK_AFTER_MS - 1000
    await c.get(url(), 'player', 's', 'now')
    expect(hitsOf(path)).toBe(1)
    clock += 2000
    // The kept picture is answered at once; the check runs behind it.
    expect(await c.get(url(), 'player', 's', 'now')).toEqual(first)
    await vi.waitFor(() => expect(c.counts().notModified).toBe(1))
    expect(hitsOf(path)).toBe(2)
    expect(host.last.other).toContain('if-none-match')
    await c.get(url(), 'player', 's', 'now')
    expect(hitsOf(path)).toBe(2)
  })

  it('replaces every size kept when the host has a new picture', async () => {
    const url = (): string => `${host.origin}/etag/face-b.png`
    const c = cache()
    await c.init()
    const old = await c.get(url(), 'player', 'm', 'now')
    host.etag.version = 2
    clock += RECHECK_AFTER_MS + 1
    expect(await c.get(url(), 'player', 'm', 'now')).toEqual(old)
    await vi.waitFor(() => expect(c.counts().ok).toBe(2))
    await vi.waitFor(async () => {
      const now = await c.get(url(), 'player', 'm', 'now')
      expect(now).not.toEqual(old)
    })
    const s = readFileSync(join(dir, fileName(url(), 's')))
    expect(s[s.length - 1]).toBe(2)
    expect(c.counts()).toMatchObject({ cacheFiles: 2, cacheBytes: 200 })
  })

  it('keeps the old record when a new picture could not be renamed over the old, and checks again later', async () => {
    const url = (): string => `${host.origin}/etag/face-e.png`
    const path = '/etag/face-e.png'
    let failing = false
    let refused = 0
    const c = cache({
      renameFile: async (from, to) => {
        if (failing) {
          refused += 1
          throw new Error('EPERM: open for reading')
        }
        await rename(from, to)
      }
    })
    await c.init()
    const old = await c.get(url(), 'player', 's', 'now')
    await c.flushed()
    const base = fileName(url(), 's').replace(/-s\.png$/, '')
    const before = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).kept[base]
    expect(before.etag).toBe('"v1"')
    host.etag.version = 2
    failing = true
    clock += RECHECK_AFTER_MS + 1
    expect(await c.get(url(), 'player', 's', 'now')).toEqual(old)
    await vi.waitFor(() => expect(c.counts().ok).toBe(2))
    // Both tries of the rename refused, and the new file given up.
    await vi.waitFor(() => expect(refused).toBe(2))
    await vi.waitFor(() => expect(readdirSync(dir).filter((f) => f.endsWith('.part'))).toEqual([]))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await c.get(url(), 'player', 's', 'now')).toEqual(old)
    await c.flushed()
    // The old file stands, so its old validators and old stamp stay: not the new picture's.
    expect(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).kept[base]).toEqual(before)
    expect(c.counts().stopped).toBe(false)
    // Not asked again within 10 minutes; after them, asked with the old validators: the new picture.
    clock += FAILED_RETRY_MS - 1000
    await c.get(url(), 'player', 's', 'now')
    expect(hitsOf(path)).toBe(2)
    failing = false
    clock += 2000
    await c.get(url(), 'player', 's', 'now')
    await vi.waitFor(() => expect(c.counts().ok).toBe(3))
    expect(c.counts().notModified).toBe(0)
    await vi.waitFor(() => expect(c.get(url(), 'player', 's', 'now')).resolves.not.toEqual(old))
    await c.flushed()
    expect(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).kept[base]).toMatchObject({
      at: clock,
      etag: '"v2"'
    })
  })

  it('brings a stamp later than now back to now when it starts (a clock that was ahead)', async () => {
    const url = `${host.origin}/etag/face-f.png`
    const missing = `${host.origin}/missing/ahead.png`
    const c = cache()
    await c.init()
    await c.get(url, 'player', 's', 'now')
    await c.flushed()
    const base = fileName(url, 's').replace(/-s\.png$/, '')
    const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
    const ahead = clock + 365 * 24 * 60 * 60 * 1000
    saved.kept[base].at = ahead
    saved.misses = { [missing]: { at: ahead, kind: 'notFound' } }
    writeFileSync(join(dir, 'state.json'), JSON.stringify(saved))
    const again = cache()
    await again.init()
    await again.flushed()
    const fixed = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
    expect(fixed.kept[base].at).toBe(clock)
    expect(fixed.misses[missing].at).toBe(clock)
    // Each waits from now, not from the year ahead.
    clock += RECHECK_AFTER_MS + 1
    await again.get(url, 'player', 's', 'now')
    await vi.waitFor(() => expect(again.counts().notModified).toBe(1))
    clock += MISS_RETRY_MS
    await again.get(missing, 'team', 's', 'now')
    expect(hitsOf('/missing/ahead.png')).toBe(1)
  })

  it('keeps the old picture when the check fails, and does not check again at once', async () => {
    const url = (): string => `${host.origin}/etag/face-c.png`
    const path = '/etag/face-c.png'
    const c = cache()
    await c.init()
    const old = await c.get(url(), 'player', 's', 'now')
    host.etag.failing = true
    clock += RECHECK_AFTER_MS + 1
    expect(await c.get(url(), 'player', 's', 'now')).toEqual(old)
    await vi.waitFor(() => expect(c.counts().failed).toBe(1))
    expect(await c.get(url(), 'player', 's', 'now')).toEqual(old)
    expect(hitsOf(path)).toBe(2)
    expect(c.has(url(), 's')).toBe(true)
  })
})
