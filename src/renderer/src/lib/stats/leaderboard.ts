import { currentLeague, perMinuteModes, seasonLabel } from '@/lib/stats/league'
import type {
  BoardMode,
  Entity,
  LeaderboardBoard,
  MetricFamily,
  MetricInfo,
  PositionGroup,
  StatsQuery,
  StatsResult,
  StatsRow
} from '@shared/stats/types'
import { isUmbrella, isUmbrellaCategory, placementParts } from '@shared/stats/categories'
import { familyLabel, isRescaled } from './format'
import { queryScope, type StatsScope } from './scope'
import { shrinkable } from './stability'

/** What opens a leaderboard: a board's "All →", a row, a saved view. The nonce re-applies it. */
export interface LeaderboardOpen {
  board: LeaderboardBoard
  selected: string | null
  nonce: number
  /** The saved view opened (its `ViewRef`: id and when first saved), so the board can say when it has changed since (D59, T1915). */
  view?: string | null
}

/** A leaderboard tab: positions for players, an end of the floor for teams, its default columns. */
export interface TabDef {
  id: string
  label: string
  /** How the title reads: "2025-26 guard leaderboard". */
  title: string
  entity: Entity
  positions?: PositionGroup[]
  /** Team tabs: which metrics the column picker offers first. */
  sides?: NonNullable<MetricInfo['side']>[]
  groups: [string, string[]][]
  sort: string
  /** The metric whose sample qualifies a row, scaled to the games in scope. Teams always qualify. */
  qualifier?: string
}

const PLAYER_GROUPS: [string, string[]][] = [
  ['Playing time', ['min']],
  ['Scoring', ['pts', 'ts_pct', 'efg_pct', 'fg_pct', 'fg3m', 'fg3_pct', 'ft_pct']],
  ['Creating', ['ast', 'tov', 'usg_pct']],
  ['Boards and defense', ['reb', 'stl', 'blk']],
  ['Impact', ['plus_minus', 'gmsc']]
]

const playerTab = (
  id: string,
  label: string,
  title: string,
  positions?: PositionGroup[]
): TabDef => ({
  id,
  label,
  title,
  entity: 'player',
  ...(positions ? { positions } : {}),
  groups: PLAYER_GROUPS,
  sort: 'pts',
  qualifier: 'min'
})

export const PLAYER_TABS: TabDef[] = [
  playerTab('ALL', 'All players', 'player'),
  playerTab('G', 'Guards', 'guard', ['G']),
  playerTab('F', 'Forwards', 'forward', ['F']),
  playerTab('C', 'Centers', 'center', ['C'])
]

export const TEAM_TABS: TabDef[] = [
  {
    id: 'offense',
    label: 'Offense',
    title: 'team offense',
    entity: 'team',
    sides: ['offense'],
    groups: [
      ['Record', ['team_w', 'team_l', 'team_win_pct', 'team_point_diff']],
      ['Rating', ['team_ortg', 'team_nrtg', 'team_pace']],
      ['Scoring', ['team_pts', 'team_ts_pct', 'team_efg_pct', 'team_fg3_pct']],
      ['Four factors', ['team_tov_pct', 'team_orb_pct', 'team_fta_rate']]
    ],
    sort: 'team_nrtg'
  },
  {
    id: 'defense',
    label: 'Defense',
    title: 'team defense',
    entity: 'team',
    sides: ['defense'],
    groups: [
      ['Rating', ['team_drtg', 'opp_pts']],
      ['Shooting allowed', ['opp_ts_pct', 'opp_efg_pct', 'opp_fg3_pct']],
      ['Four factors', ['opp_tov_pct', 'team_drb_pct', 'opp_fta_rate']],
      ['Plays', ['team_stl', 'team_blk']]
    ],
    sort: 'team_drtg'
  }
]

export function tabsOf(entity: Entity): TabDef[] {
  return entity === 'player' ? PLAYER_TABS : TEAM_TABS
}

export function tabOf(entity: Entity, id: string): TabDef {
  const tabs = tabsOf(entity)
  return tabs.find((t) => t.id === id) ?? tabs[0]
}

/** At most 40 metrics a query. */
export const MAX_COLUMNS = 40

