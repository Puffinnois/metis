import { countOf } from '@shared/stats/highs'
import { gamesToQualifyIn, seasonGamesIn, type League } from '@shared/leagues'
import { sampleLabel } from '@shared/stats/samples'
import type {
  BoardMode,
  GameCount,
  GameType,
  LeaderboardBoard,
  MetricInfo,
  StatsCareerStart,
  StatsGameGap,
  StatsPlayerGame,
  StatsQuery,
  StatsResult
} from '@shared/stats/types'
import {
  bestFirst,
  defaultBoard,
  leaderboardQuery,
  leaderRows,
  PLAYER_TABS,
  TEAM_TABS
} from '@/lib/stats/leaderboard'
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

/** The class a college roster gives a player in their first college season. */
const FRESHMAN = 'Fr.'

/**
 * Whether the data shows where the player's career in this league began, so that it holds all of it
 * (the manager's rulings of 2026-12-05). A missing mark is fine; a false one is a fault, so a career
 * is whole only where something published proves its start:
 * - a league with no seasons before the data's first (the WNBA, which began in 1997): always;
 * - the colleges: a freshman, for Division I teams only, on no roster before, in a first season in the data after the
 *   data's first (2022-23 or later). 2020-21 did not count against eligibility, so a "Fr." of 2021-22
 *   may have played the season before the data; a transfer from a junior college, Division II or
 *   abroad, a freshman of a team outside Division I seen only against Division I sides, or a class
 *   not published, and nothing is marked;
 * - the NBA: a draft year no earlier than the year before the data's first season (a 1993 draftee
 *   could not have played before 1993-94; the attributes give the latest draft, and a player who has
 *   played is not drafted again), or the roster's experience of 0, a rookie, in their first season in
 *   the data. Neither, and nothing is marked: the first game's season proves
 *   nothing (Michael Jordan's first game here is in 1994-95; he sat out 1993-94).
 */
export function wholeCareer(
  games: readonly StatsPlayerGame[],
  start: StatsCareerStart,
  league: Pick<League, 'firstSeason' | 'playedBefore' | 'divisionIOnly'>
): boolean {
  if (games.length === 0) return false
  if (!league.playedBefore) return true
  if (league.divisionIOnly)
    // A roster row before the first game (injured in 2021-22 after Division I games in 2020-21) may
    // hide games before the data: refused.
    return (
      start.class === FRESHMAN &&
      start.divisionI === true &&
      start.rosteredBefore === false &&
      start.firstSeason !== null &&
      start.firstSeason > league.firstSeason
    )
  return (
    (start.draftYear !== null && start.draftYear >= league.firstSeason - 1) ||
    start.experience === 0
  )
}

export interface GameHigh {
  count: HighCount
  value: number
  /** The best of their earlier games of the same season type, which this one is above. */
  before: number
  /** How many earlier games of the same type it is above. */
  of: number
  /** The date of the earlier best (its latest game, where several share it). */
  beforeDate: string
}

const byDate = <T extends { date: string }>(a: T, b: T): number =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : 0

/**
 * Each game's career highs: a count strictly above every earlier game of theirs of the same season
 * type (regular against regular, playoffs against playoffs; no other type is marked), not within their
 * first `FIRST_GAMES` career games, and only where the data holds their whole career (`whole`). A tie
 * is not a high, and neither is a count where an earlier game of the type lacks it, or after a game of
 * their team's of the type with no box score (`gaps`): nobody can say it was not higher. Gaps unknown
 * (null) mark nothing. The games are put in order here (date, then id), whatever order they are handed
 * in.
 */
