import { nameMatches, spacedKey } from '@/lib/stats/playerSearch'
import { coverageReason } from '@shared/stats/coverage'
import { currentLeague, seasonLabel } from '@/lib/stats/league'
import type {
  BoardMode,
  MetricInfo,
  StatsGame,
  StatsPlayerInfo,
  StatsQuery,
  StatsResult,
  StatsRow,
  StatsSeason
} from '@shared/stats/types'
import { OLD_PLAYER_TABS, type CategoryTab } from './categoryPage'
import type { ChartPoint, ChartSeries, SectionDef, SectionView } from './dashboard'
import { cellTitle, fmtClock, fmtStat, heatOf, ordinal, type Heat } from './format'
import {
  bestFirst,
  engineRanksFor,
  ownQualifiers,
  qualifies,
  qualifiesFor,
  rankWithinTab,
  ROW_LIMIT,
  rowQualifies,
  searchKey,
  tabOf
} from './leaderboard'
import { rankFiltered } from './filters'
import { queryScope, shortDay, type StatsScope } from './scope'

/** The player dashboard: a rail to pick from, a header, and one set of tabs for every position. */

/**
 * A tab of the player page: Overview, a category (`cat:shooting`, D52), or one of the views of the
 * player that are no category: the game log, splits, on/off and profile.
 */
export type PlayerTab = 'overview' | 'on_off' | 'log' | 'highs' | 'splits' | 'profile' | CategoryTab

/** The page's own tabs; the categories the league has follow in a strip of their own. */
export const PLAYER_DASH_TABS: { id: PlayerTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'log', label: 'Game log' },
  { id: 'highs', label: 'Highs' },
  { id: 'splits', label: 'Splits' },
  { id: 'on_off', label: 'On/off' },
  { id: 'profile', label: 'Profile' }
]

/** A tab as asked for: a category's, or one of the page's own; an old tab id reads as its category. */
export function playerTabOf(asked: string): PlayerTab {
  if (asked.startsWith('cat:')) return asked as CategoryTab
  return OLD_PLAYER_TABS[asked] ?? (asked as PlayerTab)
}

/** The page's own tab whose metrics are sections: On/off (the categories have their own). */
type SectionTab = 'on_off'

export const TAB_SECTIONS: Record<SectionTab, SectionDef[]> = {
  on_off: [
    {
      title: 'On and off the floor',
      note: 'From the play by play, {from:onc_min} on',
      metrics: [
        'onc_min',
        'onc_poss',
        'onc_plus_minus',
        'onc_pace',
        'onc_ortg',
        'onc_drtg',
        'onc_net',
        'offc_ortg',
        'offc_drtg',
        'offc_net',
        'onoff_ortg',
        'onoff_drtg',
        'onoff_net'
      ]
    },
    {
      title: 'Actual on court, beside the estimates',
      note: 'Counted while on the floor; the estimates use minutes',
      metrics: [
        'onc_usg_pct',
        'usg_pct',
        'onc_ast_pct',
        'ast_pct',
        'onc_orb_pct',
        'orb_pct',
        'onc_drb_pct',
        'drb_pct',
        'onc_trb_pct',
        'trb_pct',
        'onc_stl_pct',
        'stl_pct',
        'onc_blk_pct',
        'blk_pct'
      ]
    },
    {
      title: 'The team on the floor',
      metrics: ['onc_efg_pct', 'onc_opp_efg_pct', 'onc_tm_tov_pct', 'onc_tm_orb_pct']
    }
  ]
}

export const OVERVIEW_SECTION: SectionDef = {
  title: 'Percentile rankings',
  metrics: [
    'pts',
    'reb',
    'ast',
    'stl',
    'blk',
    'tov',
    'ts_pct',
    'efg_pct',
    'fg3_pct',
    'usg_pct',
    'ast_pct',
    'trb_pct',
    'gmsc',
    'pie',
    'per',
    'ws',
    'bpm',
    'vorp',
    'plus_minus'
  ]
}

/**
 * The six bars above a player's tabs (T1906): the counting three, their shooting, their share of the
 * team's plays and one all-in-one, each in every league's catalogue (BPM and VORP are not in the
 * WNBA's or the colleges'). All in the Overview's rankings, so the one read answers both.
 */
export const GLANCE = ['pts', 'reb', 'ast', 'ts_pct', 'usg_pct', 'per']

/** The lines of the rankings above the tabs, in `GLANCE`'s order. */
export function glanceLines<T extends { metric: string }>(lines: readonly T[]): T[] {
  return GLANCE.map((id) => lines.find((l) => l.metric === id)).filter((l): l is T => !!l)
}

/** The four big numbers of the Overview: they are all in its rankings, so one query answers both. */
export const TILES = ['pts', 'reb', 'ast', 'ts_pct']

/** The rail's positions; `ALL` is the whole league. */
export const RAIL_POSITIONS = ['ALL', 'G', 'F', 'C'] as const
export type RailPosition = (typeof RAIL_POSITIONS)[number]

/** A player's percentiles are read among the qualified players of their own position. */
const poolTab = (position: string | null): ReturnType<typeof tabOf> =>
  tabOf('player', position ?? 'ALL')

