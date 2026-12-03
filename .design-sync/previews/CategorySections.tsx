import { CategorySections } from 'metis-ui'

// A category's tab folds its sections, and an open one asks for its own metrics through the app's
// bridge (`api.stats.query`). The stand-in bridge holds no data, so this file answers that call
// from the table below; a query for a metric the table does not hold is left unanswered and its
// section stays in its wait.

const SABONIS = '1627734'
const MAXEY = '1630178'

// id, label, unit, the better side, then the player's value, percentile and rank among the pool.
// A value of null is one the scope does not record, with the reason in place of the percentile.
type Metric = [string, string, 'count' | 'pct', 'higher' | 'lower' | 'neutral', number | null, number | string, number?]
const TABLE: Record<string, Metric[]> = {
  [SABONIS]: [
    ['reb', 'Rebounds', 'count', 'higher', 13.4, 99, 1],
    ['oreb', 'Offensive rebounds', 'count', 'higher', 3.6, 91, 7],
    ['dreb', 'Defensive rebounds', 'count', 'higher', 9.8, 99, 1],
    ['reb_pct', 'Rebound percentage', 'pct', 'higher', 0.213, 94, 5],
    ['oreb_pct', 'Offensive rebound percentage', 'pct', 'higher', 0.118, 77, 17],
    ['dreb_pct', 'Defensive rebound percentage', 'pct', 'higher', 0.304, 97, 3],
    ['reb_chances', 'Rebound chances', 'count', 'higher', 19.7, 97, 3],
    ['reb_contested', 'Contested rebounds', 'count', 'higher', 5.1, 89, 9],
    ['reb_chance_pct', 'Rebound chance percentage', 'pct', 'higher', 0.68, 83, 13],
    ['box_outs', 'Box outs', 'count', 'higher', 2.9, 71, 21]
  ],
  [MAXEY]: [
    ['fg_pct', 'Field-goal percentage', 'pct', 'higher', 0.452, 48, 44],
    ['fg3_pct', 'Three-point percentage', 'pct', 'higher', 0.381, 71, 25],
    ['ft_pct', 'Free-throw percentage', 'pct', 'higher', 0.874, 86, 12],
    ['ts_pct', 'True shooting percentage', 'pct', 'higher', 0.583, 62, 32],
    ['efg_pct', 'Effective field-goal percentage', 'pct', 'higher', 0.531, 55, 38],
    ['fg3m', 'Three-pointers made', 'count', 'higher', 3.4, 93, 6],
    ['fg3a', 'Three-point attempts', 'count', 'neutral', 8.9, 94],
    ['fg3_rate', 'Three-point attempt rate', 'pct', 'neutral', 0.431, 58],
    ['c3_pct', 'Corner three percentage', 'pct', 'higher', 0.412, 66, 29],
    ['atb3_pct', 'Above-the-break three percentage', 'pct', 'higher', 0.377, 73, 23],
    ['ra_pct', 'Restricted-area percentage', 'pct', 'higher', 0.612, 41, 50],
    ['paint_pct', 'Paint percentage outside the restricted area', 'pct', 'higher', 0.447, 64, 31],
    ['mid_pct', 'Mid-range percentage', 'pct', 'higher', 0.438, 69, 27],
    ['pullup_efg_pct', 'Pull-up effective field-goal percentage', 'pct', 'higher', 0.498, 81, 17],
    ['catch_shoot_efg_pct', 'Catch-and-shoot effective field-goal percentage', 'pct', 'higher', 0.587, 74, 22],
    ['drive_fg_pct', 'Field-goal percentage on drives', 'pct', 'higher', 0.479, 52, 41],
    ['open_fg3_pct', 'Open three percentage', 'pct', 'higher', null, 'Published from 2013-14 to 2024-25.'],
    ['wide_open_fg3_pct', 'Wide-open three percentage', 'pct', 'higher', null, 'Published from 2013-14 to 2024-25.']
  ]
}

const POOL: Record<string, { name: string; team: string; position: string; games: number }> = {
  [SABONIS]: { name: 'Domantas Sabonis', team: 'SAC', position: 'C', games: 74 },
  [MAXEY]: { name: 'Tyrese Maxey', team: 'PHI', position: 'G', games: 70 }
}
const KNOWN = new Map(
  Object.entries(TABLE).flatMap(([player, list]) => list.map((m) => [`${player}:${m[0]}`, m]))
)
const DEFS = new Map(Object.values(TABLE).flatMap((list) => list.map((m) => [m[0], m])))

const never = new Promise<never>(() => {})
const bridge = (window as any).api
bridge.stats.query = (_league: string, query: { metrics: string[] }) => {
  if (!query.metrics.every((id) => DEFS.has(id))) return never
  // The pool's answer: a row a player, the page's own among them.
  const rows = Object.entries(POOL)
    .filter(([player]) => query.metrics.some((id) => KNOWN.has(`${player}:${id}`)))
    .map(([player, who]) => ({
      id: player,
      ...who,
      group: {},
      values: Object.fromEntries(
        query.metrics.map((id) => {
          const m = KNOWN.get(`${player}:${id}`)
          const value = m?.[4] ?? null
          const ranked = value !== null && typeof m?.[5] === 'number'
          return [
            id,
            {
              value,
              raw: value,
              sample: who.games,
              qualified: value !== null,
              percentile: ranked ? m[5] : null,
              rank: m?.[6] ?? null
            }
          ]
        })
      )
    }))
  return Promise.resolve({
    grain: 'season',
    columns: [],
    rows,
    total: rows.length,
    notes: query.metrics.some((id) => id.startsWith('reb_c') || id === 'box_outs')
      ? ['Tracking counts are the NBA’s, published per season.']
      : [],
    ms: 6
  })
}

