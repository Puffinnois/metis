import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/format'
import { keepValue, noteBuilt, onForgetKept, peekKept, readKept } from '@/lib/stats/kept'
import { readQuery } from '@/lib/stats/useStats'
import type { Favourite } from '@shared/favourites'
import type { LeagueId } from '@shared/leagues'
import type {
  GameType,
  StatsGame,
  StatsGameListing,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import {
  counts,
  favouriteDays,
  gameLines,
  OUT_METRICS,
  sectionQueries,
  teamGameOn,
  topScorerQuery,
  type GameLine
} from './favouritesPage'

/**
 * One league's section of the Favourites page, read on its own (D50): its status, latest season,
 * schedule and catalogue, then the favourite players' and teams' games of that season by game. Every
 * read names the league (the API takes it first), so reading another league's section never switches
 * the app's league or touches its screens' state; the main process opens that league's worker for the
 * read and closes it once idle (D22's addition). A slow or failed league never blocks another: each
 * section has its own loading and error. Nothing refreshes on its own (D31); a league's refresh read
 * again only when the app tells it changed.
 */
export interface SectionData {
  league: LeagueId
  status: 'loading' | 'error' | 'ready'
  error: string | null
  season: StatsSeason | null
  through: string | null
  games: StatsGame[]
  byGame: Map<string, StatsGame>
  players: Map<string, GameLine[]>
  teams: Map<string, GameLine[]>
  /** The days its favourites had a game, in order. */
  days: string[]
  /** The metrics the league has, for a blank cell's reason. */
  known: Set<string>
  /** How long the section's reads took, for the measurement. */
  ms: number | null
  /** The latest season the league holds: a section of another season is over. */
  latest: number | null
  /** The league's tables' build time as the section's own status read gave it. */
  builtAt: string | null
  /** The data version the screen gave when the read started. */
  asked: number | string | null
}

const empty = (league: LeagueId): SectionData => ({
  league,
  status: 'loading',
  error: null,
  season: null,
  through: null,
  games: [],
  byGame: new Map(),
  players: new Map(),
  teams: new Map(),
  days: [],
  known: new Set(),
  ms: null,
  latest: null,
  builtAt: null,
  asked: null
})

const merge = (results: StatsResult[]): StatsResult | null =>
  results.length
    ? {
        ...results[0],
        rows: results.flatMap((r) => r.rows),
        total: results.reduce((t, r) => t + r.total, 0)
      }
    : null

/**
 * Sections read with `keep` are kept in the screens' one store (kept.ts), by their ids and season under
 * the league's build time, so a screen opened again shows what was read at once and reads nothing (D58:
 * what was read is kept for the way back); a new build time drops them with the rest. A kept section is read again when the screen's data version is new to it: neither the build time
 * its own status read gave, nor the version the screen gave when it was read. So a league switch,
 * whose screen still gives the old league's version for a moment, reads once, not twice. A failed
 * read is tried again when the version changes (a refresh). Whether to read is judged again after
 * every answer, so versions that changed while a read was under way are not missed.
 */
/**
 * The last section each kept row showed, by its league, ids and season: a handful, so a few at most.
 * Not the store: the store drops a league's answers at a rebuild, and this stands in until the new
 * section is read.
 */
const lastShown = new Map<string, SectionData>()
const LAST_SHOWN = 16

function showLast(base: string, data: SectionData): void {
  lastShown.delete(base)
  lastShown.set(base, data)
  while (lastShown.size > LAST_SHOWN) lastShown.delete(lastShown.keys().next().value!)
}

// Forgotten with the store, for tests.
onForgetKept(() => lastShown.clear())

export function useFavouritesSection(
  league: LeagueId,
  favourites: readonly Favourite[],
  enabled: boolean,
  version: number | string | null,
  /** The season to read; the latest where omitted or not held (the Favourites page reads the latest). */
  seasonWanted?: number,
  /** Keep the answer for the next time the same section is asked for (the home's row). */
  keep = false
): SectionData {
  const [held, setHeld] = useState<{ key: string; data: SectionData } | null>(null)
  const players = useMemo(
    () => favourites.filter((f) => f.kind === 'player').map((f) => f.id),
    [favourites]
  )
  const teams = useMemo(
    () => favourites.filter((f) => f.kind === 'team').map((f) => f.id),
    [favourites]
  )
  const base = `${league}|${players.join(',')}|${teams.join(',')}|${seasonWanted ?? ''}`
  const key = keep ? base : `${base}|${version}`
  let current = held && held.key === key ? held.data : undefined
  if (current === undefined && keep) {
    // A kept section is taken at once and held here, so what is on screen never hangs on the store
    // (T1909). The last one shown stands in for a section the store dropped at a rebuild: a row
    // mounted while a refresh's read is under way shows the old section until the new one is in.
    // Never for a league with no build time: its data may have been deleted.
    const kept =
      peekKept<SectionData>(league, version, `favourites|${base}`) ??
      (version === null ? undefined : lastShown.get(base))
    if (kept !== undefined) {
      setHeld({ key, data: kept })
      current = kept
    }
  }
  const stale =
    current !== undefined &&
    version !== null &&
    version !== current.asked &&
    (current.status === 'error' || (current.status === 'ready' && version !== current.builtAt))
  // Without `keep` the key holds the version, so a new version is a new key.
  const needsRead = current === undefined || (keep && stale)
  useEffect(() => {
    if (!enabled || !needsRead) return
    let alive = true
    const started = performance.now()
    void (async () => {
      try {
        // The build time its own status read gives is the league's latest: what was kept under an
        // older one goes, and every read below is kept under it (T1909). The screen's `version` is
        // not used for that: the Favourites page reads every league, with no version of its own.
        const status = await api.stats.status(league)
        const built = status.builtAt ?? null
        noteBuilt(league, built)
        // No tables (the league's file deleted): its last section is no longer one to show.
        if (built === null) lastShown.delete(base)
        const [seasons, catalogue] = await Promise.all([
          readKept(league, built, 'seasons', () => api.stats.seasons(league)),
          readKept(league, built, 'catalogue', () => api.stats.catalogue(league))
        ])
        const season = seasons.find((x) => x.season === seasonWanted) ?? seasons[0] ?? null
        if (!season) {
          if (alive)
            setHeld({
              key,
              data: {
                ...empty(league),
                status: 'ready',
                through: status.through?.date ?? null,
                builtAt: status.builtAt ?? null,
                asked: version
              }
            })
          return
        }
        const games = await readKept(league, built, `seasonGames|${built}|${season.season}`, () =>
          api.stats.games(league, season.season)
        )
        const byGame = new Map(games.map((g) => [g.id, g]))
        const types = [...new Set(games.filter(counts).map((g) => g.type))] as GameType[]
        const known = new Set(catalogue.map((m) => m.id))
        const withOut = OUT_METRICS.every((m) => known.has(m))
        const q = sectionQueries(
          season.season,
          types.length ? types : ['regular'],
          players,
          teams,
          withOut
        )
        const [p, t] = await Promise.all([
          Promise.all(q.players.map((x) => readQuery(league, built, x))),
          Promise.all(q.teams.map((x) => readQuery(league, built, x)))
        ])
        const playerLogs = gameLines(merge(p), byGame, 'player')
        const teamLogs = gameLines(merge(t), byGame, 'team')
        if (!alive) return
        const data: SectionData = {
          league,
          status: 'ready',
          error: null,
          season,
          through: status.through?.date ?? null,
          games,
          byGame,
          players: playerLogs,
          teams: teamLogs,
          days: favouriteDays(playerLogs, teams, games),
          known,
          ms: Math.round(performance.now() - started),
          latest: seasons[0]?.season ?? null,
          builtAt: status.builtAt ?? null,
          asked: version
        }
        if (keep) {
          keepValue(league, built, `favourites|${base}`, data)
          showLast(base, data)
        }
        setHeld({ key, data })
      } catch (err) {
        if (alive) {
          setHeld({
            key,
            data: { ...empty(league), status: 'error', error: errorMessage(err), asked: version }
          })
        }
      }
    })()
    return () => {
      alive = false
    }
    // `key` holds the league, the ids and the season asked for, and the version where nothing is kept.
    // `current` changes with each answer, so whether to read is judged again then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, needsRead, current])
  // A read for other ids or another league shows as loading until it answers; a kept section read
  // again for a refresh stays on screen meanwhile.
  return current ?? empty(league)
}

/** The top scorer of each favourite team's game on the day, read once the day is known. */
export function useTopScorers(
  section: SectionData,
  teamIds: readonly string[],
  day: string | null
): StatsResult | null {
  const games = useMemo(() => {
    if (section.status !== 'ready' || day === null) return []
    return [
      ...new Set(
        teamIds.flatMap((t) => {
          const g = teamGameOn(t, day, section.games)
          return g && g.played ? [g.id] : []
        })
      )
    ]
  }, [section, teamIds, day])
  const [result, setResult] = useState<{ key: string; value: StatsResult | null } | null>(null)
  const key = `${section.league}|${games.join(',')}`
  useEffect(() => {
    const q = section.season
      ? topScorerQuery(section.season.season, games, [
          ...new Set(games.map((id) => section.byGame.get(id)?.type).filter(Boolean))
        ] as GameType[])
      : null
    if (!q) return
    let alive = true
    void api.stats
      .query(section.league, q)
      .then((value) => alive && setResult({ key, value }))
      .catch(() => alive && setResult({ key, value: null }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return result && result.key === key ? result.value : null
}

/**
 * The injury report's listings for the games the section's favourite players did not play on the day
 * (T1601.4): one read of the league's report for those games and players, once the day is known.
 */
export function useGameListings(
  section: SectionData,
  dnp: readonly { game: string; player: string }[]
): Map<string, StatsGameListing> {
  const key = `${section.league}|${dnp.map((d) => `${d.game}:${d.player}`).join(',')}`
  const [held, setHeld] = useState<{ key: string; value: Map<string, StatsGameListing> } | null>(
    null
  )
  useEffect(() => {
    if (!dnp.length) return
    let alive = true
    void api.stats
      .gameListings(
        section.league,
        [...new Set(dnp.map((d) => d.game))],
        [...new Set(dnp.map((d) => d.player))]
      )
      .then(
        (rows) =>
          alive &&
          setHeld({ key, value: new Map(rows.map((r) => [`${r.gameId}:${r.playerId}`, r])) })
      )
      .catch(() => alive && setHeld({ key, value: new Map() }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return held && held.key === key ? held.value : new Map()
}