/** Rows a leaderboard asks for: search works on them, and a season holds about 600. */
export const ROW_LIMIT = 1000

/** A board's modes: the per-minute ones are the league's on screen (per 36 and per 48 in the NBA). */
export const boardModes = (): { value: BoardMode; label: string }[] => [
  { value: 'raw', label: 'Totals' },
  { value: 'perGame', label: 'Per game' },
  ...perMinuteModes(),
  { value: 'per100', label: 'Per 100' }
]

const MODE_WORDS: Record<BoardMode, string> = {
  raw: 'totals',
  perGame: 'per game',
  per36: 'per 36 minutes',
  per40: 'per 40 minutes',
  per48: 'per 48 minutes',
  per100: 'per 100 possessions'
}

export const modeWords = (mode: BoardMode): string => MODE_WORDS[mode]

/** The default sort of a metric: best first. */
export function bestFirst(info: MetricInfo | undefined): 'asc' | 'desc' {
  return info?.direction === 'lower' ? 'asc' : 'desc'
}

export function defaultBoard(
  entity: Entity,
  tabId: string,
  catalogue: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  const tab = tabOf(entity, tabId)
  return {
    entity,
    tab: tab.id,
    // A metric the league does not have is left out of the defaults, as of every preset.
    columns: tab.groups
      .flatMap(([, ids]) => ids)
      .filter((id) => catalogue.has(id) && !catalogue.get(id)?.unavailable),
    sort: { by: tab.sort, dir: bestFirst(catalogue.get(tab.sort)) },
    mode: 'raw',
    qualifiedOnly: true,
    team: null
  }
}

const FAMILIES: MetricFamily[] = [
  'traditional',
  'shooting',
  'indexes',
  'shots',
  'plays',
  'possessions',
  'on_court',
  'scoring',
  'composite',
  'box_composites',
  'ratings',
  'tracking',
  'hustle',
  'play_types',
  'matchups',
  'impact',
  'raptor',
  'darko',
  'availability'
]

/** The games column is the row's own, so a count of games is not offered beside it. */
const GAMES = new Set(['gp', 'team_gp'])

/** Whether a metric belongs on a tab: players' on every position tab, a team's on either end. */
export function appliesTo(info: MetricInfo, tab: TabDef): boolean {
  return info.entity === tab.entity && info.tier !== 'stored' && !GAMES.has(info.id)
}

/**
 * `pickable`'s answers by catalogue, then by what they depend on (the tab's entity and sides): the
 * board's tabs ask it for every category on every render, and each answer sorted the whole catalogue
 * (T1909). A new catalogue (a rebuild, another league) is a new key, and the old one is let go.
 */
const picked = new WeakMap<readonly MetricInfo[], Map<string, MetricInfo[]>>()

/** What the column picker offers on a tab: the tab's own end first for teams, then by family and label. */
export function pickable(catalogue: readonly MetricInfo[], tab: TabDef): MetricInfo[] {
  let byTab = picked.get(catalogue)
  if (!byTab) picked.set(catalogue, (byTab = new Map()))
  const key = `${tab.entity}|${tab.sides?.join(',') ?? ''}`
  let list = byTab.get(key)
  if (!list) byTab.set(key, (list = pickableOf(catalogue, tab)))
  // A copy: a caller may sort or splice what it is given.
  return list.slice()
}

function pickableOf(catalogue: readonly MetricInfo[], tab: TabDef): MetricInfo[] {
  const own = (m: MetricInfo): number =>
    tab.sides && m.side && !tab.sides.includes(m.side) ? 1 : 0
  // A metric the league on screen does not have is not offered, so no preset or sort lands on an empty
  // column (the WNBA's BPM, tracking, play types); the Glossary lists it with the reason.
  return catalogue
    .filter((m) => appliesTo(m, tab) && !m.unavailable)
    .sort(
      (a, b) =>
        own(a) - own(b) ||
        FAMILIES.indexOf(a.family) - FAMILIES.indexOf(b.family) ||
        a.label.localeCompare(b.label)
    )
}

/**
 * A family's metrics on a tab (its end's, for teams), core first; extended fill in up to 12, those
 * read from games before those published per season, since only the first answer any date range.
 */