const info = ([id, label, unit, direction]: Metric) => ({
  id,
  short: id.toUpperCase(),
  label,
  description: `${label}.`,
  family: 'traditional',
  entity: 'player',
  kind: 'recorded',
  aggregation: unit === 'pct' ? 'ratio' : 'sum',
  unit,
  decimals: 1,
  direction,
  sources: ['Box scores'],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'minutes',
  stability: {
    yearToYear: unit === 'pct' ? 0.48 : 0.79,
    pairs: 3412,
    splitHalf: 0.88,
    halfPairs: 5120,
    prior: null,
    reliability: unit === 'pct' ? 'medium' : 'high',
    firstSeason: 1997,
    lastSeason: 2026,
    reason: null
  }
})

const ordinal = (n: number): string => {
  const tail = n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${tail}`
}

// A section's lines from the pool's answer, as the page writes them for its player.
const viewFor =
  (player: string) =>
  (section: { title: string; metrics: string[] }, result: { rows: any[] }) => {
    const row = result.rows.find((r) => r.id === player)
    return [
      {
        title: section.title,
        lines: section.metrics.map((id) => {
          const def = KNOWN.get(`${player}:${id}`) as Metric
          const v = row?.values[id]
          const missing = v?.value === null && typeof def[5] === 'string' ? def[5] : null
          return {
            metric: id,
            label: def[1],
            value:
              v?.value === null || v === undefined
                ? '—'
                : def[2] === 'pct'
                  ? `${(v.value * 100).toFixed(1)}%`
                  : v.value.toFixed(1),
            percentile: v?.percentile ?? null,
            rank: typeof v?.rank === 'number' ? ordinal(v.rank) : null,
            missing,
            title: '',
            info: info(def)
          }
        })
      }
    ] as never
  }

const queryFor = (position: string) => (metrics: string[]) =>
  ({
    entity: 'player',
    metrics,
    scope: { seasons: [2026], gameTypes: ['regular'], positions: [position] },
    transform: 'perGame'
  }) as never

const section = (key: string, title: string, metrics: string[]) => ({ key, title, metrics })
const VERSION = '2026-06-18T09:12:44.000Z'
// A player's page in a narrow window: the lines in one column.
const page = { width: 620 } as const

const centers = queryFor('C')
const centerView = viewFor(SABONIS)
const centerNote = () => 'Percentiles and ranks among 71 qualified centers.'
const guards = queryFor('G')
const guardView = viewFor(MAXEY)
const guardNote = () => 'Percentiles and ranks among 142 qualified guards.'

const REBOUNDING = [
  section('key', 'Key stats', ['reb', 'oreb', 'dreb']),
  section('rates', 'Rates', ['reb_pct', 'oreb_pct', 'dreb_pct']),
  section('tracking', 'Tracking', ['reb_chances', 'reb_contested', 'reb_chance_pct', 'box_outs'])
]

const SHOOTING = [
  section('key', 'Key stats', ['fg_pct', 'fg3_pct', 'ft_pct', 'ts_pct', 'efg_pct']),
  section('threes', 'Shooting › Threes', ['fg3m', 'fg3a', 'fg3_rate']),
  section('corner', 'Shooting › By zone', ['c3_pct', 'atb3_pct', 'ra_pct', 'paint_pct', 'mid_pct']),
  section('type', 'Shooting › By shot type', ['pullup_efg_pct', 'catch_shoot_efg_pct']),
  section('drives', 'Shooting › Drives', ['drive_fg_pct']),
  section('defender', 'Shooting › By closest defender', ['open_fg3_pct', 'wide_open_fg3_pct'])
]

// A short category (four sections or fewer): every section opens with the tab.
export const ShortCategoryAllOpen = () => (
  <div style={page}>
    <CategorySections
      sections={REBOUNDING}
      subject={SABONIS}
      query={centers}
      view={centerView}
      note={centerNote}
      version={VERSION}
    />
  </div>
)

// A long category: Key stats and the first sub-group open, the rest a click away, each with its
// count of metrics.
export const LongCategoryFolded = () => (
  <div style={page}>
    <CategorySections
      sections={SHOOTING}
      subject={MAXEY}
      query={guards}
      view={guardView}
      note={guardNote}
      version={VERSION}
    />
  </div>
)

// A section with metrics the scope does not record: how many have a value, and each one's reason.
export const SomeNotRecorded = () => (
  <div style={page}>
    <CategorySections
      sections={[
        section('threes', 'Shooting › Threes', ['fg3m', 'fg3a', 'fg3_rate']),
        section('defender', 'Shooting › By closest defender', [
          'c3_pct',
          'atb3_pct',
          'open_fg3_pct',
          'wide_open_fg3_pct'
        ])
      ]}
      subject={MAXEY}
      query={guards}
      view={guardView}
      note={guardNote}
      version={VERSION}
    />
  </div>
)

// Until an open section's query answers.
export const WaitingForASection = () => (
  <div style={page}>
    <CategorySections
      sections={[
        section('key', 'Key stats', ['ast', 'tov', 'ast_tov']),
        section('passing', 'Passing', ['passes', 'pot_ast', 'sec_ast', 'ast_pts'])
      ]}
      subject={MAXEY}
      query={guards}
      view={guardView}
      note={guardNote}
      version={VERSION}
    />
  </div>
)
