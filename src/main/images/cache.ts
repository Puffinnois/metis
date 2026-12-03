import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PICTURE_SIZES, type PictureKind, type PictureSize } from '@shared/pictures'
import type { FetchOutcome, ImageFetcher } from './fetch'
import { PacerCleared, type Pacer, type Priority } from './pacer'

/**
 * The pictures kept on disk (D57): each address fetched once, resized to the sizes the app draws, and
 * kept as files in `images/` in the data folder, outside the stats files. Past the cap the pictures
 * used longest ago are removed. An address the host had no picture for is remembered, so it is not
 * asked again for a week; a refusal holds every fetch for an hour.
 */

/**
 * The cap D57 leaves to the build, proposed by T1903: at a row's size (6.5 KB a picture as measured)
 * it holds about 30,000 pictures, nearly every logo and headshot in the four files; at a page's size as
 * well about 5,000 (`image-disk-size.md`, "As built").
 */
export const IMAGE_CACHE_CAP_BYTES = 200 * 1024 * 1024

/** Below the cap by this share after an eviction, so it does not run on every new picture. */
const EVICT_TO = 0.9
/** How long an address with no picture is not asked again. */
export const MISS_RETRY_MS = 7 * 24 * 60 * 60 * 1000
/** How long a request that got no answer (offline, a timeout) is not tried again. */
export const FAILED_RETRY_MS = 10 * 60 * 1000
/** How long every fetch is held after the host refuses one. */
export const REFUSED_HOLD_MS = 60 * 60 * 1000

/** Resizes one image to the sizes asked: PNG bytes by size, or null when it is not a usable image. */
export type Resizer = (
  bytes: Buffer,
  kind: PictureKind,
  sizes: PictureSize[]
) => Partial<Record<PictureSize, Buffer>> | null

export interface ImageCacheOptions {
  dir: string
  capBytes?: number
  fetcher: ImageFetcher
  resize: Resizer
  pacer: Pacer
  now?: () => number
  log?: (message: string) => void
}

export interface CacheCounts {
  requests: number
  ok: number
  notFound: number
  refused: number
  broken: number
  failed: number
  bytesIn: number
  cacheFiles: number
  cacheBytes: number
  capBytes: number
  evicted: number
  heldUntil: string | null
}

export interface ImageCache {
  /** Reads the folder and the remembered misses; call once before `get`. */
  init(): Promise<void>
  /** The picture at that size, fetched first if need be; null for any reason it cannot be had. */
  get(url: string, kind: PictureKind, size: PictureSize, priority: Priority): Promise<Buffer | null>
  /** True when the picture at that size is on disk. */
  has(url: string, size: PictureSize): boolean
  /** Drops the fetches waiting (pictures turned off). */
  clearPending(): void
  /** Resolves once the misses written so far are on disk. */
  flushed(): Promise<void>
  counts(): CacheCounts
}

interface Entry {
  bytes: number
  used: number
}

interface Miss {
  at: number
  kind: 'notFound' | 'refused' | 'broken' | 'failed'
}

const MISSES_FILE = 'misses.json'

export function fileName(url: string, size: PictureSize): string {
  return `${createHash('sha1').update(url).digest('hex').slice(0, 24)}-${size}.png`
}