/** Whether `positionQuery` filters its pool on this position: a guard, forward or centre. */
export const byPosition = (position: string | null): position is 'G' | 'F' | 'C' =>
  position === 'G' || position === 'F' || position === 'C'

/** Every player of a position, for ranks. The rail and the leaderboards qualify the same way. */
export function positionQuery(
  metrics: string[],
  position: string | null,
  scope: StatsScope,
  mode: BoardMode
): StatsQuery {
  const all = metrics.includes('min') ? metrics : [...metrics, 'min']
  return {
    entity: 'player',
    metrics: all,
    scope: {
      ...queryScope(scope, 'player'),
      ...(byPosition(position) ? { positions: [position] } : {})
    },
    transform: mode,
    sort: { metric: 'min', dir: 'desc' },
    limit: ROW_LIMIT,
    ...engineRanks(position)
  }
}

/**
 * A college season holds about 5,000 players against a fetch of 1,000, too few to rank among on the
 * client: the engine ranks among every row the position's qualifier admits (`rankAmong`), as the
 * boards do, and counts each pool (`poolSizes`) for the page's line. The NBA and WNBA ask as before.
 */
const engineRanks = (position: string | null): Partial<StatsQuery> => {
  const tab = poolTab(position)
  return engineRanksFor(tab) ? { rankAmong: tab.qualifier, poolSizes: true } : {}
}

/** The pool ranked among those who qualify: the engine's figures where it ranked them. */
export const rankedPool = (result: StatsResult, position: string | null): StatsResult =>
  engineRanksFor(poolTab(position)) ? result : rankWithinTab(result, poolTab(position))

/**
 * How many rows a player is ranked against: those of the position who qualify on the row qualifier.
 * Where the engine ranked them, its count of that pool, since the fetch holds only some of them.
 */
export function poolSize(result: StatsResult, position: string | null): number {
  const tab = poolTab(position)
  if (engineRanksFor(tab)) {
    const ranked = result.rows.find(
      (r) => r.position === position && typeof r.values[tab.qualifier]?.pool === 'number'
    )
    return ranked?.values[tab.qualifier].pool ?? 0
  }
  return result.rows.filter((r) => qualifies(r, tab)).length
}

/** The player in scope: their position that season, team, games and whether they qualify. */
export function selfQuery(player: string, scope: StatsScope): StatsQuery {
  return {
    entity: 'player',
    metrics: ['min'],
    scope: { ...queryScope(scope, 'player'), players: [player] },
    limit: 1
  }
}

export interface TileView {
  metric: string
  label: string
  value: string
  /** "92nd": the percentile, when they qualify. */
  chip: string | null
  tone: 'good' | 'bad' | 'mid'
  title: string
}

export function tileViews(
  result: StatsResult,
  id: string,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  position: string | null,
  /** The count the page's line gives (`cellTitle`). */
  line?: number
): TileView[] {
  const row = result.rows.find((r) => r.id === id)
  return TILES.map((metric) => {
    const info = byId.get(metric)
    const v = row?.values[metric]
    const p = v?.percentile ?? null
    return {
      metric,
      label: info?.label ?? metric,
      value: fmtStat(v?.value ?? null, info ?? { unit: 'number', decimals: 1 }, mode),
      chip: p === null ? null : ordinal(p),
      tone: p === null ? 'mid' : p >= 75 ? 'good' : p <= 25 ? 'bad' : 'mid',
      title: v && info ? cellTitle(v, info, position, line) : ''
    }
  })
}

const RAIL_METRICS = [
  'pts',
  'reb',
  'ast',
  'stl',
  'blk',
  'fg3m',
  'min',
  'ts_pct',
  'efg_pct',
  'fg_pct',
  'fg3_pct',
  'ft_pct',
  'usg_pct',
  'ast_pct',
  'trb_pct',
  'gmsc',
  'plus_minus'
]

/** What the rail can rank by. */
export function railMetrics(
  byId: ReadonlyMap<string, MetricInfo>
): { value: string; label: string }[] {
  return RAIL_METRICS.filter((id) => byId.has(id)).map((id) => ({
    value: id,
    label: byId.get(id)?.label ?? id
  }))
}

export function railQuery(
  position: RailPosition,
  team: string | null,
  metric: string,
  scope: StatsScope,
  mode: BoardMode,
  byId: ReadonlyMap<string, MetricInfo>
): StatsQuery {
  const tab = poolTab(null)
  return {
    entity: 'player',
    metrics: metric === 'min' ? ['min'] : [metric, 'min'],
    scope: {
      ...queryScope(scope, 'player'),
      ...(position === 'ALL' ? {} : { positions: [position] }),
      ...(team ? { teams: [team] } : {})
    },
    transform: mode,
    sort: { metric, dir: bestFirst(byId.get(metric)) },
    limit: ROW_LIMIT,
    // The colleges: the shading reads the engine's percentiles among every qualified row (`rankAmong`).
    ...(engineRanksFor(tab) ? { rankAmong: tab.qualifier } : {})
  }
}

