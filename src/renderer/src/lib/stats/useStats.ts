import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/format'
import { useLeague } from '@/lib/stats/league'
import { noteBuilt, peekKept, readKept, touchKept } from '@/lib/stats/kept'
import { pairedLeague, type LeagueId } from '@shared/leagues'
import type { LineupGroup } from '@shared/stats/lineups'
import type {
  RatingHistory,
  StatsAssistRequest,
  StatsAssistNetwork,
  StatsGameFlow,
  StatsShotRequest,
  StatsShotChart,
  MetricInfo,
  StatsGame,
  StatsGameDetail,
  StatsLineups,
  StatsMatchups,
  StatsMatchupScope,
  StatsOtherCareer,
  StatsOtherPlayer,
  StatsGameMatchups,
  StatsOfficialCareer,
  StatsOnCourtScope,
  StatsOnCourtUnits,
  StatsWithOrWithout,
  StatsOfficialsSeason,
  GameType,
  StatsProfile,
  StatsAvailability,
  StatsCoach,
  StatsIndexedPlayer,
  StatsPlayerGames,
  StatsPlayerInfo,
  StatsQuery,
  StatsResult,
  StatsSeason,
  StatsStanding,
  StatsStatus
} from '@shared/stats/types'

/** What every stats screen reads once: the status, the catalogue, what each season holds. */
export interface StatsData {
  status: StatsStatus | null
  catalogue: MetricInfo[]
  byId: ReadonlyMap<string, MetricInfo>
  seasons: StatsSeason[]
  /** When the tables were last built: a new value means the numbers changed, so screens query again. */
  version: string | null
  error: string | null
}

/**
 * Loads the shared data and keeps it current. The status is read as a load progresses, which is every
 * file; the seasons and every query only when the tables have been built again.
 */
export function useStatsData(): StatsData {
  const league = useLeague().id
  const [status, setStatus] = useState<StatsStatus | null>(null)
  const [catalogue, setCatalogue] = useState<MetricInfo[]>([])
  const [seasons, setSeasons] = useState<StatsSeason[]>([])
  const [error, setError] = useState<string | null>(null)
  const version = status?.builtAt ?? null

  useEffect(() => {
    const read = (): void => {
      void api.stats
        .status(league)
        .then((s) => {
          // A new build time drops what the screens kept for the league (T1909).
          noteBuilt(league, s.builtAt ?? null)
          setStatus(s)
        })
        .catch((err) => setError(errorMessage(err)))
    }
    read()
    // Another league's refresh changes nothing on this one's screens.
    return api.stats.onChanged((changed) => changed === league && read())
  }, [league])

  useEffect(() => {
    if (!version) return
    let alive = true
    void Promise.all([
      readKept(league, version, 'catalogue', () => api.stats.catalogue(league)),
      readKept(league, version, 'seasons', () => api.stats.seasons(league))
    ])
      .then(([c, s]) => {
        if (!alive) return
        setCatalogue(c)
        setSeasons(s)
      })
      .catch((err) => alive && setError(errorMessage(err)))
    return () => {
      alive = false
    }
  }, [version, league])

  const byId = useMemo(() => new Map(catalogue.map((m) => [m.id, m])), [catalogue])
  return { status, catalogue, byId, seasons, version, error }
}

/** One query's answer through the screens' store (kept.ts), keyed as every query hook keys it. */
export const readQuery = (
  league: LeagueId,
  version: string | number | null,
  query: StatsQuery
): Promise<StatsResult> =>
  readKept(league, version, `q|${JSON.stringify(query)}`, () => api.stats.query(league, query))

export interface QueryState {
  /** The last answer: it stays on screen while the next one loads, unless `keepLast` is off. */
  result: StatsResult | null
  loading: boolean
  error: string | null
}

/** How long a read may take before the rows it replaces are dimmed: a quicker one is not marked. */
export const SLOW_MS = 200

/**
 * Marks `ref`'s element `data-slow` once a read has been loading for `SLOW_MS`, and unmarks it when
 * the read ends: its held rows are dimmed by CSS (`data-[slow]:opacity-60`). A state, not a
 * transition (T1908 owns motion). Written on the element, not through React: a render of the board
 * to dim it would hold up the answer's own paint by as long (T1909).
 */