function familyMetrics(
  catalogue: readonly MetricInfo[],
  tab: TabDef,
  family: MetricFamily
): string[] {
  const of = pickable(catalogue, tab).filter(
    (m) => m.family === family && (!tab.sides || !m.side || tab.sides.includes(m.side))
  )
  // Ratings read in the catalogue's order, which builds up to SRS = MOV + SOS: by label they would not.
  if (IN_CATALOGUE_ORDER.has(family)) {
    of.sort((a, b) => catalogue.indexOf(a) - catalogue.indexOf(b))
  }
  const core = of.filter((m) => m.tier === 'core')
  const extended = of.filter((m) => m.tier !== 'core')
  const fill = [
    ...extended.filter((m) => m.grains.includes('game')),
    ...extended.filter((m) => !m.grains.includes('game'))
  ].slice(0, Math.max(0, 12 - core.length))
  return [...core, ...fill].map((m) => m.id)
}

/**
 * Families whose preset keeps the catalogue's order rather than the labels': the ratings build up to
 * SRS = MOV + SOS, and the indexes start with the shooting ones (TS+, eFG+), as they are known.
 */
const IN_CATALOGUE_ORDER: ReadonlySet<MetricFamily> = new Set(['ratings', 'indexes'])

/** The families a tab has metrics of, for the family filter. */
export function familiesOf(catalogue: readonly MetricInfo[], tab: TabDef): MetricFamily[] {
  return FAMILIES.filter((f) => familyMetrics(catalogue, tab, f).length > 0)
}

/** One family's metrics on the tab. */
export function familyColumns(
  catalogue: readonly MetricInfo[],
  tab: TabDef,
  family: MetricFamily
): string[] {
  return familyMetrics(catalogue, tab, family).slice(0, MAX_COLUMNS)
}

/** Which column preset a board shows: the tab's, one family's, or columns of the user's own. */
export function familyOf(
  board: LeaderboardBoard,
  catalogue: readonly MetricInfo[],
  byId: ReadonlyMap<string, MetricInfo>
): MetricFamily | 'default' | 'custom' {
  const tab = tabOf(board.entity, board.tab)
  const same = (ids: string[]): boolean =>
    ids.length === board.columns.length && ids.every((id, i) => board.columns[i] === id)
  if (same(defaultBoard(board.entity, board.tab, byId).columns)) return 'default'
  return familiesOf(catalogue, tab).find((f) => same(familyColumns(catalogue, tab, f))) ?? 'custom'
}

/** A metric's sub-group in a category, else in its primary one; the family if it has none. */
function groupLabel(info: MetricInfo, category: string): string {
  const placed = info.categories ?? []
  // In an umbrella a column reads its specific sub-group (Threes), the umbrella's heading being the tab.
  const p =
    (isUmbrellaCategory(category) ? placed.find((x) => !isUmbrella(x)) : undefined) ??
    placed.find((x) => category && x.startsWith(`${category}.`)) ??
    placed[0]
  return (p && placementParts(p)?.group.label) || familyLabel(info.family)
}

/**
 * The header groups over the columns: the tab's group names on Overview's own columns, else each
 * column's sub-group (D52), in the board's category where it sits there, else its primary one.
 */
export function columnGroups(
  columns: readonly string[],
  tab: TabDef,
  catalogue: ReadonlyMap<string, MetricInfo>,
  category = ''
): { label: string; span: number }[] {
  // Overview's own columns read the tab's group names; a category's read their sub-groups.
  const named = new Map(
    category ? [] : tab.groups.flatMap(([label, ids]) => ids.map((id) => [id, label] as const))
  )
  const out: { label: string; span: number }[] = []
  for (const id of columns) {
    const info = catalogue.get(id)
    const label = named.get(id) ?? (info ? groupLabel(info, category) : '')
    const last = out[out.length - 1]
    if (last && last.label === label) last.span++
    else out.push({ label, span: 1 })
  }
  return out
}

/** The sort a board's query asks the engine for: its column, or the tab's (by name: the first). */
export function engineSort(
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): { metric: string; dir: 'asc' | 'desc' } {
  if (board.sort.by !== 'name' && board.columns.includes(board.sort.by)) {
    return { metric: board.sort.by, dir: board.sort.dir }
  }
  const tab = tabOf(board.entity, board.tab)
  const metric = board.columns.includes(tab.sort) ? tab.sort : board.columns[0]
  return { metric, dir: bestFirst(catalogue.get(metric)) }
}

