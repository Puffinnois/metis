import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PICTURE_SIZES, type PictureKind, type PictureSize } from '@shared/pictures'
import type { FetchOutcome, ImageFetcher, Validators } from './fetch'
import { PacerCleared, type Pacer, type Priority } from './pacer'

/**
 * The pictures kept on disk (D57): each address fetched once, resized to the sizes the app draws, and
 * kept as files in `images/` in the data folder, outside the stats files. Past the cap the pictures
 * used longest ago are removed. An address the host had no picture for is remembered and not asked
 * again for a week; a refusal holds every fetch for what the host asked, an hour at least. A kept
 * picture is asked for again, conditionally, the first time it is shown after 30 days.
 */

/**
 * The cap D57 leaves to the build, confirmed by the manager on 2026-12-03: at a row's size (6.5 KB a
 * picture as measured) it holds about 30,000 pictures, nearly every logo and headshot in the four
 * files; at a page's size as well about 5,000 (`image-disk-size.md`, "As built").
 */
export const IMAGE_CACHE_CAP_BYTES = 200 * 1024 * 1024

/** Below the cap by this share after an eviction, so it does not run on every new picture. */
const EVICT_TO = 0.9
/** How long an address with no picture (404, broken, a redirect, not allowed) is not asked again. */
export const MISS_RETRY_MS = 7 * 24 * 60 * 60 * 1000
/** How long a request that got no answer (offline, a timeout) is not tried again. */
export const FAILED_RETRY_MS = 10 * 60 * 1000
/** A refusal holds every fetch for the host's `Retry-After`, kept between these. */
export const HOLD_MIN_MS = 60 * 60 * 1000
export const HOLD_MAX_MS = 24 * 60 * 60 * 1000
/** A kept picture older than this is asked for again, conditionally, when next shown. */
export const RECHECK_AFTER_MS = 30 * 24 * 60 * 60 * 1000
/** How long a failed rename waits before its one retry (a scanner may hold a new file a moment). */
export const RENAME_RETRY_MS = 100
/** How long the state file's writes wait to be gathered into one. */
const SAVE_DELAY_MS = 1000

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
  /** False when nothing may be fetched (pictures off): checked before queuing and before sending. */
  fetching?: () => boolean
  /** Renames a written file into place; tests make it fail. */
  renameFile?: (from: string, to: string) => Promise<void>
  now?: () => number
  log?: (message: string, err?: unknown) => void
}

export interface CacheCounts {
  requests: number
  ok: number
  notModified: number
  notFound: number
  refused: number
  redirected: number
  broken: number
  failed: number
  notAllowed: number
  bytesIn: number
  cacheFiles: number
  cacheBytes: number
  capBytes: number
  evicted: number
  heldUntil: string | null
  stopped: boolean
}

export interface ImageCache {
  /** Reads the folder and the state kept; call once before `get`. Never throws. */
  init(): Promise<void>
  /** The picture at that size, fetched first if need be; null for any reason it cannot be had. */
  get(url: string, kind: PictureKind, size: PictureSize, priority: Priority): Promise<Buffer | null>
  /** True when the picture at that size is on disk. */
  has(url: string, size: PictureSize): boolean
  /** Drops the fetches waiting (pictures turned off). */
  clearPending(): void
  /** Removes every kept picture and every remembered miss; a refusal's hold stays. */
  clear(): Promise<void>
  /** Resolves once the state is on disk. */
  flushed(): Promise<void>
  counts(): CacheCounts
}

interface Entry {
  bytes: number
  used: number
}

type MissKind = 'notFound' | 'broken' | 'redirected' | 'notAllowed' | 'failed'

interface Miss {
  at: number
  kind: MissKind
}

/** When a picture was last fetched or confirmed, and the validators to ask with. */
interface Kept extends Validators {
  at: number
}

/** The state file: the hold, the misses that last a week, and each kept picture's validators. */
interface SavedState {
  heldUntil?: number
  misses?: Record<string, Miss>
  kept?: Record<string, Kept>
}

