import type { LeagueId } from '@shared/leagues'
import type { PictureCounts, PictureRequest, PicturesState } from '@shared/pictures'
import type { StatsPictureAddress } from '@shared/stats/types'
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
/** How long after a league's tables change its logos are checked, so a refresh's steps settle. */
export const LOGOS_AFTER_MS = 30_000

export interface PicturesDeps {
  /** The build has pictures (`PICTURES_IN_BUILD`). */
  inBuild: boolean
  getSetting: () => string | null
  setSetting: (value: string) => void
  cache: ImageCache
  /** Reads addresses through the league's worker. */
  addresses: (
    league: LeagueId,
    kind: 'team' | 'player',
    ids: string[] | null
  ) => Promise<StatsPictureAddress[]>
  /** The league's registry entry for pictures. */
  league: (league: LeagueId) => { mark: string | null; logosAfterRefresh: boolean }
  /** Tells the window the switch changed. */
  onState: (state: PicturesState) => void
  /** The pacer's shortest gap between two request starts, for the counts. */
  shortestGap?: () => number | null
  log?: (message: string, err?: unknown) => void
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
}

export interface Pictures {
  state(): PicturesState
  set(on: boolean): PicturesState
  /** The picture's PNG bytes, or null and the fallback. */
  serve(request: PictureRequest): Promise<Buffer | null>
  /** A league's tables changed: its addresses are read again, and a professional league's logos checked. */
  leagueChanged(league: LeagueId): void
  /** Fetches the logos of every team of the league's latest season not yet kept; the number asked. */
  prefetchLogos(league: LeagueId): Promise<number>
  counts(): PictureCounts
}

interface Batch {
  ids: Set<string>
  waiters: Array<() => void>
}

export function createPictures(deps: PicturesDeps): Pictures {
  const log = deps.log ?? ((): void => undefined)
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = deps.clearTimer ?? ((t) => clearTimeout(t as NodeJS.Timeout))
  // An id's address once read, null when it has none: `league/kind/id`.
  const known = new Map<string, string | null>()
  const batches = new Map<string, Batch>()
  const logoTimers = new Map<LeagueId, unknown>()
  let served = 0
  let fallbacks = 0

  const on = (): boolean => deps.inBuild && deps.getSetting() !== 'off'
  const state = (): PicturesState => ({ on: on(), available: deps.inBuild })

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
        const ids = [...fresh.ids]
        deps
          .addresses(league, kind, ids)
          .then((rows) => {
            for (const id of ids) known.set(`${league}/${kind}/${id}`, null)
            for (const row of rows) known.set(`${league}/${kind}/${row.id}`, row.url)
          })
          .catch((err) => log(`pictures: could not read the ${league} ${kind} addresses`, err))
          .finally(() => fresh.waiters.forEach((w) => w()))
      }, BATCH_MS)
    }
    batch.ids.add(id)
    return new Promise((resolve) => {
      batch.waiters.push(() => resolve(known.get(key) ?? null))
    })
  }

  const prefetchLogos = async (league: LeagueId): Promise<number> => {
    if (!on()) return 0
    const rows = await deps.addresses(league, 'team', null)
    let asked = 0
    for (const row of rows) {
      known.set(`${league}/team/${row.id}`, row.url)
      if (deps.cache.has(row.url, 'm')) continue
      asked += 1
      // A page's size brings the row's with it, in one request.
      void deps.cache.get(row.url, 'team', 'm', 'later').catch(() => null)
    }
    log(`pictures: ${league} logos after a refresh: ${rows.length} teams, ${asked} to fetch`)
    return asked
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
      if (!url) return none()
      const bytes = await deps.cache.get(url, request.kind, request.size, 'now').catch((err) => {
        log('pictures: the cache failed', err)
        return null
      })
      if (!bytes) return none()
      served += 1
      return bytes
    },

    leagueChanged(league) {
      for (const key of [...known.keys()]) if (key.startsWith(`${league}/`)) known.delete(key)
      if (!deps.league(league).logosAfterRefresh || !on()) return
      const was = logoTimers.get(league)
      if (was !== undefined) clearTimer(was)
      logoTimers.set(
        league,
        setTimer(() => {
          logoTimers.delete(league)
          prefetchLogos(league).catch((err) => log(`pictures: the ${league} logos failed`, err))
        }, LOGOS_AFTER_MS)
      )
    },

    prefetchLogos,

    counts() {
      const c = deps.cache.counts()
      return {
        requests: c.requests,
        ok: c.ok,
        notFound: c.notFound,
        refused: c.refused,
        broken: c.broken,
        failed: c.failed,
        bytesIn: c.bytesIn,
        shortestGapMs: deps.shortestGap?.() ?? null,
        served,
        fallbacks,
        cacheFiles: c.cacheFiles,
        cacheBytes: c.cacheBytes,
        capBytes: c.capBytes,
        evicted: c.evicted,
        heldUntil: c.heldUntil
      }
    }
  }
}