export interface RailRow {
  id: string
  name: string
  team: string | null
  position: string | null
  /** Among those who qualify; null below the sample. */
  rank: number | null
  value: string
  heat: Heat
  title: string
}

/**
 * The rail's rows: those who qualify, best first. A search finds anyone in scope, and the player on
 * screen is listed however far below the sample they are.
 */
export function railRows(
  result: StatsResult,
  metric: string,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  search: string,
  selected: string | null,
  /**
   * Given when `result` is the rail's filtered answer: the unfiltered one. A row that passes keeps the
   * shading it has in the whole rail (D51), and the places count the rows that pass, 1 to n.
   */
  whole?: StatsResult | null
): RailRow[] {
  const tab = poolTab(null)
  // The places count the qualified rows listed, best first; the shading is the engine's in the colleges.
  const ranked =
    whole !== undefined
      ? rankFiltered(result, whole, tab, engineRanksFor(tab))
      : engineRanksFor(tab)
        ? result
        : rankWithinTab(result, tab)
  const info = byId.get(metric)
  const needle = searchKey(search.trim())
  // A metric with the NBA's minimum lists who qualifies for it, not who has the minutes (D33).
  const own = ownQualifiers(result)
  let place = 0
  return ranked.rows.flatMap((r) => {
    const ok = rowQualifies(r, tab, metric, own)
    const rank = ok ? ++place : null
    if (
      needle ? !nameMatches(searchKey(r.name), spacedKey(r.name), needle) : !ok && r.id !== selected
    )
      return []
    const v = r.values[metric]
    return [
      {
        id: r.id,
        name: r.name,
        team: r.team,
        position: r.position,
        rank,
        value: fmtStat(v?.value ?? null, info ?? { unit: 'number', decimals: 1 }, mode),
        heat: info && !info.unranked ? heatOf(v?.percentile ?? null, info.direction) : 'n',
        title: v && info ? cellTitle(v, info, r.position) : ''
      }
    ]
  })
}

/** The dashboard's first player: whoever leads the league in scoring per game in scope. */
export function defaultPlayer(result: StatsResult | null): string | null {
  if (!result) return null
  const tab = poolTab(null)
  const own = ownQualifiers(result)
  return (result.rows.find((r) => rowQualifies(r, tab, 'pts', own)) ?? result.rows[0])?.id ?? null
}

/** "LeBron" and "James"; a single name goes on the big line. */
export function splitName(name: string): { first: string; last: string } {
  const at = name.indexOf(' ')
  return at < 0 ? { first: '', last: name } : { first: name.slice(0, at), last: name.slice(at + 1) }
}

const titleCase = (text: string): string =>
  text.toLowerCase().replace(/(^|\s)([a-z])/g, (_, gap: string, c: string) => gap + c.toUpperCase())

/** The header's small print: number, size, birth date, school, career. What is unknown is left out. */
export function playerFacts(info: StatsPlayerInfo): string[] {
  const first = info.seasons[0]
  const last = info.seasons.at(-1)
  const size = [info.height, info.weight ? `${info.weight} lb` : null].filter(Boolean).join(', ')
  return [
    info.number ? `#${info.number}` : null,
    size || null,
    info.birthDate ? `Born ${titleCase(info.birthDate)}` : null,
    info.school,
    first && last
      ? first === last
        ? seasonLabel(first)
        : `${seasonLabel(first)} to ${seasonLabel(last)}`
      : null
  ].filter((x): x is string => x !== null)
}

/** The columns of the season and career table. */
export const LINE_METRICS = [
  'gs',
  'min',
  'pts',
  'reb',
  'ast',
  'stl',
  'blk',
  'tov',
  'fg_pct',
  'fg3_pct',
  'ft_pct',
  'ts_pct',
  'plus_minus',
  'per',
  'ws',
  'bpm'
]

/**
 * Read beside the line, not shown as columns: they list a season the player missed whole (Plan T1206),
 * which has no line, with its games out.
 */
export const CAREER_OUT = ['games_out_injury', 'games_out_other']

/** The scope's game types over a career: its range belongs to one season, so it is left out. */
export function careerQuery(
  player: string,
  seasons: number[],
  scope: StatsScope,
  mode: BoardMode,
  bySeason: boolean
): StatsQuery {
  return {
    entity: 'player',
    metrics: [...LINE_METRICS, ...CAREER_OUT],
    scope: {
      seasons,
      gameTypes: queryScope(scope, 'player').gameTypes,
      players: [player]
    },
    ...(bySeason ? { groupBy: ['season' as const] } : {}),
    transform: mode,
    sort: { metric: 'pts', dir: 'desc' },
    limit: 100
  }
}

export interface LineRow {
  key: string
  label: string
  team: string | null
  games: string
  cells: { text: string; title: string }[]
  /** A season inside the career with no games in the scope's type. */
  gap: boolean
  /** A season with no games and games out listed: "Out 72 games", with the reasons in `outTitle`. */
  out?: string
  outTitle?: string
}