const STATE_FILE = 'state.json'
const SIZES = Object.keys(PICTURE_SIZES) as PictureSize[]

/** A picture's files are named by its address's hash and the size. */
export function baseName(url: string): string {
  return createHash('sha1').update(url).digest('hex').slice(0, 24)
}

export function fileName(url: string, size: PictureSize): string {
  return `${baseName(url)}-${size}.png`
}

/** One request for an address in flight, whatever sizes are asked of it. */
interface Flight {
  /** The sizes to make from the answer; open to more until the answer is in. */
  sizes: Set<PictureSize>
  /** No size can join any more: the answer is being resized. */
  closed: boolean
  done: Promise<void>
}

export function createImageCache(options: ImageCacheOptions): ImageCache {
  const now = options.now ?? Date.now
  const cap = options.capBytes ?? IMAGE_CACHE_CAP_BYTES
  const log = options.log ?? ((): void => undefined)
  const fetching = options.fetching ?? ((): boolean => true)
  const renameFile = options.renameFile ?? rename
  const entries = new Map<string, Entry>()
  const misses = new Map<string, Miss>()
  const kept = new Map<string, Kept>()
  const flights = new Map<string, Flight>()
  // A recheck that got no answer waits like a failed fetch, in memory only.
  const recheckFailed = new Map<string, number>()
  let total = 0
  let heldUntil = 0
  let stopped = false
  // Bumped by `clear`: a fetch that started before it keeps nothing.
  let generation = 0
  let tempSeq = 0
  const counts = {
    requests: 0,
    ok: 0,
    notModified: 0,
    notFound: 0,
    refused: 0,
    redirected: 0,
    broken: 0,
    failed: 0,
    notAllowed: 0,
    bytesIn: 0
  }
  let evicted = 0

  /** Stops every fetch for the session: the folder cannot be written. Said once. */
  const stop = (why: string, err?: unknown): void => {
    if (stopped) return
    stopped = true
    options.pacer.clear()
    log(`pictures: ${why}; no more pictures are fetched this session`, err)
  }

  // The state is written whole, to a temporary name and renamed over, a second after the last change.
  let saveTimer: NodeJS.Timeout | null = null
  let saving: Promise<void> = Promise.resolve()
  const writeState = (): Promise<void> => {
    saveTimer = null
    const state: SavedState = {
      heldUntil: heldUntil > now() ? heldUntil : undefined,
      misses: Object.fromEntries([...misses].filter(([, m]) => m.kind !== 'failed')),
      kept: Object.fromEntries(
        [...kept].filter(([base]) => SIZES.some((s) => entries.has(`${base}-${s}.png`)))
      )
    }
    const path = join(options.dir, STATE_FILE)
    const temp = `${path}.${++tempSeq}.part`
    saving = saving
      .then(() => writeFile(temp, JSON.stringify(state)))
      .then(() => rename(temp, path))
      .catch(() => rm(temp, { force: true }).catch(() => undefined))
    return saving
  }
  const save = (): void => {
    if (stopped || saveTimer) return
    saveTimer = setTimeout(() => void writeState(), SAVE_DELAY_MS)
    saveTimer.unref?.()
  }

  const missActive = (url: string): boolean => {
    const miss = misses.get(url)
    if (!miss) return false
    const wait = miss.kind === 'failed' ? FAILED_RETRY_MS : MISS_RETRY_MS
    if (now() - miss.at < wait) return true
    misses.delete(url)
    return false
  }

  const mayFetch = (): boolean => !stopped && now() >= heldUntil && fetching()

  /** Counts a file now on disk, replacing what was counted under its name. */
  const register = (name: string, bytes: number): void => {
    const was = entries.get(name)
    if (was) total -= was.bytes
    entries.set(name, { bytes, used: now() })
    total += bytes
  }

  /** Forgets a file, subtracting only what is still counted for it. */
  const forget = (name: string, entry: Entry): boolean => {
    if (entries.get(name) !== entry) return false
    entries.delete(name)
    total -= entry.bytes
    return true
  }

  const evict = async (keep: Set<string>): Promise<void> => {
    if (total <= cap) return
    const oldest = [...entries]
      .filter(([name]) => !keep.has(name))
      .sort((a, b) => a[1].used - b[1].used)
    for (const [name, entry] of oldest) {
      if (total <= cap * EVICT_TO) break
      // Removed meanwhile by another eviction or a failed read: not subtracted twice.
      if (!forget(name, entry)) continue
      evicted += 1
      await rm(join(options.dir, name), { force: true }).catch(() => undefined)
    }
  }

  /**
   * Writes one size under a name of its own and renames it into place, trying the rename once more
   * after a moment. `written` when it landed; `existing` when it did not but the file was already
   * there, which stands as the kept one (on Windows a file open for reading cannot be renamed over);
   * false when nothing could be kept, which stops fetching: the folder cannot be written.
   */
  const writeKept = async (
    name: string,
    bytes: Buffer
  ): Promise<'written' | 'existing' | false> => {
    const path = join(options.dir, name)
    const temp = `${path}.${++tempSeq}.part`
    try {
      await writeFile(temp, bytes)
    } catch (err) {
      await rm(temp, { force: true }).catch(() => undefined)
      stop('the pictures folder cannot be written', err)
      return false
    }
    let failure: unknown = null
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await renameFile(temp, path)
        register(name, bytes.length)
        return 'written'
      } catch (err) {
        failure = err
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_MS))
      }
    }
    await rm(temp, { force: true }).catch(() => undefined)
    const there = await stat(path).catch(() => null)
    if (there) {
      register(name, there.size)
      return 'existing'
    }
    stop('the pictures folder cannot be written', failure)
    return false
  }

  /** Counts what a request came to; true when one was sent. */
  const record = (url: string, outcome: FetchOutcome): void => {
    if (outcome.kind === 'notAllowed') {
      // Never sent: not a request, but not asked again for a week either.
      counts.notAllowed += 1
      misses.set(url, { at: now(), kind: 'notAllowed' })
      save()
      return
    }
    counts.requests += 1
    counts[outcome.kind] += 1
    if (outcome.kind === 'ok') {
      counts.bytesIn += outcome.bytes.length
      return
    }
    if (outcome.kind === 'notModified') return
    if (outcome.kind === 'refused') {
      // The host's own wait when it gave one, an hour at least and a day at most; the address
      // refused is tried again after it like any other, so it is not put on the week's list.
      const wait = Math.min(HOLD_MAX_MS, Math.max(HOLD_MIN_MS, outcome.retryAfterMs ?? 0))
      heldUntil = Math.max(heldUntil, now() + wait)
      options.pacer.clear()
      log(
        `pictures: the image host refused (HTTP ${outcome.status}); fetching held until ${new Date(heldUntil).toISOString()}`
      )
      save()
      return
    }
    misses.set(url, { at: now(), kind: outcome.kind })
    if (outcome.kind !== 'failed') save()
  }

  /** Sends one request through the pacer, unless fetching stopped while it waited. */
  const send = async (
    url: string,
    priority: Priority,
    validators?: Validators
  ): Promise<FetchOutcome | null> => {
    try {
      return await options.pacer.run(
        () => (mayFetch() ? options.fetcher(url, validators) : Promise.resolve(null)),
        priority
      )
    } catch (err) {
      if (err instanceof PacerCleared) return null
      throw err
    }
  }

  /**
   * Writes the sizes made from an answer, the ones already kept left alone unless `replace`. `kept`
   * when the picture is on disk; `stale` when a replacement did not land over a file kept before,
   * which then keeps its old record and waits like a failed check; false when nothing was kept.
   */
  const keep = async (
    url: string,
    outcome: Extract<FetchOutcome, { kind: 'ok' }>,
    kind: PictureKind,
    sizes: PictureSize[],
    replace: boolean,
    gen: number
  ): Promise<'kept' | 'stale' | false> => {
    const base = baseName(url)
    const todo = replace ? sizes : sizes.filter((s) => !entries.has(`${base}-${s}.png`))
    if (todo.length === 0) return 'kept'
    const resized = options.resize(outcome.bytes, kind, todo)
    if (!resized || todo.some((s) => !resized[s])) {
      // Answered as an image but not one: the request counts as broken, not as a picture.
      counts.ok -= 1
      counts.broken += 1
      if (!replace) {
        misses.set(url, { at: now(), kind: 'broken' })
        save()
      }
      return false
    }
    // Cleared while it was fetched: nothing of it is kept.
    if (gen !== generation || stopped) return false
    const written = new Set<string>()
    let landed = true
    for (const size of todo) {
      const name = `${base}-${size}.png`
      const result = await writeKept(name, resized[size] as Buffer)
      if (!result) return false
      if (result === 'existing') landed = false
      written.add(name)
    }
    if (replace && !landed) {
      // The old picture still stands: its old validators stay, so the next check fetches the new one.
      recheckFailed.set(url, now())
      await evict(written)
      return 'stale'
    }
    if (replace || !kept.has(base)) {
      kept.set(base, { at: now(), etag: outcome.etag, lastModified: outcome.lastModified })
    }
    save()
    await evict(written)
    return 'kept'
  }

  /** Starts the one request for an address, open to the sizes asked until its answer is in. */
  const fly = (
    url: string,
    kind: PictureKind,
    sizes: PictureSize[],
    priority: Priority
  ): Flight => {
    const gen = generation
    const flight: Flight = { sizes: new Set(sizes), closed: false, done: Promise.resolve() }
    flight.done = (async () => {
      const outcome = await send(url, priority)
      flight.closed = true
      if (!outcome) return
      record(url, outcome)
      if (outcome.kind !== 'ok') return
      await keep(url, outcome, kind, [...flight.sizes], false, gen)
    })()
      .catch((err) => log('pictures: a fetch failed', err))
      .finally(() => {
        if (flights.get(url) === flight) flights.delete(url)
      })
    flights.set(url, flight)
    return flight
  }

  /**
   * Asks again for a kept picture past its 30 days, with the validators the host sent: a 304 restarts
   * its 30 days; a new picture replaces every size kept; anything else leaves the kept one standing.
   */
  const recheck = (url: string, kind: PictureKind): void => {
    const base = baseName(url)
    const info = kept.get(base)
    if (info && now() - info.at < RECHECK_AFTER_MS) return
    if (flights.has(url) || !mayFetch()) return
    const failedAt = recheckFailed.get(url)
    if (failedAt !== undefined && now() - failedAt < FAILED_RETRY_MS) return
    const gen = generation
    const flight: Flight = { sizes: new Set(), closed: true, done: Promise.resolve() }
    flight.done = (async () => {
      const validators = info ? { etag: info.etag, lastModified: info.lastModified } : undefined
      const outcome = await send(url, 'later', validators)
      if (!outcome) return
      if (outcome.kind === 'notAllowed') {
        counts.notAllowed += 1
        return
      }
      if (outcome.kind === 'refused') {
        record(url, outcome)
        return
      }
      counts.requests += 1
      counts[outcome.kind] += 1
      if (outcome.kind === 'failed') {
        recheckFailed.set(url, now())
        return
      }
      if (outcome.kind === 'ok') {
        counts.bytesIn += outcome.bytes.length
        const sizes = SIZES.filter((s) => entries.has(`${base}-${s}.png`))
        if (await keep(url, outcome, kind, sizes, true, gen)) return
      }
      // A 304, or an answer that is no better than what is kept: the kept picture stands 30 days more.
      if (gen === generation && SIZES.some((s) => entries.has(`${base}-${s}.png`))) {
        kept.set(base, { ...(info ?? {}), at: now() })
        save()
      }
    })()
      .catch((err) => log('pictures: a recheck failed', err))
      .finally(() => {
        if (flights.get(url) === flight) flights.delete(url)
      })
    flights.set(url, flight)
  }

  const read = async (name: string): Promise<Buffer | null> => {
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
      forget(name, entry)
      return null
    }
  }

  return {
    async init() {
      try {
        await mkdir(options.dir, { recursive: true })
        for (const name of await readdir(options.dir)) {
          const path = join(options.dir, name)
          if (name.endsWith('.part') || name === 'misses.json') {
            await rm(path, { force: true }).catch(() => undefined)
            continue
          }
          if (!/^[0-9a-f]{24}-[sml]\.png$/.test(name)) continue
          const s = await stat(path).catch(() => null)
          if (!s) continue
          entries.set(name, { bytes: s.size, used: s.mtimeMs })
          total += s.size
        }
      } catch (err) {
        stop('the pictures folder cannot be read', err)
        return
      }
      let changed = false
      try {
        const saved = JSON.parse(
          await readFile(join(options.dir, STATE_FILE), 'utf8')
        ) as SavedState
        if (typeof saved.heldUntil === 'number' && saved.heldUntil > now()) {
          heldUntil = Math.min(saved.heldUntil, now() + HOLD_MAX_MS)
        }
        // A stamp later than now (a clock that was ahead) is brought back to now, and written back,
        // so nothing waits for the clock to catch up.
        for (const [url, miss] of Object.entries(saved.misses ?? {})) {
          if (miss.at > now()) changed = true
          misses.set(url, miss.at > now() ? { ...miss, at: now() } : miss)
        }
        for (const [base, info] of Object.entries(saved.kept ?? {})) {
          if (info.at > now()) changed = true
          kept.set(base, info.at > now() ? { ...info, at: now() } : info)
        }
      } catch {
        // None yet, or unreadable: every address is tried again.
      }
      // A kept picture with no record (the state file lost or unreadable) starts its 30 days now, so
      // losing the state never asks for every picture again at once.
      for (const name of entries.keys()) {
        const base = name.slice(0, 24)
        if (!kept.has(base)) {
          kept.set(base, { at: now() })
          changed = true
        }
      }
      // Expired misses are dropped, and the state written back without them.
      const before = misses.size
      for (const url of [...misses.keys()]) missActive(url)
      if (changed || misses.size !== before) await writeState()
      await evict(new Set())
    },

    has: (url, size) => entries.has(fileName(url, size)),

    async get(url, kind, size, priority) {
      const name = fileName(url, size)
      const got = await read(name)
      if (got) {
        recheck(url, kind)
        return got
      }
      // A size that joined an answer too late is asked for once more.
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!mayFetch() || missActive(url)) return null
        let flight = flights.get(url)
        if (flight && !flight.closed) {
          flight.sizes.add(size)
        } else if (!flight) {
          // The row's size is made with any other, since a row is where most pictures are first seen.
          flight = fly(url, kind, [...new Set<PictureSize>([size, 's'])], priority)
        }
        await flight.done
        const after = await read(name)
        if (after) return after
        if (!flight.closed || flight.sizes.has(size)) return null
      }
      return null
    },

    clearPending: () => options.pacer.clear(),

    async clear() {
      generation += 1
      options.pacer.clear()
      const names = [...entries.keys()]
      entries.clear()
      total = 0
      kept.clear()
      misses.clear()
      recheckFailed.clear()
      for (const name of names)
        await rm(join(options.dir, name), { force: true }).catch(() => undefined)
      if (saveTimer) clearTimeout(saveTimer)
      await writeState()
    },

    flushed() {
      if (saveTimer) {
        clearTimeout(saveTimer)
        return writeState()
      }
      return saving
    },

    counts: () => ({
      ...counts,
      cacheFiles: entries.size,
      cacheBytes: total,
      capBytes: cap,
      evicted,
      heldUntil: now() < heldUntil ? new Date(heldUntil).toISOString() : null,
      stopped
    })
  }
}