export function careerHighGames(
  games: readonly StatsPlayerGame[],
  whole: boolean,
  gaps: readonly StatsGameGap[] | null = []
): Map<string, GameHigh[]> {
  const out = new Map<string, GameHigh[]>()
  if (!whole || gaps === null) return out
  const ordered = [...games].sort(
    (a, b) => byDate(a, b) || (a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0)
  )
  // Per type and count: the best so far and when, how many games, and whether every one had the count.
  const best = new Map<string, { max: number; at: string; n: number; known: boolean }>()
  // A gap on a game's day or before it counts as earlier: the safe side.
  const pending = [...gaps].sort(byDate)
  let career = 0
  for (const g of ordered) {
    while (pending.length && pending[0].date <= g.date) {
      const gap = pending.shift() as StatsGameGap
      for (const count of HIGH_COUNTS) {
        const key = `${gap.gameType}|${count}`
        const was = best.get(key) ?? { max: -Infinity, at: '', n: 0, known: true }
        best.set(key, { ...was, known: false })
      }
    }
    if (!CAREER(g.gameType)) continue
    career++
    if (!KEPT.includes(g.gameType)) continue
    const highs: GameHigh[] = []
    for (const count of HIGH_COUNTS) {
      const key = `${g.gameType}|${count}`
      const was = best.get(key) ?? { max: -Infinity, at: '', n: 0, known: true }
      const v = countOf(g, count)
      if (v !== null && career > FIRST_GAMES && was.n > 0 && was.known && v > was.max) {
        highs.push({ count, value: v, before: was.max, of: was.n, beforeDate: was.at })
      }
      best.set(key, {
        max: v === null ? was.max : Math.max(was.max, v),
        at: v !== null && v >= was.max ? g.date : was.at,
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
 * A season figure's career high: `season`'s line qualified and better than every earlier qualified
 * season of theirs (at least one) by a gap that shows at the precision the figure is shown at
 * (`shown`, the page's own format: 33.46 against 33.44 both read 33.5, a tie), on a metric whose better
 * side the catalogue states, and only where the data holds their whole career (`wholeCareer`). The
 * lines are the player's whole seasons of one season type, each in the same transform.
 */
export function careerHighSeason(
  lines: readonly SeasonLine[],
  season: number,
  direction: MetricInfo['direction'],
  whole: boolean,
  shown: (v: number) => string = String
): SeasonHigh | null {
  if (direction === 'neutral' || lines.length === 0 || !whole) return null
  const now = lines.find((l) => l.season === season)
  if (!now || !now.qualified || now.value === null) return null
  const better = (a: number, b: number): boolean => (direction === 'lower' ? a < b : a > b)
  const earlier = lines.filter((l) => l.season < season && l.qualified && l.value !== null)
  if (earlier.length === 0) return null
  let top = earlier[0]
  for (const l of earlier) if (better(l.value as number, top.value as number)) top = l
  if (!better(now.value, top.value as number)) return null
  if (shown(now.value) === shown(top.value as number)) return null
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
 * The board a lead is read from: the leaderboard's own (All players, or the teams' first tab) with
 * the one metric as its column and sort, qualified rows only, so the lead is the board's first ranked
 * row by the board's own code (`leaderboardQuery`, `leaderRows`): the tab's minutes held for a metric
 * without a qualifier of its own, the colleges' Division I rows.
 */
export function leadBoard(
  entity: 'player' | 'team',
  metric: string,
  mode: BoardMode,
  byId: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  const tab = (entity === 'player' ? PLAYER_TABS : TEAM_TABS)[0].id
  return {
    ...defaultBoard(entity, tab, byId),
    columns: [metric],
    sort: { by: metric, dir: bestFirst(byId.get(metric)) },
    mode,
    qualifiedOnly: true
  }
}

/**
 * Whether `id` leads the league on `metric`: the first ranked row of the board (`leadBoard`), alone
 * at the precision the figure is shown at (`shown`), on a metric whose better side the catalogue
 * states (most turnovers leads nothing). A tie, or a gap that does not show, is not a lead; nor is a
 * first row whose second the answer does not reach.
 */
export function leadsLeague(
  result: StatsResult | null,
  board: LeaderboardBoard,
  id: string,
  direction: MetricInfo['direction'],
  shown: (v: number) => string = String
): Lead | null {
  if (!result || direction === 'neutral') return null
  const metric = board.sort.by
  const rows = leaderRows(result, board, '')
    .map((r) => ({ id: r.id, value: r.values[metric]?.value ?? null }))
    .filter((r): r is { id: string; value: number } => r.value !== null && !Number.isNaN(r.value))
  const [top, second] = rows
  if (!top || top.id !== id) return null
  // The only standing row of a partial answer: a second may stand past it.
  if (!second && result.total > result.rows.length) return null
  if (second) {
    const better = direction === 'lower' ? top.value < second.value : top.value > second.value
    if (!better || shown(top.value) === shown(second.value)) return null
  }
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

/** The board's own query for a lead (`leadBoard`): the same rows the leaderboard ranks. */
export const leaderQuery = (
  board: LeaderboardBoard,
  scope: StatsScope,
  byId: ReadonlyMap<string, MetricInfo>
): StatsQuery => leaderboardQuery(board, scope, byId)

/** A scope a season's career high can be said in: a whole season, no range. */
export const wholeSeason = (scope: StatsScope): boolean => scope.range.kind === 'season'

/**
 * A scope a league lead can be said in: a whole season of the league's own counted season type (the
 * regular season, or every counted game in the colleges, D45). Never the playoffs, the play-in, a cup
 * final, an All-Star scope or a tournament: leading those is not leading the league.
 */
export const leadScope = (scope: StatsScope, league: Pick<League, 'defaultType'>): boolean =>
  wholeSeason(scope) && scope.seasonType === league.defaultType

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
 * Whether a season still being played already meets the whole season's minimum, not the minimum scaled
 * to its games so far (the manager's ruling of 2026-12-05): sixteen games are not a season to set a
 * career high against whole ones, and in October a scaled count would mark two games. `fullGames` is a
 * team's games in a whole season of the running season's own length (`seasonGamesIn`, not the last
 * season's, which after a shortened season would set the bar too low). A count of games is held against the games a
 * whole season asks (58 of 82, or the league's share); a sample against the catalogue's count over a
 * whole season, a count of minutes scaled to the league's game length as the engine scales it (40
 * over 48 in a 40-minute league). A metric qualified another way waits for its season to end.
 */
export function meetsWholeSeason(
  line: SeasonLine,
  info: Pick<MetricInfo, 'qualifyBy' | 'minSample' | 'minPerGame' | 'sampleLabel'> | undefined,
  league: Pick<League, 'gamesRule' | 'minimumsGames' | 'gameMinutes' | 'minimumsMinutes'>,
  fullGames: number | null
): boolean {
  if (!line.qualified || !info || fullGames === null || info.minSample === undefined) return false
  if (info.minPerGame !== undefined) return false
  if (info.qualifyBy === 'games')
    return (line.games ?? 0) >= gamesToQualifyIn(league as League, fullGames, info.minSample)
  if (info.qualifyBy !== undefined) return false
  const minutes =
    info.sampleLabel === sampleLabel('minutes') ? league.gameMinutes / league.minimumsMinutes : 1
  return (
    (line.sample ?? 0) >= Math.round((info.minSample * fullGames) / league.minimumsGames) * minutes
  )
}

/**
 * The lines a season figure's career high is judged on: a finished season as qualified on its own
 * games; the season still being played (`running`) only where it meets the whole season's minimum.
 */
/**
 * The games a whole season of the running season's own length gives a team (`seasonGamesIn`, the
 * running season's, never the last one's), for `meetsWholeSeason`; null where no season is running.
 * Null in the colleges too: a college season runs to 33 to 40 games by how deep a team goes, against its 31-game model, so a
 * running one is never judged and gets no career high (the manager's ruling of 2026-12-05).
 */
export const runningSeasonGames = (league: League, running: number | null): number | null =>
  running === null || league.divisionIOnly ? null : seasonGamesIn(league, running)

export const wholeSeasonLines = (
  lines: readonly SeasonLine[],
  running: number | null,
  meets: (line: SeasonLine) => boolean
): SeasonLine[] => lines.map((l) => (l.season === running ? { ...l, qualified: meets(l) } : l))

/** The headline figure a favourite's card can name a league lead on, in this order. */
export const CARD_LEADS = ['pts', 'reb', 'ast', 'ts_pct'] as const

/**
 * A favourite's league lead for their card: the first of `metrics` they lead the league on, each read
 * from its own board (`leadBoard`, per game) and shown as `shown` writes it.
 */
export function cardLead(
  results: readonly (StatsResult | null)[],
  metrics: readonly string[],
  id: string,
  byId: ReadonlyMap<string, MetricInfo>,
  shown: (metric: string) => (v: number) => string = () => String
): { metric: string; lead: Lead } | null {
  for (let i = 0; i < metrics.length; i++) {
    const lead = leadsLeague(
      results[i] ?? null,
      leadBoard('player', metrics[i], 'perGame', byId),
      id,
      byId.get(metrics[i])?.direction ?? 'neutral',
      shown(metrics[i])
    )
    if (lead) return { metric: metrics[i], lead }
  }
  return null
}

/**
 * Whether the home's card can carry a lead: the home's scope (a whole season of the league's own
 * type, as the cards read it) is the season of the game the card shows. A card showing last season's
 * game under this season's scope, or the reverse, names no lead.
 */
export const cardLeadsIn = (scopeSeason: number, gameSeason: number | null): boolean =>
  gameSeason !== null && gameSeason === scopeSeason

/**
 * A statistic named in a mark on a card: its name where short ("points"), else its short form ("TS%"),
 * so "Leads Division I in …" fits a card at 1280 px.
 */
export function markName(info: { label: string; short?: string } | undefined, id: string): string {
  if (!info) return id
  return info.label.length <= 12 ? info.label.toLowerCase() : (info.short ?? info.label)
}
