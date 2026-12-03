import { LeaderTable } from 'metis-ui'

const stability = (reliability: 'high' | 'medium' | 'low', yearToYear: number) => ({
  yearToYear,
  pairs: 3412,
  splitHalf: Math.min(0.97, yearToYear + 0.12),
  halfPairs: 5120,
  prior: null,
  reliability,
  firstSeason: 1997,
  lastSeason: 2026,
  reason: null
})

const metric = (
  id: string,
  short: string,
  label: string,
  over: Record<string, unknown> = {}
): Record<string, unknown> => ({
  id,
  short,
  label,
  description: `${label}.`,
  family: 'traditional',
  entity: 'player',
  kind: 'recorded',
  aggregation: 'sum',
  unit: 'count',
  decimals: 0,
  direction: 'higher',
  sources: ['Box scores'],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'minutes',
  stability: stability('high', 0.78),
  ...over
})

const pct = { aggregation: 'ratio', unit: 'pct', decimals: 1, family: 'shooting' }

const playerMetrics = [
  metric('min', 'MIN', 'Minutes', { perGameOnly: true, sampleLabel: 'minutes' }),
  metric('pts', 'PTS', 'Points'),
  metric('ts_pct', 'TS%', 'True shooting percentage', {
    ...pct,
    stability: stability('medium', 0.52)
  }),
  metric('fg3_pct', '3P%', 'Three-point percentage', { ...pct, stability: stability('low', 0.31) }),
  metric('ast', 'AST', 'Assists'),
  metric('tov', 'TOV', 'Turnovers', { direction: 'lower' }),
  metric('usg_pct', 'USG%', 'Usage percentage', { ...pct, direction: 'neutral' }),
  metric('reb', 'REB', 'Rebounds')
]
const byId = new Map(playerMetrics.map((m) => [m.id as string, m])) as never

const playerTab = {
  id: 'ALL',
  label: 'All players',
  title: 'player',
  entity: 'player',
  groups: [
    ['Playing time', ['min']],
    ['Scoring', ['pts', 'ts_pct', 'fg3_pct']],
    ['Creating', ['ast', 'tov', 'usg_pct']],
    ['Boards', ['reb']]
  ],
  sort: 'pts',
  qualifier: 'min'
} as never

const ids = playerMetrics.map((m) => m.id as string)

const resultColumns = (shrunk: string[] = []) =>
  playerMetrics.map((m) => ({
    id: m.id,
    label: m.label,
    short: m.short,
    unit: m.unit,
    decimals: m.decimals,
    direction: m.direction,
    seasons: [2026],
    reason: null,
    ...(shrunk.includes(m.id as string) ? { shrunk: true } : {})
  })) as never

// One row: [id, name, team, position, games, values and percentiles in the columns' order]. The lines
// hold more than the columns shown (steals, blocks, plus-minus): eight columns fit the card whole.
// prettier-ignore
type Line = [string, string, string, string, number, [number, number][]]

const LINES: Line[] = [
  ['1628983', 'Shai Gilgeous-Alexander', 'OKC', 'G', 68, [[34.2, 82], [32.1, 99], [0.637, 93], [0.375, 61], [6.4, 84], [2.4, 38], [0.338, 97], [5.0, 55], [1.7, 95], [1.0, 88], [12.1, 99]]],
  ['203507', 'Giannis Antetokounmpo', 'MIL', 'F', 64, [[34.6, 85], [30.6, 98], [0.631, 91], [0.224, 4], [6.3, 90], [3.2, 9], [0.351, 99], [11.8, 97], [0.9, 48], [1.2, 80], [5.9, 88]]],
  ['203999', 'Nikola Jokić', 'DEN', 'C', 70, [[36.5, 96], [29.3, 99], [0.662, 97], [0.412, 86], [10.4, 100], [3.3, 6], [0.296, 92], [12.6, 98], [1.8, 97], [0.7, 31], [9.4, 96]]],
  ['1629029', 'Luka Dončić', 'LAL', 'G', 61, [[35.7, 91], [28.4, 97], [0.589, 62], [0.368, 55], [7.9, 93], [3.6, 3], [0.335, 96], [8.2, 96], [1.6, 92], [0.4, 52], [3.2, 71]]],
  ['1630162', 'Anthony Edwards', 'MIN', 'G', 73, [[36.1, 94], [27.4, 96], [0.595, 68], [0.396, 80], [4.5, 58], [3.1, 11], [0.312, 94], [5.7, 70], [1.2, 74], [0.6, 77], [4.1, 78]]],
  ['1628369', 'Jayson Tatum', 'BOS', 'F', 66, [[36.3, 95], [26.9, 96], [0.582, 57], [0.345, 42], [5.9, 88], [2.9, 15], [0.301, 93], [8.7, 86], [1.1, 66], [0.5, 39], [8.8, 95]]],
  ['1641705', 'Victor Wembanyama', 'SAS', 'C', 46, [[33.1, 88], [24.6, 95], [0.613, 58], [0.352, 62], [3.7, 79], [3.2, 8], [0.298, 93], [11.0, 90], [1.1, 82], [3.8, 100], [1.9, 60]]],
  ['1628973', 'Jalen Brunson', 'NYK', 'G', 62, [[35.4, 90], [26.1, 95], [0.604, 76], [0.383, 68], [7.3, 91], [2.5, 34], [0.289, 90], [2.9, 12], [0.9, 41], [0.1, 8], [4.6, 81]]]
]

