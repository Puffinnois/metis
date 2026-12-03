import { ColumnPicker } from 'metis-ui'

const metric = (id: string, short: string, label: string, placement: string) => ({
  id,
  short,
  label,
  description: `${label}.`,
  family: 'traditional',
  categories: [placement],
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
  stability: null
})

const catalogue = [
  metric('min', 'MIN', 'Minutes', 'playing_time.minutes'),
  metric('pts', 'PTS', 'Points', 'scoring.points'),
  metric('fg3m', '3PM', 'Three-pointers made', 'shooting.threes'),
  metric('ast', 'AST', 'Assists', 'playmaking.assists'),
  metric('tov', 'TOV', 'Turnovers', 'playmaking.turnovers'),
  metric('reb', 'REB', 'Rebounds', 'rebounding.totals'),
  metric('stl', 'STL', 'Steals', 'defense.steals'),
  metric('blk', 'BLK', 'Blocks', 'defense.blocks')
] as never

const tab = {
  id: 'ALL',
  label: 'All players',
  title: 'player',
  entity: 'player',
  groups: [
    ['Playing time', ['min']],
    ['Scoring', ['pts', 'fg3m']],
    ['Creating', ['ast', 'tov']],
    ['Boards and defense', ['reb', 'stl', 'blk']]
  ],
  sort: 'pts',
  qualifier: 'min'
} as never

const noop = (): void => undefined

// The leaderboard's toolbar ends with the picker; the count beside the label is the board's columns.
export const DefaultColumns = () => (
  <ColumnPicker
    tab={tab}
    catalogue={catalogue}
    columns={['min', 'pts', 'fg3m', 'ast', 'tov', 'reb', 'stl', 'blk']}
    onChange={noop}
    onReset={noop}
  />
)

export const OneColumnLeft = () => (
  <ColumnPicker tab={tab} catalogue={catalogue} columns={['pts']} onChange={noop} onReset={noop} />
)

export const InACategory = () => (
  <ColumnPicker
    tab={tab}
    catalogue={catalogue}
    columns={['pts', 'fg3m', 'ast']}
    category="scoring"
    onChange={noop}
    onReset={noop}
  />
)
