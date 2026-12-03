import type { LeagueId } from '@shared/leagues'
import type { PictureCounts, PictureRequest, PicturesState } from '@shared/pictures'
import type { StatsPictureAddress } from '@shared/stats/types'
import { PICTURE_IDS_MAX } from '@main/stats/pictureReads'
import type { ImageCache } from './cache'

/**
 * The pictures switch and what serves a picture (D57): the address read from the league's tables
 * through its worker (rule 3), then the cache. Every way a picture cannot be had ends in null, and
 * the screen draws its fallback.
 */

/** `metis.db`'s `app_settings` key: `on` or `off`; absent is on. One key for the whole app (D58). */
export const SETTING_PICTURES = 'pictures'

/** How long ids asked for together wait to be read in one worker request. */
const BATCH_MS = 15
/** How long the logo addresses after a refresh may take to read before the prefetch is skipped. */
export const LOGO_READ_TIMEOUT_MS = 5000

export interface PicturesDeps {
  /** The build has pictures (`PICTURES_IN_BUILD`). */
  inBuild: boolean
  getSetting: () => string | null
  setSetting: (value: string) => void
  cache: ImageCache
  /** Reads addresses through the league's worker, at most `PICTURE_IDS_MAX` ids at once. */
  addresses: (
    league: LeagueId,
    kind: 'team' | 'player',
    ids: string[]
  ) => Promise<StatsPictureAddress[]>
  /** The league's registry entry for pictures. */
  league: (league: LeagueId) => { mark: string | null; logosAfterRefresh: boolean }
  /** Tells the window the switch changed. */
  onState: (state: PicturesState) => void
  /** The pacer's shortest gap between two request starts, for the counts. */
  shortestGap?: () => number | null
  log?: (message: string, err?: unknown) => void
  setTimer?: (fn: () => void, ms: number) => unknown
}

export interface Pictures {
  state(): PicturesState
  set(on: boolean): PicturesState
  /** The picture's PNG bytes, or null and the fallback. */
  serve(request: PictureRequest): Promise<Buffer | null>
  /** A league's tables changed: its addresses are read again when next asked. */
  leagueChanged(league: LeagueId): void
  /**
   * After a refresh that wrote rows, while the refresh still holds the league's worker: a professional
   * league's logos not yet kept are queued, `read` reading every team's address through that worker.
   * It never opens a worker itself. The number queued.
   */
  logosAfterRefresh(league: LeagueId, read: () => Promise<StatsPictureAddress[]>): Promise<number>
  /** Removes every kept picture and remembered miss; the counts after. */
  clear(): Promise<PictureCounts>
  counts(): PictureCounts
}

interface Batch {
  ids: Set<string>
  waiters: Array<() => void>
}

