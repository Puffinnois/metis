import { countOf } from '@shared/stats/highs'
import { gamesToQualifyIn, type League } from '@shared/leagues'
import type {
  BoardMode,
  GameCount,
  GameType,
  MetricInfo,
  StatsPlayerGame,
  StatsQuery,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import { bestFirst } from '@/lib/stats/leaderboard'
import { queryScope, type StatsScope } from '@/lib/stats/scope'

/*
 * The marks (D58, T1908): a career high and a league leader, written on a figure where the data
 * establishes them, never where it cannot (policy 4). They are facts, static: nothing about them moves.
 * The rules are written in docs/reference/nba-statistics.md, "Marks".
 */

// ---- A career high, a game ----

/** The counts a game's career high is marked on: points, rebounds, assists, steals, blocks, threes. */
export const HIGH_COUNTS = [
  'pts',
  'reb',
  'ast',
  'stl',
  'blk',
  'fg3m'
] as const satisfies readonly GameCount[]
export type HighCount = (typeof HIGH_COUNTS)[number]

/** A player's first games mark nothing: any figure is a career high then. */
export const FIRST_GAMES = 20

/** The season types a game's high is kept within: the regular season, and the playoffs. */
const KEPT: readonly GameType[] = ['regular', 'playoffs']

/** The games a career counts: every type but the All-Star game and the preseason. */
const CAREER = (t: GameType): boolean => t !== 'all-star' && t !== 'preseason'

/**
 * Whether the data holds the player's whole career in this league: their first game is after the
 * league's first season of box scores (`League.firstSeason`, the first season of `player_game` in
 * every league). A player there in that first season may have played before it.
 */
export const wholeCareer = (games: readonly StatsPlayerGame[], firstSeason: number): boolean =>
  games.length > 0 && games[0].season > firstSeason

export interface GameHigh {
  count: HighCount
  value: number
  /** The best of their earlier games of the same season type, which this one is above. */
  before: number
  /** How many earlier games of the same type it is above. */
  of: number
}

/**
 * Each game's career highs (`games` oldest first, as `stats.playerGames` reads them): a count strictly
 * above every earlier game of theirs of the same season type (regular against regular, playoffs against
 * playoffs; no other type is marked), not within their first `FIRST_GAMES` career games, and only where
 * the data holds their whole career. A tie is not a high, and neither is a count where an earlier game
 * of the type lacks it (nobody can say it was not higher).
 */
export function careerHighGames(
  games: readonly StatsPlayerGame[],
  firstSeason: number
): Map<string, GameHigh[]> {
  const out = new Map<string, GameHigh[]>()
  if (!wholeCareer(games, firstSeason)) return out
  // Per type and count: the best so far, how many games, and whether every one of them had the count.
  const best = new Map<string, { max: number; n: number; known: boolean }>()
  let career = 0
  for (const g of games) {
    if (!CAREER(g.gameType)) continue
    career++
    if (!KEPT.includes(g.gameType)) continue
    const highs: GameHigh[] = []
    for (const count of HIGH_COUNTS) {
      const key = `${g.gameType}|${count}`
      const was = best.get(key) ?? { max: -Infinity, n: 0, known: true }
      const v = countOf(g, count)
      if (v !== null && career > FIRST_GAMES && was.n > 0 && was.known && v > was.max) {
        highs.push({ count, value: v, before: was.max, of: was.n })
      }
      best.set(key, {
        max: v === null ? was.max : Math.max(was.max, v),
        n: was.n + 1,
        known: was.known && v !== null
      })
    }
    if (highs.length) out.set(g.gameId, highs)
  }
  return out
}

// ---- A career high, a season figure ----

export interface SeasonLine {
  season: number
  value: number | null
  /** Qualified on the minimum scaled to the season's games so far, as the boards rank. */
  qualified: boolean
  /** The player's games, and the metric's sample, in the season. */
  games?: number
  sample?: number | null
}

export interface SeasonHigh {
  value: number
  /** The best of their earlier qualified seasons, and its season. */
  before: number
  beforeSeason: number
  /** How many earlier qualified seasons it is above. */
  of: number
}

/**
 * A season figure's career high: `season`'s line qualified and strictly better than every earlier
 * qualified season of theirs (at least one), on a metric whose better side the catalogue states, and
 * only where the data holds their whole career (their first season after the league's first). The
 * lines are the player's whole seasons of one season type, each in the same transform.
 */
export function careerHighSeason(
  lines: readonly SeasonLine[],
  season: number,
  direction: MetricInfo['direction'],
  firstSeason: number
): SeasonHigh | null {
  if (direction === 'neutral' || lines.length === 0) return null
  const first = Math.min(...lines.map((l) => l.season))
  if (first <= firstSeason) return null
  const now = lines.find((l) => l.season === season)
  if (!now || !now.qualified || now.value === null) return null
  const better = (a: number, b: number): boolean => (direction === 'lower' ? a < b : a > b)
  const earlier = lines.filter((l) => l.season < season && l.qualified && l.value !== null)
  if (earlier.length === 0) return null
  let top = earlier[0]
  for (const l of earlier) if (better(l.value as number, top.value as number)) top = l
  if (!better(now.value, top.value as number)) return null
  return {
    value: now.value,
    before: top.value as number,
    beforeSeason: top.season,
    of: earlier.length
  }
}

// ---- Leads the league ----

export interface Lead {
  value: number
  /** The second-best qualified figure, which it is above; null where they are the only one. */
  second: number | null
  secondId: string | null
}

/**
 * Whether `id` leads the league on `metric`: the sole first among the qualified rows of a whole-season
 * scope, on a metric whose better side the catalogue states (most turnovers leads nothing). A tie is
 * not a lead. `result` holds the league's best rows on the metric, best first (`leaderQuery`).
 */
export function leadsLeague(
  result: StatsResult | null,
  id: string,
  metric: string,
  direction: MetricInfo['direction']
): Lead | null {
  if (!result || direction === 'neutral') return null
  const rows = result.rows
    .map((r) => ({ id: r.id, v: r.values[metric] }))
    .filter((r) => r.v?.qualified && r.v.value !== null)
    .map((r) => ({ id: r.id, value: r.v!.value as number }))
  if (rows.length === 0) return null
  const better = (a: number, b: number): boolean => (direction === 'lower' ? a < b : a > b)
  let top = rows[0]
  for (const r of rows) if (better(r.value, top.value)) top = r
  if (top.id !== id) return null
  const rest = rows.filter((r) => r !== top)
  let second = rest[0] ?? null
  for (const r of rest) if (second && better(r.value, second.value)) second = r
  if (second && !better(top.value, second.value)) return null
  return { value: top.value, second: second?.value ?? null, secondId: second?.id ?? null }
}

/**
 * The words of a league lead, naming the league as the app does: "Leads the NBA". The college leagues
 * rank only their Division I players and teams (D40), so theirs lead Division I.
 */
export const leadWords = (league: Pick<League, 'name' | 'divisionIOnly'>): string =>
  league.divisionIOnly ? 'Leads Division I' : `Leads the ${league.name}`

// ---- Which one, where only one fits ----

export type MarkKind = 'career-high' | 'leads'

/**
 * The one mark a favourite's card on the home has room for: a career high in their last game comes
 * before a league lead.
 */
export function cardMark<T, U>(lastGameHigh: T | null, lead: U | null): T | U | null {
  return lastGameHigh ?? lead ?? null
}

// ---- The reads (through the worker, after the page's own) ----

/**
 * The league's best rows on one metric in a whole-season scope, best first: enough to see the first
 * and whether the second ties it. Players keep to the qualified (the metric's own minimum); teams have
 * no sample rule. Ranks are not asked: the order is the answer.
 */
export function leaderQuery(
  entity: 'player' | 'team',
  metric: string,
  scope: StatsScope,
  mode: BoardMode,
  byId: ReadonlyMap<string, MetricInfo>
): StatsQuery {
  return {
    entity,
    metrics: [metric],
    scope: {
      ...queryScope(scope, entity),
      ...(entity === 'player' ? { qualifiedOnly: true } : {})
    },
    transform: mode,
    sort: { metric, dir: bestFirst(byId.get(metric)) },
    limit: 5,
    ranks: false
  }
}

/** A scope a league lead or a season's career high can be said in: a whole season, no range. */
export const wholeSeason = (scope: StatsScope): boolean => scope.range.kind === 'season'

/** A player's whole seasons of the scope's season type up to its season, one line a season. */
export function seasonsQuery(
  player: string,
  metrics: readonly string[],
  seasons: readonly number[],
  scope: StatsScope,
  mode: BoardMode
): StatsQuery {
  return {
    entity: 'player',
    metrics: [...metrics, 'min'],
    scope: {
      seasons: seasons.filter((s) => s <= scope.season),
      gameTypes: queryScope(scope, 'player').gameTypes,
      players: [player]
    },
    groupBy: ['season'],
    transform: mode,
    sort: { metric: 'min', dir: 'desc' },
    limit: 100,
    ranks: false
  }
}

/** The lines of one metric from `seasonsQuery`'s answer. */
export const seasonLines = (result: StatsResult | null, metric: string): SeasonLine[] =>
  (result?.rows ?? []).map((r) => ({
    season: Number(r.group.season),
    value: r.values[metric]?.value ?? null,
    qualified: r.values[metric]?.qualified ?? false,
    games: r.games,
    sample: r.values[metric]?.sample ?? null
  }))

/**
 * A team's games in a season of one season type, from the seasons list (each game has two teams):
 * the regular season, or every counted game (all but the All-Star game and the preseason).
 */
export function teamGamesIn(
  season: StatsSeason | undefined,
  type: 'regular' | 'counted'
): number | null {
  if (!season || season.teams.length === 0) return null
  const games = season.types
    .filter((t) => (type === 'regular' ? t.type === 'regular' : CAREER(t.type)))
    .reduce((n, t) => n + t.games, 0)
  return games > 0 ? (games * 2) / season.teams.length : null
}

/**
 * Whether a season still being played already meets the whole season's minimum, not the minimum scaled
 * to its games so far (the manager's ruling of 2026-12-05): sixteen games are not a season to set a
 * career high against whole ones, and in October a scaled count would mark two games. `fullGames` is a
 * team's games in a whole season (the last finished one's). A count of games is held against the games
 * a whole season asks (58 of 82, or the league's share); a sample against the catalogue's count over a
 * whole season. A metric qualified another way waits for its season to end.
 */
export function meetsWholeSeason(
  line: SeasonLine,
  info: Pick<MetricInfo, 'qualifyBy' | 'minSample' | 'minPerGame'> | undefined,
  league: Pick<League, 'gamesRule' | 'minimumsGames'>,
  fullGames: number | null
): boolean {
  if (!line.qualified || !info || fullGames === null || info.minSample === undefined) return false
  if (info.minPerGame !== undefined) return false
  if (info.qualifyBy === 'games')
    return (line.games ?? 0) >= gamesToQualifyIn(league as League, fullGames, info.minSample)
  if (info.qualifyBy !== undefined) return false
  return (line.sample ?? 0) >= Math.round((info.minSample * fullGames) / league.minimumsGames)
}

/**
 * The lines a season figure's career high is judged on: a finished season as qualified on its own
 * games; the season still being played (`running`) only where it meets the whole season's minimum.
 */
export const wholeSeasonLines = (
  lines: readonly SeasonLine[],
  running: number | null,
  meets: (line: SeasonLine) => boolean
): SeasonLine[] => lines.map((l) => (l.season === running ? { ...l, qualified: meets(l) } : l))

/** The headline figure a favourite's card can name a league lead on, in this order. */
export const CARD_LEADS = ['pts', 'reb', 'ast', 'ts_pct'] as const

/** A favourite's league lead for their card: the first of `metrics` they lead the league on. */
export function cardLead(
  results: readonly (StatsResult | null)[],
  metrics: readonly string[],
  id: string,
  byId: ReadonlyMap<string, MetricInfo>
): { metric: string; lead: Lead } | null {
  for (let i = 0; i < metrics.length; i++) {
    const lead = leadsLeague(
      results[i] ?? null,
      id,
      metrics[i],
      byId.get(metrics[i])?.direction ?? 'neutral'
    )
    if (lead) return { metric: metrics[i], lead }
  }
  return null
}

/**
 * A statistic named in a mark on a card: its name where short ("points"), else its short form ("TS%"),
 * so "Leads Division I in …" fits a card at 1280 px.
 */
export function markName(info: { label: string; short?: string } | undefined, id: string): string {
  if (!info) return id
  return info.label.length <= 12 ? info.label.toLowerCase() : (info.short ?? info.label)
}
