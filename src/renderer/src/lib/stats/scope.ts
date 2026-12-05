import { relativeTime } from '@/lib/format'
import { currentLeague, seasonLabel } from '@/lib/stats/league'
import { inSeason, type League } from '@shared/leagues'
import type { Entity, GameType, StatsQuery, StatsSeason, StatsStatus } from '@shared/stats/types'

const DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})
const SHORT_DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric'
})

const COUNT = new Intl.NumberFormat('en-US')

/** "412 of 3,107 files", once a refresh knows how many it has to do. */
function filesDone(status: StatsStatus): string | null {
  if (!status.progress) return null
  return `${COUNT.format(status.progress.done)} of ${COUNT.format(status.progress.total)} files`
}

/**
 * "Waiting for NCAA Men to finish", "Waiting for NBA and NCAA Men to finish": a refresh whose build
 * waits for a turn, since only a few leagues build at once (D22); null when it is not waiting.
 */
export function waitingWords(status: StatsStatus): string | null {
  const names = status.waitingFor ?? []
  if (names.length === 0) return null
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  return `Waiting for ${list} to finish`
}

/** What a busy refresh is doing, after the line's date: waiting for a turn, or its files. */
function updating(status: StatsStatus): string {
  const waiting = waitingWords(status)
  if (waiting) return `w${waiting.slice(1)}`
  const files = filesDone(status)
  return files ? `updating ${files}` : 'updating…'
}

/**
 * The season a league finished last, by the data's label: the one its latest season month fell in.
 * Between seasons that is the season just played (the NBA's 2026 from July to September, the WNBA's
 * 2026 from November to April); inside the season months it is the one under way.
 */
export function lastPlayedSeason(league: League, now: Date): number {
  for (let back = 0; back < 12; back++) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 15))
    if (inSeason(league, month)) return league.currentSeason(month)
  }
  return league.currentSeason(now)
}

/**
 * Whether the league is between seasons and its data runs through the season it finished: its season
 * is complete, and a date weeks old is not stale. Data that stops short of that season is not.
 */
export function seasonComplete(league: League, status: StatsStatus, now: Date): boolean {
  if (!status.through || inSeason(league, now)) return false
  return status.through.season === lastPlayedSeason(league, now)
}

/**
 * The status dot beside the status line: green only when the league's tables are loaded and nothing
 * is wrong, a pulse while a load runs, the warning colour for anything that keeps the stats from the
 * screens (no stats yet, no room, paused before the first tables, unavailable), and no dot at all
 * before the status arrives.
 */
export type StatusTone = 'good' | 'busy' | 'warn'

export function statusTone(status: StatsStatus | null): StatusTone | null {
  if (!status) return null
  if (status.noData)
    return status.available && !status.noRoom && !status.paused && status.busy ? 'busy' : 'warn'
  if (!status.available || status.noRoom) return 'warn'
  if (!status.through) return status.busy && !status.paused ? 'busy' : 'warn'
  return status.busy ? 'busy' : 'good'
}

/**
 * "Data through Nov 4, 2026 · updated 2 h ago": the nav's status line. Between seasons, "2025-26
 * season complete · data through Jun 18, 2026", for every league alike (the registry's `seasonMonths`).
 */