/**
 * How many columns a board may hold: 40, the engine's most metrics a query, less the place kept for the
 * tab's qualifier when it is not among them, since the board's query asks for it too (`extra` in
 * `leaderboardQuery`). A player board holds 39 besides Minutes, or 40 with it; a team board 40. The
 * picker and `normalizeBoard` both read it.
 */
export function columnLimit(tab: TabDef, columns: readonly string[]): number {
  return tab.qualifier && !columns.includes(tab.qualifier) ? MAX_COLUMNS - 1 : MAX_COLUMNS
}

/**
 * A board the catalogue can answer: a saved view may name metrics it no longer has. Unknown columns are
 * dropped (the tab's defaults if none is left), and a sort on a dropped column falls back to the
 * engine's. Its columns are kept whole, past the board's limit too: the screen shows the board within
 * it (`normalizeBoard`) and names what it leaves out. Before the catalogue loads, the board is left as
 * it is.
 */
export function knownBoard(
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  if (catalogue.size === 0) return board
  const kept = board.columns.filter((id) => catalogue.has(id))
  if (kept.length === board.columns.length) return board
  return withSort(
    {
      ...board,
      columns: kept.length > 0 ? kept : defaultBoard(board.entity, board.tab, catalogue).columns
    },
    catalogue
  )
}

/** A board whose sort is on a column it no longer holds sorts as the engine does. */
function withSort(
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  if (board.sort.by === 'name' || board.columns.includes(board.sort.by)) return board
  const { metric, dir } = engineSort(board, catalogue)
  return { ...board, sort: { by: metric, dir } }
}

/**
 * The board as shown and asked: `knownBoard`, then within its limit (`columnLimit`). A board past it (a
 * view saved with 40 columns and no Minutes, which earlier builds allowed and the engine refused) keeps
 * its first columns up to the limit, decided on its first 40, so a Minutes past the 40th is not counted
 * and then added back by the query as a 41st. The screen names what is left out (`columnsLeftOut`).
 */
export function normalizeBoard(
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  const known = knownBoard(board, catalogue)
  if (catalogue.size === 0) return known
  const limit = columnLimit(tabOf(known.entity, known.tab), known.columns.slice(0, MAX_COLUMNS))
  if (known.columns.length <= limit) return known
  return withSort({ ...known, columns: known.columns.slice(0, limit) }, catalogue)
}

/** The columns `normalizeBoard` leaves out for the board's limit, in order: the catalogue's own ids. */
export function columnsLeftOut(
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): string[] {
  const fixed = normalizeBoard(board, catalogue).columns
  return board.columns.filter((id) => catalogue.has(id) && !fixed.includes(id))
}

/**
 * What a board screen shows of the board it holds: the board within its limit, and the columns that
 * leaves out, so the line follows what is left out, whichever way the board came (a view, a kept
 * place, Back, an undo, a revert).
 */
export function boardOnScreen(
  held: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>
): { board: LeaderboardBoard; leftOut: string[] } {
  return { board: normalizeBoard(held, catalogue), leftOut: columnsLeftOut(held, catalogue) }
}

/**
 * The board a change makes. A change of the columns starts from the board as shown, which the picker
 * and the presets read; any other (a sort, the mode, a position) starts from the board as held, so a
 * column left out stays named until the columns change.
 */
export function nextBoard(
  held: LeaderboardBoard,
  shown: LeaderboardBoard,
  patch: Partial<LeaderboardBoard>
): LeaderboardBoard {
  return { ...(patch.columns ? shown : held), ...patch }
}

/**
 * The line a board says at its limit, the picker's and the board's: why one place is kept. Null where
 * the board holds 40 (a team board, or a player board with Minutes among its columns).
 */
export function limitWords(
  tab: TabDef,
  columns: readonly string[],
  labelOf: (id: string) => string | undefined
): string | null {
  if (columnLimit(tab, columns) === MAX_COLUMNS || !tab.qualifier) return null
  const name = labelOf(tab.qualifier) ?? tab.qualifier
  return `The 40th place is kept for ${name}, which decides who qualifies.`
}