/** A missed season's games out, in words: the total, then each reason that has any. */
function outWords(row: StatsRow): Pick<LineRow, 'out' | 'outTitle'> {
  const injury = row.values.games_out_injury?.value ?? 0
  const other = row.values.games_out_other?.value ?? 0
  const total = injury + other
  if (total <= 0) return {}
  const parts = [
    injury > 0 ? `${injury} for an injury or illness` : null,
    other > 0 ? `${other} for other reasons` : null
  ].filter((x): x is string => x !== null)
  return {
    out: `Out ${total} ${total === 1 ? 'game' : 'games'}`,
    outTitle: `Listed Out of ${parts.join(' and ')} on the NBA's injury reports. No games played.`
  }
}

function lineCells(
  row: StatsRow | undefined,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  season: number | null
): LineRow['cells'] {
  return LINE_METRICS.map((id) => {
    const info = byId.get(id)
    const v = row?.values[id]?.value ?? null
    return {
      text: fmtStat(v, info ?? { unit: 'number', decimals: 1 }, mode),
      // A stat that did not exist that season says so; a season's zero attempts just read as a dash.
      title:
        v === null && season !== null && info
          ? (coverageReason(info, [season], currentLeague()) ?? '')
          : ''
    }
  })
}

/**
 * Oldest first. A season inside the career with no games says so, instead of closing the gap; one
 * missed whole, with games out listed, says how many and has no stats, never zeros (Plan T1206).
 */
export function careerRows(
  bySeason: StatsResult | null,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode
): LineRow[] {
  const rows = new Map(
    (bySeason?.rows ?? []).map((r) => [Number(r.group.season), r] as [number, StatsRow])
  )
  if (rows.size === 0) return []
  const seasons = [...rows.keys()]
  const out: LineRow[] = []
  for (let s = Math.min(...seasons); s <= Math.max(...seasons); s++) {
    const r = rows.get(s)
    const played = r !== undefined && !r.noLine
    out.push({
      key: String(s),
      label: seasonLabel(s),
      team: r?.team ?? null,
      games: played ? String(r.games) : '0',
      cells: played ? lineCells(r, byId, mode, s) : [],
      gap: !played,
      ...(r && !played ? outWords(r) : {})
    })
  }
  return out
}

/**
 * The career line. A stat that starts after the career did would divide by games it was not recorded
 * in, so its average is left out and says why; its total stands, and says from when.
 */
export function careerTotal(
  total: StatsResult | null,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  firstPlayed: number | null
): LineRow | null {
  const r = total?.rows[0]
  // A career of games out and no game played has no line to total.
  if (!r || r.noLine) return null
  const partial = (id: string): boolean => {
    const info = byId.get(id)
    return !!info && firstPlayed !== null && info.firstSeason > firstPlayed
  }
  return {
    key: 'career',
    label: 'Career',
    team: null,
    games: fmtStat(r.games, { unit: 'count', decimals: 0 }),
    cells: lineCells(r, byId, mode, null).map((c, i) => {
      const id = LINE_METRICS[i]
      if (!partial(id)) return c
      const since = seasonLabel(byId.get(id)?.firstSeason ?? 0)
      return mode === 'raw'
        ? { text: c.text, title: `From ${since} only.` }
        : { text: '—', title: `Recorded from ${since}, so a career average would not be exact.` }
    }),
    gap: false
  }
}

/* ------------------------------ Game log ------------------------------ */

export const LOG_METRICS = [
  'gs',
  'min',
  'pts',
  'fgm',
  'fga',
  'fg_pct',
  'fg3m',
  'fg3a',
  'fg3_pct',
  'ftm',
  'fta',
  'ft_pct',
  'oreb',
  'dreb',
  'reb',
  'ast',
  'stl',
  'blk',
  'tov',
  'pf',
  'plus_minus',
  'gmsc'
]

/** A column of the log: one metric, or made and attempted written together. */
export const LOG_COLUMNS: { label: string; metric?: string; pair?: [string, string] }[] = [
  { label: 'MIN', metric: 'min' },
  { label: 'PTS', metric: 'pts' },
  { label: 'REB', metric: 'reb' },
  { label: 'AST', metric: 'ast' },
  { label: 'STL', metric: 'stl' },
  { label: 'BLK', metric: 'blk' },
  { label: 'FG', pair: ['fgm', 'fga'] },
  { label: 'FG%', metric: 'fg_pct' },
  { label: '3P', pair: ['fg3m', 'fg3a'] },
  { label: '3P%', metric: 'fg3_pct' },
  { label: 'FT', pair: ['ftm', 'fta'] },
  { label: 'FT%', metric: 'ft_pct' },
  { label: 'OREB', metric: 'oreb' },
  { label: 'DREB', metric: 'dreb' },
  { label: 'TOV', metric: 'tov' },
  { label: 'PF', metric: 'pf' },
  { label: '+/-', metric: 'plus_minus' },
  { label: 'GmSc', metric: 'gmsc' }
]

/** Each game in scope, as recorded. */
export function logQuery(player: string, scope: StatsScope): StatsQuery {
  return {
    entity: 'player',
    metrics: LOG_METRICS,
    scope: { ...queryScope(scope, 'player'), players: [player] },
    groupBy: ['game'],
    transform: 'raw',
    sort: { metric: 'pts', dir: 'desc' },
    limit: 300
  }
}