const value = ([v, p]: [number, number], rank: number, qualified = true) => ({
  value: v,
  raw: v,
  sample: 2300,
  qualified,
  percentile: qualified ? p : null,
  rank: qualified ? rank : null
})

const rows = (lines: Line[], unqualified: string[] = []) =>
  lines.map(([id, name, team, position, games, vals], i) => ({
    id,
    name,
    team,
    position,
    group: {},
    games,
    values: Object.fromEntries(
      ids.map((m, k) => [m, value(vals[k], i + 1, !unqualified.includes(id))])
    )
  })) as never

const board = (over: Record<string, unknown> = {}) =>
  ({
    entity: 'player',
    tab: 'ALL',
    columns: ids,
    sort: { by: 'pts', dir: 'desc' },
    mode: 'perGame',
    qualifiedOnly: true,
    team: null,
    ...over
  }) as never

// The leaderboard's own box: a bordered panel that scrolls both ways.
const box = {
  width: '100%',
  maxWidth: 1040,
  boxSizing: 'border-box',
  overflow: 'auto',
  border: '1px solid var(--line)',
  borderRadius: 8,
  background: 'var(--panel)'
} as const

const noop = (): void => undefined

export const PlayersPerGame = () => (
  <div style={box}>
    <LeaderTable
      rows={rows(LINES)}
      board={board()}
      tab={playerTab}
      columns={resultColumns()}
      byId={byId}
      selected={null}
      onSelect={noop}
      onOpen={noop}
      onSort={noop}
    />
  </div>
)

export const RowSelected = () => (
  <div style={box}>
    <LeaderTable
      rows={rows(LINES)}
      board={board({ sort: { by: 'ast', dir: 'desc' } })}
      tab={playerTab}
      columns={resultColumns()}
      byId={byId}
      selected="203999"
      onSelect={noop}
      onOpen={noop}
      onSort={noop}
    />
  </div>
)

export const BelowTheQualifyingSample = () => (
  <div style={box}>
    <LeaderTable
      rows={rows(LINES, ['1641705', '1629029'])}
      board={board({ qualifiedOnly: false })}
      tab={playerTab}
      columns={resultColumns()}
      byId={byId}
      selected={null}
      onSelect={noop}
      onOpen={noop}
      onSort={noop}
    />
  </div>
)

export const ShrunkRates = () => (
  <div style={box}>
    <LeaderTable
      rows={rows(LINES)}
      board={board({ shrunk: true, qualifiedOnly: false, sort: { by: 'ts_pct', dir: 'desc' } })}
      tab={playerTab}
      columns={resultColumns(['ts_pct', 'fg3_pct'])}
      byId={byId}
      selected={null}
      onSelect={noop}
      onOpen={noop}
      onSort={noop}
    />
  </div>
)

const teamMetric = (id: string, short: string, label: string, over: Record<string, unknown> = {}) =>
  metric(id, short, label, { entity: 'team', side: 'offense', family: 'ratings', ...over })