/** The board's line for columns left out when it was read: which, and why the place is kept. */
export function leftOutWords(
  leftOut: readonly string[],
  tab: TabDef,
  labelOf: (id: string) => string | undefined
): string | null {
  if (leftOut.length === 0) return null
  const names = leftOut.map((id) => labelOf(id) ?? id)
  const listed =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  const name = tab.qualifier ? (labelOf(tab.qualifier) ?? tab.qualifier) : null
  const why = name ? `: the 40th place is kept for ${name}, which decides who qualifies` : ''
  return `${listed} left out${why}.`
}

export function leaderboardQuery(
  board: LeaderboardBoard,
  scope: StatsScope,
  catalogue: ReadonlyMap<string, MetricInfo>
): StatsQuery {
  const fixed = normalizeBoard(board, catalogue)
  const tab = tabOf(fixed.entity, fixed.tab)
  const columns = fixed.columns
  const extra = tab.qualifier && !columns.includes(tab.qualifier) ? [tab.qualifier] : []
  // Qualification is the tab's (see `qualifies`), so the engine returns every row.
  return {
    entity: board.entity,
    metrics: [...columns, ...extra],
    scope: {
      ...queryScope(scope, board.entity),
      ...(tab.positions ? { positions: tab.positions } : {}),
      ...(board.team ? { teams: [board.team] } : {}),
      ...(board.split ? { split: board.split } : {})
    },
    transform: board.mode,
    ...(board.shrunk ? { shrunk: true } : {}),
    sort: engineSort(fixed, catalogue),
    limit: ROW_LIMIT,
    // A league of thousands of rows a season (the colleges, `manyRows`): the board fetches 1,000 of
    // about 5,000, too few to rank among on the client, so the engine ranks among the rows the tab's
    // qualifier admits (`engineRanks`). The NBA's and WNBA's boards hold every row and ask as before.
    ...(engineRanksFor(tab)
      ? { rankAmong: tab.qualifier, ...(board.zScores ? { zScores: true } : {}) }
      : {})
  }
}

/** Whether a board's percentiles and ranks are the engine's: a tab with a qualifier in a league of many rows. */
export function engineRanksFor(tab: TabDef): tab is TabDef & { qualifier: string } {
  return !!currentLeague().manyRows && tab.qualifier !== null && tab.qualifier !== undefined
}

/**
 * The board's rows with the percentiles and ranks it shows: the engine's where it ranked among the
 * tab's qualified rows (`rankAmong`, the colleges), else the board's own over the rows it holds.
 */
export function rankedForBoard(
  result: StatsResult,
  tab: TabDef,
  query: StatsQuery | null
): StatsResult {
  return query?.rankAmong !== undefined ? result : rankWithinTab(result, tab)
}

/**
 * Turning shrunk rates on shows every row, since ranking the small samples is what they are for;
 * turning them off goes back to the qualified rows. Both show on the toggles, so neither is silent.
 */
export function shrunkPatch(on: boolean): Pick<LeaderboardBoard, 'shrunk' | 'qualifiedOnly'> {
  return { shrunk: on, qualifiedOnly: !on }
}

/** A row qualifies when its sample of the tab's qualifier is large enough (teams always do). */
export function qualifies(row: StatsRow, tab: TabDef): boolean {
  return !tab.qualifier || row.values[tab.qualifier]?.qualified === true
}

/** The metrics of a result that qualify by their own minimum alone, the NBA's (D33). */
export function ownQualifiers(result: Pick<StatsResult, 'columns'>): Set<string> {
  return new Set(result.columns.filter((c) => c.ownQualifier).map((c) => c.id))
}

/**
 * Whether a row qualifies for one metric: its own flag, and the tab's qualifier too unless the metric
 * carries the NBA's minimum, which qualifies alone (300 field goals made in 55 games is enough).
 */
export function qualifiesFor(
  row: StatsRow,
  tab: TabDef,
  metric: string,
  own: ReadonlySet<string>
): boolean {
  const flag = row.values[metric]?.qualified === true
  return own.has(metric) ? flag : qualifies(row, tab) && flag
}

/**
 * Whether a row stands on a board sorted by `sort`: by the sorted metric's own minimum when it carries
 * the NBA's, otherwise by the tab's qualifier, as before.
 */