/** The same games as one line: what the log must add up to. */
export function logTotalQuery(player: string, scope: StatsScope): StatsQuery {
  return {
    entity: 'player',
    metrics: LOG_METRICS,
    scope: { ...queryScope(scope, 'player'), players: [player] },
    transform: 'raw',
    limit: 1
  }
}

const count = (x: number | null | undefined): string =>
  x === null || x === undefined ? '—' : `${x}`

function logCells(row: StatsRow, byId: ReadonlyMap<string, MetricInfo>, total: boolean): string[] {
  return LOG_COLUMNS.map((c) => {
    if (c.pair) {
      return `${count(row.values[c.pair[0]]?.value)}-${count(row.values[c.pair[1]]?.value)}`
    }
    const id = c.metric ?? ''
    const v = row.values[id]?.value ?? null
    if (id === 'min' && !total) return fmtClock(v)
    return fmtStat(v, byId.get(id) ?? { unit: 'number', decimals: 1 })
  })
}

/** How a game reads from one team's side, in a log or a schedule. */
export interface GameFacts {
  date: string
  /** "vs BOS" or "@ BOS". */
  opponent: string
  /** The opponent's id, for the favourite mark (T1601.2); null where the data has none. */
  opponentId: string | null
  /** "W 110–102", with overtime: "W 110–102 OT". */
  score: string | null
  result: 'W' | 'L' | null
  /** Not the regular season: "Playoffs". */
  type: string | null
}

const TYPE_TAGS: Partial<Record<StatsGame['type'], string>> = {
  'play-in': 'Play-in',
  playoffs: 'Playoffs',
  'cup-final': 'Cup final',
  'all-star': 'All-Star',
  preseason: 'Preseason',
  // The college leagues' postseason events (D45).
  nit: 'NIT',
  cbi: 'CBI',
  cit: 'CIT',
  tbc: 'TBC',
  crown: 'Crown',
  wnit: 'WNIT',
  wbi: 'WBI',
  wbit: 'WBIT'
}

/** A game's tag in a list; the league's own where it has one (the NCAA tournament's). */
export const typeTag = (type: StatsGame['type']): string | null =>
  currentLeague().typeTags?.[type] ?? TYPE_TAGS[type] ?? null

/** How the game reads for the team with this code. */
export function gameFacts(g: StatsGame, code: string | null): GameFacts {
  const home = g.home.code === code
  const us = home ? g.home : g.away
  const them = home ? g.away : g.home
  const won = g.played && us.score !== null && them.score !== null ? us.score > them.score : null
  const ot = g.overtimes ? ` ${g.overtimes > 1 ? `${g.overtimes}OT` : 'OT'}` : ''
  return {
    date: shortDay(g.date),
    opponent: `${home ? 'vs' : '@'} ${them.code}`,
    opponentId: them.id,
    score: won === null ? null : `${won ? 'W' : 'L'} ${us.score}–${them.score}${ot}`,
    result: won === null ? null : won ? 'W' : 'L',
    type: typeTag(g.type)
  }
}

export interface LogRow extends GameFacts {
  key: string
  team: string | null
  started: boolean
  cells: string[]
}

/** Newest first. A row whose game the schedule does not hold keeps its numbers and says nothing else. */
export function logRows(
  result: StatsResult | null,
  games: readonly StatsGame[] | null,
  byId: ReadonlyMap<string, MetricInfo>
): LogRow[] {
  if (!result) return []
  const byGame = new Map((games ?? []).map((g) => [g.id, g]))
  const dated = result.rows.map((r) => {
    const id = String(r.group.game)
    const g = byGame.get(id)
    const facts: GameFacts = g
      ? gameFacts(g, r.team)
      : { date: '', opponent: '', opponentId: null, score: null, result: null, type: null }
    const row: LogRow = {
      ...facts,
      key: id,
      team: r.team,
      started: (r.values.gs?.value ?? 0) > 0,
      cells: logCells(r, byId, false)
    }
    return { row, order: g?.date ?? '' }
  })
  return dated
    .sort((a, b) => b.order.localeCompare(a.order) || b.row.key.localeCompare(a.row.key))
    .map((d) => d.row)
}

export const logTotalCells = (
  total: StatsRow | undefined,
  byId: ReadonlyMap<string, MetricInfo>
): string[] => (total ? logCells(total, byId, true) : [])

/**
 * The counts a log does not add up to against its season total. Both come from one table, so this
 * catches a query that loses or repeats a game: a traded player's stints, or a last-N that cuts one.
 */
export function logDifferences(log: StatsResult, total: StatsRow | undefined): string[] {
  if (!total) return log.rows.length ? ['every count'] : []
  const added = (id: string): number =>
    log.rows.reduce((sum, r) => sum + (r.values[id]?.value ?? 0), 0)
  return LOG_METRICS.filter((id) => {
    const whole = total.values[id]?.value
    // A rate does not add; Game Score does, and minutes to within rounding.
    if (whole === null || whole === undefined || id.endsWith('_pct')) return false
    return Math.abs(added(id) - whole) > 0.01
  })
}