const teamMetrics = [
  teamMetric('team_w', 'W', 'Wins', { totalOnly: true }),
  teamMetric('team_l', 'L', 'Losses', { totalOnly: true, direction: 'lower' }),
  teamMetric('team_win_pct', 'WIN%', 'Winning percentage', {
    aggregation: 'ratio',
    unit: 'pct',
    decimals: 1
  }),
  teamMetric('team_ortg', 'ORTG', 'Offensive rating', {
    aggregation: 'ratio',
    unit: 'number',
    decimals: 1
  }),
  teamMetric('team_nrtg', 'NRTG', 'Net rating', {
    aggregation: 'ratio',
    unit: 'number',
    decimals: 1
  }),
  teamMetric('team_pace', 'PACE', 'Pace', {
    aggregation: 'ratio',
    unit: 'number',
    decimals: 1,
    direction: 'neutral'
  }),
  teamMetric('team_ts_pct', 'TS%', 'True shooting percentage', {
    aggregation: 'ratio',
    unit: 'pct',
    decimals: 1
  }),
  teamMetric('team_tov_pct', 'TOV%', 'Turnover percentage', {
    aggregation: 'ratio',
    unit: 'pct',
    decimals: 1,
    direction: 'lower'
  })
]
const teamById = new Map(teamMetrics.map((m) => [m.id as string, m])) as never
const teamIds = teamMetrics.map((m) => m.id as string)

const teamTab = {
  id: 'offense',
  label: 'Offense',
  title: 'team offense',
  entity: 'team',
  sides: ['offense'],
  groups: [
    ['Record', ['team_w', 'team_l', 'team_win_pct']],
    ['Rating', ['team_ortg', 'team_nrtg', 'team_pace']],
    ['Scoring', ['team_ts_pct']],
    ['Four factors', ['team_tov_pct']]
  ],
  sort: 'team_nrtg'
} as never

const TEAMS: [string, string, number, [number, number][]][] = [
  ['1610612760', 'Oklahoma City Thunder', 74, [[60, 100], [14, 100], [0.811, 100], [119.8, 93], [12.4, 100], [100.2, 62], [0.598, 86], [0.116, 100]]],
  ['1610612738', 'Boston Celtics', 73, [[54, 93], [19, 93], [0.74, 93], [120.4, 97], [8.9, 97], [96.4, 10], [0.601, 90], [0.121, 90]]],
  ['1610612739', 'Cleveland Cavaliers', 74, [[53, 90], [21, 90], [0.716, 90], [121.6, 100], [8.1, 93], [99.8, 55], [0.612, 100], [0.128, 66]]],
  ['1610612743', 'Denver Nuggets', 74, [[47, 76], [27, 76], [0.635, 76], [119.1, 90], [3.6, 72], [99.5, 48], [0.607, 97], [0.131, 52]]],
  ['1610612752', 'New York Knicks', 73, [[46, 72], [27, 72], [0.63, 72], [117.9, 83], [4.2, 79], [97.1, 17], [0.589, 72], [0.124, 79]]],
  ['1610612759', 'San Antonio Spurs', 73, [[33, 34], [40, 34], [0.452, 34], [112.6, 38], [-2.4, 34], [100.9, 76], [0.571, 34], [0.139, 28]]],
  ['1610612764', 'Washington Wizards', 74, [[16, 0], [58, 0], [0.216, 0], [105.9, 0], [-11.8, 0], [101.6, 86], [0.545, 3], [0.152, 3]]]
]

const teamRows = TEAMS.map(([id, name, games, vals], i) => ({
  id,
  name,
  team: null,
  position: null,
  group: {},
  games,
  values: Object.fromEntries(teamIds.map((m, k) => [m, value(vals[k], i + 1)]))
})) as never

const teamColumns = teamMetrics.map((m) => ({
  id: m.id,
  label: m.label,
  short: m.short,
  unit: m.unit,
  decimals: m.decimals,
  direction: m.direction,
  seasons: [2026],
  reason: null
})) as never

export const TeamsByNetRating = () => (
  <div style={box}>
    <LeaderTable
      rows={teamRows}
      board={
        {
          entity: 'team',
          tab: 'offense',
          columns: teamIds,
          sort: { by: 'team_nrtg', dir: 'desc' },
          mode: 'raw',
          qualifiedOnly: true,
          team: null
        } as never
      }
      tab={teamTab}
      columns={teamColumns}
      byId={teamById}
      selected={null}
      onSelect={noop}
      onOpen={noop}
      onSort={noop}
    />
  </div>
)