export function freshness(
  status: StatsStatus | null,
  now = Date.now(),
  league: League = currentLeague()
): string {
  if (!status) return ''
  const files = filesDone(status)
  // A first load with no tables yet: what it waits for, or how far its files have got.
  const loading = (): string =>
    waitingWords(status) ?? (files ? `Loading the stats · ${files}` : 'Loading the stats…')
  if (status.noData) {
    // Off, with no worker: nothing to read. On, with its files loading or loaded and no tables built
    // from them (the registry's `derived`): what the load is doing, then that the tables are not built.
    if (!status.available) return `No ${league.name} stats yet`
    if (status.noRoom) return 'Not enough disk space'
    if (status.paused) return 'Loading paused'
    if (status.busy) return loading()
    return `${league.name} files loaded · no tables yet`
  }
  if (!status.available) return 'Stats unavailable'
  if (status.noRoom) return 'Not enough disk space'
  if (status.paused && !status.through) return 'Loading paused'
  if (!status.through) {
    // No played game in the tables: files loaded with the tables not built, or nothing loaded at all.
    if (!status.busy)
      return status.updatedAt ? `${league.name} files loaded · no tables yet` : 'No stats yet'
    return loading()
  }
  // A game date has no time of day: read at UTC, so no time zone moves it to the day before.
  const day = DAY.format(new Date(`${status.through.date}T00:00:00Z`))
  if (seasonComplete(league, status, new Date(now))) {
    const done = `${league.seasonLabel(status.through.season)} season complete · data through ${day}`
    if (status.paused) return `${done} · paused`
    if (!status.busy) return done
    return `${done} · ${updating(status)}`
  }
  const through = `Data through ${day}`
  if (status.paused) return `${through} · paused`
  if (!status.busy) return `${through} · updated ${relativeTime(status.updatedAt, now)}`
  return `${through} · ${updating(status)}`
}

/** What the season-type control offers: one type, or every game that counts. */
export type SeasonType = Exclude<GameType, 'preseason'> | 'counted'

/** The types that count, as the league on screen has them (the registry's `countedTypes`). */
const counted = (): GameType[] => [...currentLeague().countedTypes]

const TYPE_LABELS: Record<SeasonType, string> = {
  regular: 'Regular season',
  'play-in': 'Play-in',
  playoffs: 'Playoffs',
  'cup-final': 'Cup final',
  counted: 'Regular season and after',
  'all-star': 'All-Star',
  // The college leagues' postseason events (D45).
  nit: 'NIT',
  cbi: 'CBI',
  cit: 'CIT',
  tbc: 'The Basketball Classic',
  crown: 'College Basketball Crown',
  wnit: 'WNIT',
  wbi: 'WBI',
  wbit: 'WBIT'
}

export type StatsRange =
  | { kind: 'season' }
  | { kind: 'dates'; from: string; to: string }
  | { kind: 'last'; n: number; of: 'appearances' | 'team' }

/** The controls every stats screen shares, kept for the session. */
export interface StatsScope {
  season: number
  seasonType: SeasonType
  range: StatsRange
}

/** The last-N choices the scope bar offers. */
export const LAST_N = [5, 10, 15, 20, 30]

/**
 * A type's name; where the league names it its own way (the NBA Cup final, the NCAA tournament, every
 * game together in the college leagues), the league's.
 */
export function typeLabel(type: SeasonType): string {
  const league = currentLeague()
  const own = type === 'counted' ? league.countedName : league.typeNames[type]
  return own || TYPE_LABELS[type]
}

/**
 * The types a season has box scores for. Preseason games have none anywhere, so they never appear,
 * and "Regular season and after" only when there is an after. A league whose default is every game
 * (the colleges, D45) always offers it, even while a season has one type so far: the default then reads
 * the same games in every season, and the current season's numbers are its regular season's.
 */
export function seasonTypes(season: StatsSeason | undefined): SeasonType[] {
  if (!season) return ['regular']
  const has = new Set(season.types.map((t) => t.type))
  const held = counted().filter((t) => has.has(t))
  const every = held.length > 1 || (held.length > 0 && currentLeague().defaultType === 'counted')
  return [
    ...(held as SeasonType[]),
    ...(every ? (['counted'] as const) : []),
    ...(has.has('all-star') ? (['all-star'] as const) : [])
  ]
}

/**
 * The latest season with box scores, whole, on the league's default type (`League.defaultType`): its
 * regular season, or every game in the college leagues (D45), November's included.
 */
export function defaultScope(seasons: StatsSeason[], status: StatsStatus | null): StatsScope {
  const latest = seasons[0]?.season ?? status?.through?.season ?? new Date().getUTCFullYear()
  const every =
    currentLeague().defaultType === 'counted' && seasonTypes(seasons[0]).includes('counted')
  return { season: latest, seasonType: every ? 'counted' : 'regular', range: { kind: 'season' } }
}

/** The type a league's default scope reads: every game in the colleges, else the regular season. */
export const defaultType = (): SeasonType =>
  currentLeague().defaultType === 'counted' ? 'counted' : 'regular'