export function useSlowMark(ref: React.RefObject<HTMLElement | null>, loading: boolean): void {
  useEffect(() => {
    const el = ref.current
    if (!loading || !el) return
    const timer = setTimeout(() => el.setAttribute('data-slow', ''), SLOW_MS)
    return () => {
      clearTimeout(timer)
      el.removeAttribute('data-slow')
    }
  }, [ref, loading])
}

/**
 * Runs `query` (null: nothing to run), and again when it or `version` changes. An answer for a query
 * that has since changed is dropped. A dashboard turns `keepLast` off: it is about one player or team,
 * so another's numbers never stand in while its own load.
 */
export function useStatsQuery(
  query: StatsQuery | null,
  version: string | null,
  { keepLast = true }: { keepLast?: boolean } = {}
): QueryState {
  const league = useLeague().id
  const text = query ? JSON.stringify(query) : null
  const key = text === null ? null : `${league}|${version}|${text}`
  const [done, setDone] = useState<{
    key: string
    result: StatsResult | null
    error: string | null
  } | null>(null)
  const current = done !== null && done.key === key
  // An answer kept for this very query is taken at once, before anything is drawn (T1909), and held
  // here like a read one: what is on screen never hangs on the store, which may drop it, and the rows
  // held while the next query loads are always the last ones the reader saw.
  if (key !== null && text !== null && !current) {
    const kept = peekKept<StatsResult>(league, version, `q|${text}`)
    if (kept !== undefined) setDone({ key, result: kept, error: null })
  }
  useEffect(() => {
    if (!key || text === null) return
    if (peekKept(league, version, `q|${text}`) !== undefined) {
      touchKept(league, `q|${text}`)
      return
    }
    let cancelled = false
    readKept(league, version, `q|${text}`, () =>
      api.stats.query(league, JSON.parse(text) as StatsQuery)
    )
      .then((result) => !cancelled && setDone({ key, result, error: null }))
      .catch((err) => !cancelled && setDone({ key, result: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
    // `key` holds the league, the version and the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return {
    result: keepLast || current ? (done?.result ?? null) : null,
    loading: key !== null && !current,
    error: current ? done.error : null
  }
}

export interface QueriesState {
  /** Every answer by its key, once all are in; null until then. */
  results: ReadonlyMap<string, StatsResult> | null
  error: string | null
}

/** Several queries answered together: a table of splits. Keyed on their text, like `useStatsQuery`. */
export function useStatsQueries(
  queries: ReadonlyMap<string, StatsQuery> | null,
  version: string | null
): QueriesState {
  const league = useLeague().id
  const key = queries ? `${league}|${version}|${JSON.stringify([...queries])}` : null
  const [done, setDone] = useState<{
    key: string
    results: ReadonlyMap<string, StatsResult> | null
    error: string | null
  } | null>(null)
  const current = done !== null && done.key === key
  // Every answer kept: taken at once and held here, as `useStatsQuery` holds its one (T1909).
  if (key !== null && queries && !current) {
    const kept = keptAll(league, version, queries)
    if (kept) setDone({ key, results: kept, error: null })
  }
  useEffect(() => {
    if (!key || !queries) return
    if (keptAll(league, version, queries)) {
      for (const q of queries.values()) touchKept(league, `q|${JSON.stringify(q)}`)
      return
    }
    let cancelled = false
    const entries = [...(queries ?? [])]
    Promise.all(
      entries.map(([, q]) => {
        const text = JSON.stringify(q)
        return readKept(league, version, `q|${text}`, () => api.stats.query(league, q))
      })
    )
      .then((answers) => {
        if (cancelled) return
        setDone({ key, results: new Map(entries.map(([k], i) => [k, answers[i]])), error: null })
      })
      .catch((err) => !cancelled && setDone({ key, results: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
    // `key` holds the league, the version and every query's text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return current ? { results: done.results, error: done.error } : { results: null, error: null }
}

/** Every query's answer if all are kept, by the caller's own keys; null if one is missing. */
function keptAll(
  league: LeagueId,
  version: string | null,
  queries: ReadonlyMap<string, StatsQuery>
): Map<string, StatsResult> | null {
  const found = new Map<string, StatsResult>()
  for (const [k, q] of queries) {
    const r = peekKept<StatsResult>(league, version, `q|${JSON.stringify(q)}`)
    if (r === undefined) return null
    found.set(k, r)
  }
  return found
}

export interface ReadState<T> {
  /** Null until it is read; another key's value is never shown. */
  value: T | null
  error: string | null
  loading: boolean
}

/**
 * One read of the league on screen, again when `key` or the league changes (null: nothing to read).
 */
function useRead<T>(
  kind: string,
  version: string | null,
  bare: string | null,
  read: (league: LeagueId) => Promise<T>
): ReadState<T> {
  const league = useLeague().id
  // `bare` holds the version too; `kind` keeps two reads with the same arguments apart in the store.
  const stored = bare === null ? null : `${kind}|${bare}`
  const key = stored === null ? null : `${league}|${stored}`
  const [done, setDone] = useState<{ key: string; value: T | null; error: string | null } | null>(
    null
  )
  const current = done !== null && done.key === key
  // A kept value is taken at once and held here, as `useStatsQuery` holds its answer (T1909).
  if (key !== null && stored !== null && !current) {
    const kept = peekKept<T>(league, version, stored)
    if (kept !== undefined) setDone({ key, value: kept, error: null })
  }
  const latest = useRef(read)
  useEffect(() => {
    latest.current = read
  })
  useEffect(() => {
    if (key === null || stored === null) return
    if (peekKept(league, version, stored) !== undefined) {
      touchKept(league, stored)
      return
    }
    let cancelled = false
    readKept(league, version, stored, () => latest.current(league))
      .then((value) => !cancelled && setDone({ key, value, error: null }))
      .catch((err) => !cancelled && setDone({ key, value: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
    // `key` holds the league and the version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return current
    ? { value: done.value, error: done.error, loading: false }
    : { value: null, error: null, loading: key !== null }
}

export const usePlayerInfo = (
  player: string | null,
  version: string | null
): ReadState<StatsPlayerInfo | null> =>
  useRead('playerInfo', version, player === null ? null : `${version}|${player}`, (league) =>
    api.stats.player(league, player ?? '')
  )

export const useSeasonGames = (season: number, version: string | null): ReadState<StatsGame[]> =>
  useRead('seasonGames', version, `${version}|${season}`, (league) =>
    api.stats.games(league, season)
  )

export const useGameDetail = (
  game: string | null,
  version: string | null
): ReadState<StatsGameDetail | null> =>
  useRead('gameDetail', version, game === null ? null : `${version}|${game}`, (league) =>
    api.stats.game(league, game ?? '')
  )

export const useStandings = (season: number, version: string | null): ReadState<StatsStanding[]> =>
  useRead('standings', version, `${version}|${season}`, (league) =>
    api.stats.standings(league, season)
  )

/** A player's matchups in a season and scope; null as the key when there is nothing to read. */
export const useMatchups = (
  player: string | null,
  season: number,
  scope: StatsMatchupScope | undefined,
  version: string | null
): ReadState<StatsMatchups> =>
  useRead(
    'matchups',
    version,
    player === null ? null : `${version}|${player}|${season}|${JSON.stringify(scope ?? null)}`,
    (league) => api.stats.matchups(league, player ?? '', season, scope)
  )

/** Who guarded whom in a game; null as the game when there is nothing to read. */
export const useGameMatchups = (
  game: string | null,
  version: string | null
): ReadState<StatsGameMatchups> =>
  useRead('gameMatchups', version, game === null ? null : `${version}|${game}`, (league) =>
    api.stats.gameMatchups(league, game ?? '')
  )

/** Every official of a season; null as the season when there is nothing to read. */
export const useOfficialsSeason = (
  season: number | null,
  gameTypes: GameType[],
  version: string | null
): ReadState<StatsOfficialsSeason | null> =>
  useRead(
    'officialsSeason',
    version,
    season === null ? null : `${version}|${season}|${gameTypes.join(',')}`,
    (league) => api.stats.officialsSeason(league, season ?? 0, gameTypes)
  )

/** One official's seasons; null as the official when there is nothing to read. */
export const useOfficialCareer = (
  official: string | null,
  gameTypes: GameType[],
  version: string | null
): ReadState<StatsOfficialCareer | null> =>
  useRead(
    'officialCareer',
    version,
    official === null ? null : `${version}|${official}|${gameTypes.join(',')}`,
    (league) => api.stats.officialCareer(league, official ?? '', gameTypes)
  )

/** A team's groups of one size on the floor; null as the team when there is nothing to read. */
export const useOnCourtUnits = (
  team: string | null,
  season: number,
  scope: StatsOnCourtScope,
  size: number,
  version: string | null
): ReadState<StatsOnCourtUnits> =>
  useRead(
    'onCourtUnits',
    version,
    team === null ? null : `${version}|${team}|${season}|${size}|${JSON.stringify(scope)}`,
    (league) => api.stats.onCourtUnits(league, team ?? '', season, scope, size)
  )

/** A player's team with a teammate on and off; null as the player when there is nothing to read. */
export const useWithOrWithout = (
  player: string | null,
  teammate: string | null,
  season: number,
  scope: StatsOnCourtScope,
  version: string | null
): ReadState<StatsWithOrWithout> =>
  useRead(
    'withOrWithout',
    version,
    player === null ? null : `${version}|${player}|${teammate}|${season}|${JSON.stringify(scope)}`,
    (league) => api.stats.withOrWithout(league, player ?? '', teammate, season, scope)
  )

/** A team's units of a size with one dashboard's measures; null as the team when there is nothing to read. */
export const useLineups = (
  team: string | null,
  season: number,
  gameType: string,
  group: LineupGroup,
  size: number,
  version: string | null
): ReadState<StatsLineups> =>
  useRead(
    'lineups',
    version,
    team === null ? null : `${version}|${team}|${season}|${gameType}|${group}|${size}`,
    (league) => api.stats.lineups(league, team ?? '', season, gameType, group, size)
  )

/** The shots a chart draws; null as the request when there is nothing to read. */
export const useShots = (
  request: StatsShotRequest | null,
  version: string | null
): ReadState<StatsShotChart> =>
  useRead(
    'shots',
    version,
    request === null ? null : `${version}|${JSON.stringify(request)}`,
    (league) => api.stats.shots(league, request as StatsShotRequest)
  )

/** Who assisted whom for a team or a player; null as the request when there is nothing to read. */
export const useAssists = (
  request: StatsAssistRequest | null,
  version: string | null
): ReadState<StatsAssistNetwork> =>
  useRead(
    'assists',
    version,
    request === null ? null : `${version}|${JSON.stringify(request)}`,
    (league) => api.stats.assists(league, request as StatsAssistRequest)
  )

/** One game's scoring in order and its flow; null when no game is open. */
export const useGameFlow = (
  game: string | null,
  version: string | null
): ReadState<StatsGameFlow> =>
  useRead('gameFlow', version, game === null ? null : `${version}|flow|${game}`, (league) =>
    api.stats.gameFlow(league, game as string)
  )

/** Players' status on the latest injury report; none to read is a key of null. */
export const useAvailability = (
  players: string[],
  version: string | null
): ReadState<StatsAvailability[]> =>
  useRead(
    'availability',
    version,
    players.length === 0 ? null : `${version}|${players.join(',')}`,
    (league) => api.stats.availability(league, players)
  )

/** A team's coaches for a season. */
export const useCoaches = (
  team: string,
  season: number,
  version: string | null
): ReadState<StatsCoach[]> =>
  useRead('coaches', version, `${version}|${team}|${season}`, (league) =>
    api.stats.coaches(league, team, season)
  )

/**
 * A player's ratings over time (Plan T1704): every dated series the league holds for them, each named
 * with its maker; none, with the reason, never an error.
 */
export const useRatingHistory = (
  player: string,
  version: string | null
): ReadState<RatingHistory> =>
  useRead('ratingHistory', version, `${version}|${player}`, (league) =>
    api.stats.ratingHistory(league, player)
  )

/** Every game a player has a line in, for their highs, streaks and threshold games (T1703.3). */
export const usePlayerGames = (
  player: string,
  version: string | null,
  /** False: not yet (a page's marks wait for its own reads, T1908). */
  ready = true
): ReadState<StatsPlayerGames> =>
  useRead('playerGames', version, ready ? `${version}|${player}` : null, (league) =>
    api.stats.playerGames(league, player)
  )

/** A player's bio, draft and combines. */
export const useProfile = (player: string, version: string | null): ReadState<StatsProfile> =>
  useRead('profile', version, `${version}|${player}`, (league) => api.stats.profile(league, player))

/**
 * Everyone with a page in the league on screen, for its player search (T1304.5): read once `wanted`
 * (the search is used), and again when the tables are built again. The last list stays while the next
 * is read, so the rows a search found do not blink at a refresh; another league's never stands in.
 */
export function usePlayerIndex(
  wanted: boolean,
  version: string | null
): ReadState<StatsIndexedPlayer[]> {
  const league = useLeague().id
  const key = wanted && version ? `${league}|${version}` : null
  const [done, setDone] = useState<{
    league: LeagueId
    key: string
    value: StatsIndexedPlayer[] | null
    error: string | null
  } | null>(null)
  // A kept list is taken at once and held here, as `useStatsQuery` holds its answer (T1909).
  if (key !== null && done?.key !== key) {
    const kept = peekKept<StatsIndexedPlayer[]>(league, version, 'index')
    if (kept !== undefined) setDone({ league, key, value: kept, error: null })
  }
  useEffect(() => {
    if (key === null) return
    if (peekKept(league, version, 'index') !== undefined) {
      touchKept(league, 'index')
      return
    }
    let cancelled = false
    readKept(league, version, 'index', () => api.stats.playerIndex(league))
      .then((value) => !cancelled && setDone({ league, key, value, error: null }))
      .catch((err) => !cancelled && setDone({ league, key, value: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
    // `key` holds the league and the version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (done === null || done.league !== league) {
    return { value: null, error: null, loading: key !== null }
  }
  const loading = done.key !== key && key !== null
  // Read again (a refresh), the last error is no news: while reading, the reading alone (B5).
  return { value: done.value, error: loading ? null : done.error, loading }
}

/**
 * The paired league's linked players with no page in the league on screen, for its player search
 * (T1304.4): read from the links file once `wanted` (the search is used), and again when either
 * league of the pair changes. A few dozen names at most, so the search filters them as it types and
 * never waits on a read.
 */
export function useOtherPlayers(wanted: boolean): ReadState<StatsOtherPlayer[]> {
  const league = useLeague().id
  const other = pairedLeague(league)
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    if (!other || !wanted) return
    return api.stats.onChanged(
      (changed) => (changed === league || changed === other) && setChanges((n) => n + 1)
    )
  }, [league, other, wanted])
  const key = other && wanted ? league : null
  const [done, setDone] = useState<{
    key: string
    value: StatsOtherPlayer[] | null
    error: string | null
  } | null>(null)
  useEffect(() => {
    if (key === null) return
    let cancelled = false
    api.stats
      .otherPlayers(key)
      .then((value) => !cancelled && setDone({ key, value, error: null }))
      .catch((err) => !cancelled && setDone({ key, value: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
  }, [key, changes])
  return done !== null && done.key === key
    ? { value: done.value, error: done.error, loading: false }
    : { value: null, error: null, loading: key !== null }
}

/**
 * A player's career in the other league of their pair (T1304.3), read from the links file. Read again
 * when either league of the pair changes: a download finishing, its links built after it, a league
 * deleted. The last answer for the same player stays while the next is read, so the strip does not
 * blink; another player's never stands in. Nothing to read for a league in no pair.
 */
export function useOtherCareer(player: string | null): ReadState<StatsOtherCareer> {
  const league = useLeague().id
  const other = pairedLeague(league)
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    if (!other) return
    return api.stats.onChanged(
      (changed) => (changed === league || changed === other) && setChanges((n) => n + 1)
    )
  }, [league, other])
  const key = other && player !== null ? `${league}|${player}` : null
  const [done, setDone] = useState<{
    key: string
    value: StatsOtherCareer | null
    error: string | null
  } | null>(null)
  useEffect(() => {
    if (key === null || player === null) return
    let cancelled = false
    api.stats
      .otherCareer(league, player)
      .then((value) => !cancelled && setDone({ key, value, error: null }))
      .catch((err) => !cancelled && setDone({ key, value: null, error: errorMessage(err) }))
    return () => {
      cancelled = true
    }
  }, [key, league, player, changes])
  return done !== null && done.key === key
    ? { value: done.value, error: done.error, loading: false }
    : { value: null, error: null, loading: key !== null }
}