/** One game's value of a metric across the games in scope, oldest first, for the Overview's chart. */
export function gameSeries(
  result: StatsResult | null,
  games: readonly StatsGame[] | null,
  metric: string,
  label: string
): ChartSeries {
  const byGame = new Map((games ?? []).map((g) => [g.id, g]))
  const dated = (result?.rows ?? []).map((r) => {
    const id = String(r.group.game)
    const g = byGame.get(id)
    const facts = g ? gameFacts(g, r.team) : null
    const point: ChartPoint = {
      key: id,
      label: facts?.date ?? '',
      title: facts ? `${facts.date} ${facts.opponent}` : id,
      value: r.values[metric]?.value ?? null
    }
    return { point, order: g?.date ?? '' }
  })
  const points = dated.sort((a, b) => a.order.localeCompare(b.order)).map((d) => d.point)
  return { id: metric, label, points }
}

/* ------------------------------- Splits ------------------------------- */

export const SPLIT_METRICS = [
  'min',
  'pts',
  'reb',
  'ast',
  'stl',
  'blk',
  'tov',
  'fg_pct',
  'fg3_pct',
  'ft_pct',
  'ts_pct',
  'plus_minus'
]

export interface SplitDef {
  key: string
  group: string
  label: string
  patch: Partial<StatsQuery['scope']>
  /** The group's rule, in one line under its title. */
  note?: string
}

const titled = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

/** The filters the engine offers on a game, in groups. Conferences and divisions are the season's. */
export function splitDefs(season: StatsSeason | undefined): SplitDef[] {
  const teams = season?.teams ?? []
  const named = (values: (string | null)[]): string[] =>
    [...new Set(values.filter((v): v is string => v !== null))].sort()
  return [
    { key: 'home', group: 'Where', label: 'Home', patch: { home: true } },
    { key: 'road', group: 'Where', label: 'Road', patch: { home: false } },
    { key: 'win', group: 'Result', label: 'Wins', patch: { result: 'win' } },
    { key: 'loss', group: 'Result', label: 'Losses', patch: { result: 'loss' } },
    { key: 'starter', group: 'Role', label: 'Started', patch: { starter: true } },
    { key: 'bench', group: 'Role', label: 'Off the bench', patch: { starter: false } },
    // A league with no All-Star Game (the college leagues) has no break to split at (T1302.9).
    ...(currentLeague().noAllStarGame
      ? []
      : [
          {
            key: 'before',
            group: 'All-Star break',
            label: 'Before',
            patch: { allStarBreak: 'before' as const }
          },
          {
            key: 'after',
            group: 'All-Star break',
            label: 'After',
            patch: { allStarBreak: 'after' as const }
          }
        ]),
    { key: 'rest0', group: 'Rest', label: 'Back-to-back', patch: { restDays: [0, 0] } },
    { key: 'rest1', group: 'Rest', label: '1 day off', patch: { restDays: [1, 1] } },
    { key: 'rest2', group: 'Rest', label: '2 days off or more', patch: { restDays: [2, 400] } },
    ...named(teams.map((t) => t.conference)).map((c) => ({
      key: `conf-${c}`,
      group: 'Against the conference',
      label: titled(c),
      patch: { conferences: [c] }
    })),
    ...named(teams.map((t) => t.division)).map((d) => ({
      key: `div-${d}`,
      group: 'Against the division',
      label: titled(d),
      patch: { divisions: [d] }
    }))
  ]
}

/** One query per split, one for the months and one for the opponents, all for this player. */
export function splitQueries(
  player: string,
  defs: readonly SplitDef[],
  scope: StatsScope,
  mode: BoardMode
): Map<string, StatsQuery> {
  const base = { ...queryScope(scope, 'player'), players: [player] }
  const query = (extra: Partial<StatsQuery>): StatsQuery => ({
    entity: 'player',
    metrics: SPLIT_METRICS,
    scope: base,
    transform: mode,
    sort: { metric: 'pts', dir: 'desc' },
    limit: 40,
    // The table shows values only: no rank among a player's own rows.
    ranks: false,
    ...extra
  })
  return new Map<string, StatsQuery>([
    ['all', query({})],
    ...defs.map((d): [string, StatsQuery] => [
      d.key,
      query({ scope: { ...base, ...d.patch }, limit: 1 })
    ]),
    ['months', query({ groupBy: ['month'] })],
    ['opponents', query({ groupBy: ['opponent'] })]
  ])
}

export interface SplitRow {
  key: string
  label: string
  games: string
  cells: string[]
  /** A row by opponent: the team's id, for the favourite mark (T1601.2). */
  team?: string
}