export function createImageCache(options: ImageCacheOptions): ImageCache {
  const now = options.now ?? Date.now
  const cap = options.capBytes ?? IMAGE_CACHE_CAP_BYTES
  const log = options.log ?? ((): void => undefined)
  const entries = new Map<string, Entry>()
  const misses = new Map<string, Miss>()
  const inFlight = new Map<string, Promise<boolean>>()
  let total = 0
  let heldUntil = 0
  let saving: Promise<void> = Promise.resolve()
  const counts = { requests: 0, ok: 0, notFound: 0, refused: 0, broken: 0, failed: 0, bytesIn: 0 }
  let evicted = 0

  // Misses are few (a player with no photo is not asked for: they have no address), so each is
  // written as it happens, one write after another.
  const saveMisses = (): void => {
    // Only what lasts past this session: an address with no picture, a broken one, a refusal.
    const kept = Object.fromEntries([...misses].filter(([, m]) => m.kind !== 'failed'))
    saving = saving
      .then(() => writeFile(join(options.dir, MISSES_FILE), JSON.stringify(kept)))
      .catch(() => undefined)
  }

  const missActive = (url: string): boolean => {
    const miss = misses.get(url)
    if (!miss) return false
    const wait = miss.kind === 'failed' ? FAILED_RETRY_MS : MISS_RETRY_MS
    if (now() - miss.at < wait) return true
    misses.delete(url)
    return false
  }

  const evict = async (keep: Set<string>): Promise<void> => {
    if (total <= cap) return
    const oldest = [...entries]
      .filter(([name]) => !keep.has(name))
      .sort((a, b) => a[1].used - b[1].used)
    for (const [name, entry] of oldest) {
      if (total <= cap * EVICT_TO) break
      entries.delete(name)
      total -= entry.bytes
      evicted += 1
      await rm(join(options.dir, name), { force: true }).catch(() => undefined)
    }
  }

  const record = (url: string, outcome: FetchOutcome): void => {
    counts.requests += 1
    counts[outcome.kind] += 1
    if (outcome.kind === 'ok') {
      counts.bytesIn += outcome.bytes.length
      return
    }
    if (outcome.kind === 'refused') {
      heldUntil = now() + REFUSED_HOLD_MS
      log(`pictures: the image host refused (HTTP ${outcome.status}); fetching held for an hour`)
    }
    misses.set(url, { at: now(), kind: outcome.kind })
    saveMisses()
  }

  /** Fetches the address and writes the sizes asked; true when the picture is now on disk. */
  const fetchAndKeep = async (
    url: string,
    kind: PictureKind,
    sizes: PictureSize[],
    priority: Priority
  ): Promise<boolean> => {
    let outcome: FetchOutcome
    try {
      outcome = await options.pacer
        .run(() => {
          // Held while it waited: the host refused another request meanwhile.
          if (now() < heldUntil) return Promise.resolve(null)
          return options.fetcher(url)
        }, priority)
        .then((o) => o ?? ({ kind: 'failed', reason: 'held' } as const))
    } catch (err) {
      if (err instanceof PacerCleared) return false
      throw err
    }
    if (outcome.kind === 'failed' && outcome.reason === 'held') return false
    record(url, outcome)
    if (outcome.kind !== 'ok') return false
    const resized = options.resize(outcome.bytes, kind, sizes)
    if (!resized || sizes.some((s) => !resized[s])) {
      // Answered as an image but not one: the request counts as broken, not as a picture.
      counts.ok -= 1
      counts.broken += 1
      misses.set(url, { at: now(), kind: 'broken' })
      saveMisses()
      return false
    }
    const written = new Set<string>()
    for (const size of sizes) {
      const bytes = resized[size] as Buffer
      const name = fileName(url, size)
      const path = join(options.dir, name)
      await writeFile(`${path}.part`, bytes)
      await rename(`${path}.part`, path)
      const was = entries.get(name)
      if (was) total -= was.bytes
      entries.set(name, { bytes: bytes.length, used: now() })
      total += bytes.length
      written.add(name)
    }
    await evict(written)
    return true
  }

  return {
    async init() {
      await mkdir(options.dir, { recursive: true })
      for (const name of await readdir(options.dir)) {
        const path = join(options.dir, name)
        if (name.endsWith('.part')) {
          await rm(path, { force: true }).catch(() => undefined)
          continue
        }
        if (!/^[0-9a-f]{24}-[sml]\.png$/.test(name)) continue
        const s = await stat(path).catch(() => null)
        if (!s) continue
        entries.set(name, { bytes: s.size, used: s.mtimeMs })
        total += s.size
      }
      try {
        const saved = JSON.parse(await readFile(join(options.dir, MISSES_FILE), 'utf8')) as Record<
          string,
          Miss
        >
        for (const [url, miss] of Object.entries(saved)) misses.set(url, miss)
      } catch {
        // None yet, or unreadable: every address is tried again.
      }
      await evict(new Set())
    },

    has: (url, size) => entries.has(fileName(url, size)),

    async get(url, kind, size, priority) {
      const name = fileName(url, size)
      const read = async (): Promise<Buffer | null> => {
        const entry = entries.get(name)
        if (!entry) return null
        try {
          const bytes = await readFile(join(options.dir, name))
          entry.used = now()
          // The time used survives a relaunch through the file's own time, for the eviction order.
          const t = new Date(entry.used)
          void utimes(join(options.dir, name), t, t).catch(() => undefined)
          return bytes
        } catch {
          // Deleted under us: forget it and fetch again next time.
          entries.delete(name)
          total -= entry.bytes
          return null
        }
      }
      const kept = await read()
      if (kept) return kept
      if (missActive(url) || now() < heldUntil) return null
      // The row's size is made with any other, since a row is where most pictures are first seen.
      const sizes = [...new Set<PictureSize>([size, 's'])].sort(
        (a, b) => PICTURE_SIZES[a] - PICTURE_SIZES[b]
      )
      const key = `${url} ${sizes.join('')}`
      let pending = inFlight.get(key)
      if (!pending) {
        pending = fetchAndKeep(url, kind, sizes, priority).finally(() => inFlight.delete(key))
        inFlight.set(key, pending)
      }
      return (await pending) ? read() : null
    },

    clearPending: () => options.pacer.clear(),

    flushed: () => saving,

    counts: () => ({
      ...counts,
      cacheFiles: entries.size,
      cacheBytes: total,
      capBytes: cap,
      evicted,
      heldUntil: now() < heldUntil ? new Date(heldUntil).toISOString() : null
    })
  }
}