export function rowQualifies(
  row: StatsRow,
  tab: TabDef,
  sort: string,
  own: ReadonlySet<string>
): boolean {
  return own.has(sort) ? row.values[sort]?.qualified === true : qualifies(row, tab)
}

/**
 * Percentiles and ranks among the rows the tab qualifies, per position, as the engine computes them
 * (`percent_rank`, `rank`). The engine ranks a count among every row with a game, since a count's
 * sample has no minimum; the table shows the qualified rows, so it ranks among those. Rows outside
 * the tab's qualifier, or below a metric's own sample, get none; a metric with the NBA's minimum
 * ranks by that minimum alone (`qualifiesFor`). A shrunk column ranks every row with
 * a sample: pulling small samples toward the league is what lets them rank. Teams keep the engine's.
 */
export function rankWithinTab(result: StatsResult, tab: TabDef): StatsResult {
  if (!tab.qualifier) return result
  const pools = new Map<string, number[]>()
  const key = (position: string | null, metric: string): string => `${position}|${metric}`
  const shrunk = new Set(result.columns.filter((c) => c.shrunk).map((c) => c.id))
  const own = ownQualifiers(result)
  const ranked = (r: StatsRow, metric: string): number | null => {
    const v = r.values[metric]
    // NaN is not a value to rank: unranked, and kept out of the pool, which it would leave unsorted.
    if (!v || v.value === null || Number.isNaN(v.value)) return null
    if (shrunk.has(metric)) return (v.sample ?? 0) > 0 ? v.value : null
    return qualifiesFor(r, tab, metric, own) ? v.value : null
  }
  for (const r of result.rows) {
    for (const c of result.columns) {
      const v = ranked(r, c.id)
      if (v === null) continue
      const k = key(r.position, c.id)
      const pool = pools.get(k)
      if (pool) pool.push(v)
      else pools.set(k, [v])
    }
  }
  // Each pool sorted once, so a value's place is two binary searches, not a pass over the pool for
  // every cell: a 500-row rail drew in 40 ms the old way (T1909).
  // Not `a - b`: Infinity minus Infinity is NaN.
  for (const pool of pools.values()) pool.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const lower = new Map(result.columns.map((c) => [c.id, c.direction === 'lower']))
  return {
    ...result,
    rows: result.rows.map((r) => ({
      ...r,
      values: Object.fromEntries(
        Object.entries(r.values).map(([id, v]) => {
          const x = ranked(r, id)
          const pool = pools.get(key(r.position, id))
          if (x === null || !pool) return [id, { ...v, percentile: null, rank: null }]
          const down = lower.get(id) ?? false
          const below = firstAtLeast(pool, x)
          const above = pool.length - firstAbove(pool, x)
          const worse = down ? above : below
          const better = down ? below : above
          const percentile = pool.length > 1 ? (100 * worse) / (pool.length - 1) : 0
          return [id, { ...v, percentile, rank: better + 1 }]
        })
      )
    }))
  }
}

/** In an ascending array, the index of the first value not below `x`: how many are below it. */
function firstAtLeast(sorted: readonly number[], x: number): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (sorted[mid] < x) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** In an ascending array, the index of the first value above `x`. */
function firstAbove(sorted: readonly number[], x: number): number {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (sorted[mid] <= x) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** "Doncic" finds "Luka Dončić". */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
}

/**
 * Whether a board sorted by `sort` lists every row with a sample of it under "Qualified only": a count
 * whose table adds rows for players with no box-score line (games out, Plan T1206). Games out have no
 * minimum to reach, so sorted by one the board lists everyone with games out, marking NQ those below
 * the minutes or with no line; sorted by anything else, those rows are hidden like any NQ row.
 */
export function listsEverySample(result: Pick<StatsResult, 'columns'>, sort: string): boolean {
  return result.columns.some((c) => c.id === sort && c.addsRows === true)
}

/**
 * The rows a leaderboard shows: the engine's, qualified ones only when asked (with everyone counted
 * by a games-out sort, `listsEverySample`), filtered by the search, sorted by name when asked.
 */