export interface SplitGroup {
  title: string
  rows: SplitRow[]
  note?: string
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

function splitRow(
  key: string,
  label: string,
  r: StatsRow,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  metrics: readonly string[]
): SplitRow {
  return {
    key,
    label,
    games: String(r.games),
    cells: metrics.map((id) =>
      fmtStat(r.values[id]?.value ?? null, byId.get(id) ?? { unit: 'number', decimals: 1 }, mode)
    )
  }
}

/** The table, in the order the screen reads it. A split the player has no games in is left out. */
export function splitTable(
  results: ReadonlyMap<string, StatsResult>,
  defs: readonly SplitDef[],
  season: StatsSeason | undefined,
  byId: ReadonlyMap<string, MetricInfo>,
  mode: BoardMode,
  metrics: readonly string[] = SPLIT_METRICS
): SplitGroup[] {
  const groups = new Map<string, SplitRow[]>()
  const notes = new Map<string, string>()
  const all = results.get('all')?.rows[0]
  if (all) groups.set('Overall', [splitRow('all', 'All games', all, byId, mode, metrics)])
  for (const d of defs) {
    const r = results.get(d.key)?.rows[0]
    if (!r) continue
    if (d.note) notes.set(d.group, d.note)
    groups.set(d.group, [
      ...(groups.get(d.group) ?? []),
      splitRow(d.key, d.label, r, byId, mode, metrics)
    ])
  }
  // A season reads from the autumn on: August, the start of the bubble's games, comes first.
  const inSeason = (m: number): number => (m + 4) % 12
  const months = [...(results.get('months')?.rows ?? [])]
    .sort((a, b) => inSeason(Number(a.group.month)) - inSeason(Number(b.group.month)))
    .map((r) => {
      const m = Number(r.group.month)
      return splitRow(`month-${m}`, MONTHS[m - 1] ?? String(m), r, byId, mode, metrics)
    })
  if (months.length) groups.set('By month', months)
  const codes = new Map((season?.teams ?? []).map((t) => [t.id, t.code]))
  const opponents = (results.get('opponents')?.rows ?? [])
    .map((r) => {
      const id = String(r.group.opponent)
      return { ...splitRow(`opp-${id}`, codes.get(id) ?? id, r, byId, mode, metrics), team: id }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
  if (opponents.length) groups.set('By opponent', opponents)
  return [...groups].map(([title, rows]) =>
    notes.has(title) ? { title, rows, note: notes.get(title) } : { title, rows }
  )
}

/** What the splits' answers depend on: each result's notes, once. */
export function splitNotes(results: ReadonlyMap<string, StatsResult>, scope: StatsScope): string[] {
  const notes = new Set([...results.values()].flatMap((r) => r.notes))
  // A play split's rule is under its group; the engine's copy of it would repeat it.
  for (const n of [...notes]) if (/ Counted from the NBA's play by play\.$/.test(n)) notes.delete(n)
  if (scope.range.kind === 'last') {
    notes.add(`Each split reads its own last ${scope.range.n} games.`)
  }
  return [...notes]
}

/**
 * Why a player the position pool does not reach is not ranked: a college season holds more players of
 * a position than the 1,000 with the most minutes the rankings read (`positionQuery`). Said by the
 * page, once per group, and by the peek.
 */
export const OUTSIDE_POOL = `Not ranked here: outside the ${fmtStat(ROW_LIMIT, { unit: 'count', decimals: 0 })} players with the most minutes, which the rankings read.`

/**
 * Why a player whose season row has no position is not ranked: the pool was read by a position, so it
 * never holds them. Said by the same piece as `OUTSIDE_POOL`.
 */
export const NO_POSITION = 'Not ranked here: no position on record for this season.'

/**
 * Why a college player of a team outside Division I is not ranked: with no player named, the engine
 * reads Division I rows alone (D40), so no pool holds them, cut or not.
 */
export const NOT_DIVISION_I = 'Not ranked here: the rankings read Division I players alone.'

/** What the page already knows that decides why its player is missing from the pool. */
export interface OutsideContext {
  /**
   * Whether a row's team is one the rankings read: always in a league that ranks every team; in a
   * college league (`divisionIOnly`), whether the season's teams list it, since that list is its
   * Division I teams alone. Null where nothing read says.
   */
  rankedTeam: (team: string | null) => boolean | null
  /** Whether the pool was read by a position (`byPosition`). */
  byPosition: boolean
}

/**
 * The context from what the page holds already: the seasons' teams (the scope bar's read), the
 * player's profile (`usePlayerInfo`) and the position the pool was read by. No read of its own. The
 * engine filters a player's season on the team they ended it with, which is the row's `team` code.
 * A team outside Division I can share a Division I team's code (Manhattanville and Manhattan, "MAN",
 * in 2021-22), so where the profile's team, their latest season's, is this season's under the same
 * code, its id decides; otherwise the code alone does.
 */
export function outsideContext(
  seasons: readonly StatsSeason[],
  season: number,
  divisionIOnly: boolean,
  position: string | null,
  profile?: Pick<StatsPlayerInfo, 'seasons' | 'team'> | null,
  /** The profile is still being read: no division is said until it is in, so no reason flashes. */
  profileLoading = false
): OutsideContext {
  const teams = seasons.find((s) => s.season === season)?.teams ?? []
  const own = profile?.seasons?.at(-1) === season ? profile.team : null
  return {
    rankedTeam: (team) => {
      if (!divisionIOnly) return true
      if (!team || teams.length === 0 || profileLoading) return null
      if (own && own.code === team) return teams.some((t) => t.id === own.id)
      return teams.some((t) => t.code === team)
    },
    byPosition: byPosition(position)
  }
}

/**
 * Why the player's own row stands outside the pool, from that row. A team outside Division I first:
 * no read of the rankings holds them. Then, for a Division I row, no position on record where the pool
 * was read by one, or a pool cut by its limit. Null where nothing is established, the division
 * included: their figures are shown with no rank and nothing is said for them.
 */
export function outsideReason(
  pool: StatsResult,
  own: StatsRow | undefined,
  ctx: OutsideContext
): string | null {
  if (!own) return null
  const ranked = ctx.rankedTeam(own.team)
  if (ranked === false) return NOT_DIVISION_I
  if (ranked === null) return null
  if (!own.position && ctx.byPosition) return NO_POSITION
  return poolCut(pool) ? OUTSIDE_POOL : null
}

/**
 * One player's own figures for the metrics of a pool read, unranked: a rank among a read of one row
 * would be first of one, so the engine is asked for none (`ranks: false`).
 */
export function ownQuery(
  metrics: string[],
  player: string,
  scope: StatsScope,
  mode: BoardMode
): StatsQuery {
  return {
    entity: 'player',
    metrics: metrics.includes('min') ? metrics : [...metrics, 'min'],
    scope: { ...queryScope(scope, 'player'), players: [player] },
    transform: mode,
    limit: 1,
    ranks: false
  }
}

/**
 * Whether a read was cut by its limit: the engine's `total` counts the rows before it. The page and
 * the peek say "outside the 1,000" only of a read cut this way.
 */
export const poolCut = (pool: StatsResult): boolean => pool.total > pool.rows.length

/**
 * Whether the position's pool would rank this value of the row: the engine's rule with `rankAmong`,
 * as the client's `qualifiesFor` has it. Its own flag, and the minutes qualifier too unless the metric
 * qualifies by its own minimum alone (D33); a shrunk rate with any sample. So a player under the
 * minutes qualifier is ranked nowhere, inside the pool or out, and their line says the sample, not
 * the cut. The page and the peek decide by this one rule.
 */
export function wouldRank(
  row: StatsRow,
  result: StatsResult,
  metric: string,
  position: string | null
): boolean {
  const v = row.values[metric]
  if (!v || v.value === null) return false
  if (result.columns.find((c) => c.id === metric)?.shrunk) return (v.sample ?? 0) > 0
  return qualifiesFor(row, poolTab(position), metric, ownQualifiers(result))
}

/** A row with nothing ranked: no percentile, rank, pool or z-score, its values and flags kept. */
export function unrankedRow(row: StatsRow): StatsRow {
  const values: StatsRow['values'] = {}
  for (const [id, v] of Object.entries(row.values)) {
    values[id] = {
      value: v.value,
      raw: v.raw,
      sample: v.sample,
      qualified: v.qualified,
      percentile: null,
      rank: null
    }
  }
  return { ...row, values }
}

/**
 * The pool with the player's own row added, unranked, so the page reads their figures where the pool
 * answered without them (`useOwnRow`). The pool's own rows and counts are untouched. Asked only in the college leagues,
 * whose pools the engine ranks (`rankAmong`), so nothing on the client ranks the added row.
 */
export function withOwnRow(pool: StatsResult, own: StatsResult, player: string): StatsResult {
  const row = own.rows.find((r) => r.id === player)
  return row ? { ...pool, rows: [...pool.rows, unrankedRow(row)] } : pool
}

/**
 * The lines of a player outside the pool: a line the pool would rank (`wouldRank`) gets the reason it
 * has none (`outsideReason`'s: `OUTSIDE_POOL`, `NO_POSITION` or `NOT_DIVISION_I`), said once under its
 * group, or with none established is marked as not ranked with nothing said (`noRank`). A line under the sample, theirs or the
 * minutes qualifier's, keeps its empty track; one with no value or with a reason from the read keeps
 * what it had, as does one that never has a rank (an unranked metric with no direction). `result` is
 * the pool with their own row added (`withOwnRow`).
 */
export function markOutside(
  views: SectionView[],
  result: StatsResult,
  player: string,
  position: string | null,
  /**
   * `outsideReason`'s: `OUTSIDE_POOL`, `NO_POSITION` or `NOT_DIVISION_I`. Null where none is
   * established: the line is then marked as not ranked with nothing said (`noRank`), never as under
   * its sample.
   */
  reason: string | null
): SectionView[] {
  const row = result.rows.find((r) => r.id === player)
  if (!row) return views
  return views.map((v) => ({
    ...v,
    lines: v.lines.map((l) =>
      l.missing === null &&
      l.value !== '—' &&
      !(l.info?.unranked && l.info.direction === 'neutral') &&
      wouldRank(row, result, l.metric, position)
        ? reason === null
          ? { ...l, noRank: true as const }
          : { ...l, missing: reason }
        : l
    )
  }))
}