export function createPictures(deps: PicturesDeps): Pictures {
  const log = deps.log ?? ((): void => undefined)
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  // An id's address once read, null when it has none: `league/kind/id`.
  const known = new Map<string, string | null>()
  const batches = new Map<string, Batch>()
  let served = 0
  let fallbacks = 0

  const on = (): boolean => deps.inBuild && deps.getSetting() !== 'off'
  const state = (): PicturesState => ({ on: on(), available: deps.inBuild })

  /** Reads one batch's ids in turns of at most PICTURE_IDS_MAX; only a turn that answered marks its ids. */
  const readBatch = async (
    league: LeagueId,
    kind: 'team' | 'player',
    ids: string[]
  ): Promise<void> => {
    for (let i = 0; i < ids.length; i += PICTURE_IDS_MAX) {
      const chunk = ids.slice(i, i + PICTURE_IDS_MAX)
      try {
        const rows = await deps.addresses(league, kind, chunk)
        for (const id of chunk) known.set(`${league}/${kind}/${id}`, null)
        for (const row of rows) known.set(`${league}/${kind}/${row.id}`, row.url)
      } catch (err) {
        log(`pictures: could not read the ${league} ${kind} addresses`, err)
      }
    }
  }

  /** The address for one id, read with the others asked for within `BATCH_MS`. */
  const address = (
    league: LeagueId,
    kind: 'team' | 'player',
    id: string
  ): Promise<string | null> => {
    const key = `${league}/${kind}/${id}`
    if (known.has(key)) return Promise.resolve(known.get(key) ?? null)
    const batchKey = `${league}/${kind}`
    let batch = batches.get(batchKey)
    if (!batch) {
      const fresh: Batch = { ids: new Set(), waiters: [] }
      batch = fresh
      batches.set(batchKey, fresh)
      setTimer(() => {
        batches.delete(batchKey)
        void readBatch(league, kind, [...fresh.ids]).finally(() =>
          fresh.waiters.forEach((w) => w())
        )
      }, BATCH_MS)
    }
    batch.ids.add(id)
    return new Promise((resolve) => {
      batch.waiters.push(() => resolve(known.get(key) ?? null))
    })
  }

  const logosAfterRefresh = async (
    league: LeagueId,
    read: () => Promise<StatsPictureAddress[]>
  ): Promise<number> => {
    if (!on() || !deps.league(league).logosAfterRefresh) return 0
    const started = Date.now()
    let rows: StatsPictureAddress[]
    try {
      rows = await new Promise<StatsPictureAddress[]>((resolve, reject) => {
        setTimer(
          () => reject(new Error(`no answer in ${LOGO_READ_TIMEOUT_MS / 1000} s`)),
          LOGO_READ_TIMEOUT_MS
        )
        read().then(resolve, reject)
      })
    } catch (err) {
      // Skipped: the logos come when first shown.
      log(`pictures: the ${league} logo addresses could not be read after a refresh; skipped`, err)
      return 0
    }
    const readMs = Date.now() - started
    let asked = 0
    for (const row of rows) {
      known.set(`${league}/team/${row.id}`, row.url)
      // Turned off while the addresses were read, or meanwhile: nothing more is queued.
      if (!on()) break
      if (deps.cache.has(row.url, 'm')) continue
      asked += 1
      // A page's size brings the row's with it, in one request.
      void deps.cache.get(row.url, 'team', 'm', 'later').catch(() => null)
    }
    log(
      `pictures: ${league} logos after a refresh: ${rows.length} teams, ${asked} to fetch, addresses read in ${readMs} ms`
    )
    return asked
  }

  const counts = (): PictureCounts => {
    const c = deps.cache.counts()
    return {
      requests: c.requests,
      ok: c.ok,
      notModified: c.notModified,
      notFound: c.notFound,
      refused: c.refused,
      redirected: c.redirected,
      broken: c.broken,
      failed: c.failed,
      notAllowed: c.notAllowed,
      bytesIn: c.bytesIn,
      shortestGapMs: deps.shortestGap?.() ?? null,
      served,
      fallbacks,
      cacheFiles: c.cacheFiles,
      cacheBytes: c.cacheBytes,
      capBytes: c.capBytes,
      evicted: c.evicted,
      heldUntil: c.heldUntil,
      stopped: c.stopped
    }
  }

  return {
    state,
    set(next) {
      if (deps.inBuild) deps.setSetting(next ? 'on' : 'off')
      if (!on()) deps.cache.clearPending()
      const s = state()
      deps.onState(s)
      return s
    },

    async serve(request) {
      const none = (): null => {
        fallbacks += 1
        return null
      }
      if (!on()) return none()
      const url =
        request.kind === 'league'
          ? deps.league(request.league).mark
          : await address(request.league, request.kind, request.id)
      // Turned off while the address was read: nothing is fetched.
      if (!url || !on()) return none()
      const bytes = await deps.cache.get(url, request.kind, request.size, 'now').catch((err) => {
        log('pictures: the cache failed', err)
        return null
      })
      if (!bytes || !on()) return none()
      served += 1
      return bytes
    },

    leagueChanged(league) {
      for (const key of [...known.keys()]) if (key.startsWith(`${league}/`)) known.delete(key)
    },

    logosAfterRefresh,

    async clear() {
      await deps.cache.clear()
      return counts()
    },

    counts
  }
}