export function leaderRows(
  result: StatsResult,
  board: LeaderboardBoard,
  search: string,
  /** A row opened from the home: shown even below the qualifier, greyed and marked NQ. */
  keep: string | null = null
): StatsRow[] {
  const needle = searchKey(search.trim())
  const tab = tabOf(board.entity, board.tab)
  const own = ownQualifiers(result)
  const everySample = listsEverySample(result, board.sort.by)
  const stands = (r: StatsRow): boolean =>
    rowQualifies(r, tab, board.sort.by, own) ||
    (everySample && (r.values[board.sort.by]?.sample ?? 0) > 0)
  const rows = result.rows.filter((r) => {
    if (board.qualifiedOnly && !stands(r) && r.id !== keep) return false
    return !needle || searchKey(r.name).includes(needle)
  })
  if (board.sort.by !== 'name') return rows
  const dir = board.sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => a.name.localeCompare(b.name) * dir)
}

const csvCell = (v: string | number | null): string => {
  if (v === null) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

/** The table as shown: numbers unformatted (percentages in percent), the rank, identity and games first. */
export function leaderboardCsv(
  rows: readonly StatsRow[],
  board: LeaderboardBoard,
  catalogue: ReadonlyMap<string, MetricInfo>,
  /** Each row's rank as shown (`boardRows`); absent, its place in `rows`. */
  ranks?: readonly (number | null)[]
): string {
  const infos = board.columns.map((id) => catalogue.get(id))
  const player = board.entity === 'player'
  const head = [
    'Rank',
    player ? 'Player' : 'Team',
    ...(player ? ['Team', 'Position', 'Player id'] : ['Team id']),
    'Games',
    ...infos.map((m, i) => {
      if (!m) return board.columns[i]
      const per = isRescaled(m, board.mode) ? ` ${MODE_WORDS[board.mode]}` : ''
      const shrunk = board.shrunk && shrinkable(m) ? ' shrunk' : ''
      if (board.zScores) return `${m.label}${per}${shrunk} z-score`
      const unit =
        m.unit !== 'pct' ? '' : m.relative === 'difference' ? ' (percentage points)' : ' (%)'
      return `${m.label}${per}${shrunk}${unit}`
    })
  ]
  const lines = rows.map((r, i) => [
    ranks ? ranks[i] : i + 1,
    r.name,
    ...(player ? [r.team, r.position, r.id] : [r.id]),
    r.games,
    ...board.columns.map((id, j) => {
      if (board.zScores) {
        const score = r.values[id]?.z?.score ?? null
        return score === null ? null : Number(score.toFixed(4))
      }
      const v = r.values[id]?.value ?? null
      if (v === null) return null
      const m = infos[j]
      const shown = m?.unit === 'pct' ? v * 100 : v
      return Number(shown.toFixed((m?.decimals ?? 2) + 2))
    })
  ])
  return [head, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** "stats-2025-26-guards-whole-season.csv". */
export function csvFileName(board: LeaderboardBoard, scope: StatsScope, range: string): string {
  const slug = (s: string): string =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  const tab = tabOf(board.entity, board.tab)
  const name = board.entity === 'team' ? `teams ${tab.label}` : tab.label
  return `stats-${seasonLabel(scope.season)}-${slug(name)}-${slug(range)}.csv`
}

/** A board's row and the rank it shows: its place on the unfiltered board, or null for none. */
export interface RankedRow {
  row: StatsRow
  rank: number | null
}

/**
 * What the engine is asked for a board filtered to favourites (T1601.3) whose rows it did not fetch:
 * the favourites with no row in the answer, each to be placed in the whole order (`StatsQuery.places`),
 * counted among the rows the board stands, as `leaderRows` keeps them. The query is the board's own,
 * so its team and position (`scope.teams`, `scope.positions`) narrow the placed rows and their places
 * alike. Null when there is nothing to ask: the filter is off, every row is fetched, or every favourite
 * has its row. Under a name sort it is asked too, ordered as the engine orders that board, so the
 * screen can say how many favourites it cannot list by name (`unlistedByName`).
 */
export function placesFor(
  result: StatsResult,
  board: LeaderboardBoard,
  favourites: ReadonlySet<string>,
  /** The metric the engine sorts the board's query by (`leaderboardQuery`'s `sort`). */
  engineMetric: string = board.sort.by
): StatsQuery['places'] | null {
  if (!board.favourites) return null
  if (result.total <= result.rows.length) return null
  const fetched = new Set(result.rows.map((r) => r.id))
  const missing = [...favourites].filter((id) => !fetched.has(id)).slice(0, 500)
  if (!missing.length) return null
  const tab = tabOf(board.entity, board.tab)
  const own = ownQualifiers(result)
  // A name sort is ordered by the engine's own sort: the one `leaderboardQuery` asked for.
  const by = board.sort.by === 'name' ? engineMetric : board.sort.by
  const standing = own.has(by) ? by : (tab.qualifier ?? null)
  return {
    ids: missing,
    standing,
    ...(listsEverySample(result, by) ? { orSample: true } : {})
  }
}

/**
 * The rows a board shows with their ranks. A row's rank is its place on the unfiltered board under the
 * same sort, qualifier and filters, so a search or the favourites filter keeps it (12th stays 12th,
 * with gaps), never 1 to n. With the favourites filter on, the board keeps its favourites: those in
 * the answer, then those the engine placed past it (`extras`, from `placesFor`), ranked by their place
 * among the standing rows, or among every row with "Qualified only" off; one that does not stand is
 * hidden with "Qualified only" on, as any row is. Both are counted over the same rows: those the
 * engine answered for the board's scope (its team and position included), standing as `leaderRows`
 * keeps them. A row kept below the qualifier (`keep`, opened from the home) is listed with no rank and
 * moves no other row's. Under a name sort the placed rows are not listed: the name sort orders the
 * fetched rows alone, and `unlistedByName` counts who is left out, for the screen to say so.
 */
export function boardRows(
  result: StatsResult,
  board: LeaderboardBoard,
  search: string,
  keep: string | null,
  favourites: ReadonlySet<string> | null,
  extras: readonly StatsRow[] = []
): RankedRow[] {
  // One rule for every rank: the place among the rows the board stands, without the kept row.
  const rankOf = new Map(leaderRows(result, board, '', null).map((r, i) => [r.id, i + 1]))
  const ranked = leaderRows(result, board, '', keep).map((row) => ({
    row,
    rank: rankOf.get(row.id) ?? null
  }))
  let shown: RankedRow[] = ranked
  if (board.favourites && favourites) {
    const fetched = new Set(result.rows.map((r) => r.id))
    const placed = extras.flatMap((row): RankedRow[] => {
      if (board.sort.by === 'name') return []
      if (!favourites.has(row.id) || fetched.has(row.id) || !row.place) return []
      if (board.qualifiedOnly && row.place.standing === null) return []
      return [{ row, rank: board.qualifiedOnly ? row.place.standing : row.place.all }]
    })
    shown = [...ranked.filter((x) => favourites.has(x.row.id)), ...placed]
  }
  const needle = searchKey(search.trim())
  return needle ? shown.filter((x) => searchKey(x.row.name).includes(needle)) : shown
}

/**
 * The favourites a board sorted by name leaves out (T1601.3): placed past the fetched rows, standing
 * as the board stands them, so they would be listed under any other sort. Zero under another sort.
 */
export function unlistedByName(
  result: StatsResult,
  board: LeaderboardBoard,
  favourites: ReadonlySet<string>,
  extras: readonly StatsRow[]
): number {
  if (!board.favourites || board.sort.by !== 'name') return 0
  const fetched = new Set(result.rows.map((r) => r.id))
  return extras.filter(
    (r) =>
      favourites.has(r.id) &&
      !fetched.has(r.id) &&
      r.place !== undefined &&
      (!board.qualifiedOnly || r.place.standing !== null)
  ).length
}

/** What the board's count names: "1 player", "490 players", "30 teams". */
export function rowWords(entity: 'player' | 'team', n: number): string {
  return n === 1 ? entity : `${entity}s`
}

/** The line a board sorted by name shows for the favourites it leaves out. */
export function unlistedNote(n: number, limit = ROW_LIMIT): string | null {
  if (n === 0) return null
  const rows = limit.toLocaleString('en-US')
  return n === 1
    ? `1 favourite is past the first ${rows} rows and not listed by name.`
    : `${n} favourites are past the first ${rows} rows and not listed by name.`
}