/**
 * A season opened from another page (a career strip's row, T1304.3): whole, on the league's default
 * type where the season has it, as `defaultScope` does for the latest season, else its regular season.
 * A college season opens on every game, which is what the strip's college rows count.
 */
export function seasonScope(season: StatsSeason): StatsScope {
  const every = currentLeague().defaultType === 'counted' && seasonTypes(season).includes('counted')
  return {
    season: season.season,
    seasonType: every ? 'counted' : 'regular',
    range: { kind: 'season' }
  }
}

export const seasonOf = (seasons: StatsSeason[], season: number): StatsSeason | undefined =>
  seasons.find((s) => s.season === season)

/**
 * A move to another season: its dates are not this one's, so a date range goes, and a type it does not
 * have falls back to the regular season.
 */
export function moveToSeason(
  scope: StatsScope,
  season: number,
  seasons: StatsSeason[]
): StatsScope {
  const types = seasonTypes(seasonOf(seasons, season))
  return {
    season,
    seasonType: types.includes(scope.seasonType) ? scope.seasonType : 'regular',
    range: scope.range.kind === 'dates' ? { kind: 'season' } : scope.range
  }
}

/** The `scope` part of a query. Last N of the team's games is a choice for players only. */
export function queryScope(scope: StatsScope, entity: Entity): StatsQuery['scope'] {
  const base: StatsQuery['scope'] = {
    seasons: [scope.season],
    gameTypes: scope.seasonType === 'counted' ? counted() : [scope.seasonType]
  }
  if (scope.range.kind === 'dates') return { ...base, dates: [scope.range.from, scope.range.to] }
  if (scope.range.kind === 'last') {
    return {
      ...base,
      lastN: scope.range.n,
      ...(entity === 'player' ? { lastNOf: scope.range.of } : {})
    }
  }
  return base
}

/** "Jan 5". A game date has no time of day: read at UTC, so no time zone moves it. */
export const shortDay = (date: string): string => SHORT_DAY.format(new Date(`${date}T00:00:00Z`))

/** "Jan 5, 2026". */
export const fullDay = (date: string): string => DAY.format(new Date(`${date}T00:00:00Z`))

/** One string per scope: what a page's figures are read in, for knowing when it changed (T1908). */
export const scopeKey = (scope: StatsScope): string =>
  `${scope.season}|${scope.seasonType}|${JSON.stringify(scope.range)}`

/** "Whole season", "Jan 5 – Feb 1", "Last 10 games", "Team's last 10 games". */
export function rangeLabel(scope: StatsScope, entity: Entity = 'player'): string {
  const r = scope.range
  if (r.kind === 'season') return 'Whole season'
  if (r.kind === 'dates') return `${shortDay(r.from)} – ${shortDay(r.to)}`
  return `${entity === 'player' && r.of === 'team' ? "Team's last" : 'Last'} ${r.n} games`
}

/** "2025-26 · Regular season · Whole season". */
export function scopeLabel(scope: StatsScope, entity: Entity = 'player'): string {
  return `${seasonLabel(scope.season)} · ${typeLabel(scope.seasonType)} · ${rangeLabel(scope, entity)}`
}

/**
 * What an empty screen says. A game date appears with the first box score, long before the load is
 * done, so it does not mean the data is in: what is running decides, and a stopped load says so.
 */
export function emptyScreenNote(status: StatsStatus | null, league: League): string {
  // A league with no data yet (the registry's `hasData`): its reason, never an error.
  if (status?.noData) return status.noData
  if (status?.builtAt) return 'This screen is not built yet.'
  if (status?.noRoom)
    return `Not enough disk space to load ${league.name} data. See the Data panel.`
  if (status?.paused) return 'Loading is paused. Resume it in the Data panel.'
  if (status?.busy) {
    return `${league.name} data is loading. Screens open once the box scores are in and their tables are built.`
  }
  // Files loaded (a load that wrote rows) with no table built from them; the date needs the tables.
  if (status?.updatedAt)
    return 'The tables are not built yet. Metis tries again on its next refresh.'
  return `No stats yet: ${league.name} data has not been loaded.`
}
