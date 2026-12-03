import { StatSections } from 'metis-ui'

const info = (
  id: string,
  label: string,
  reliability: 'high' | 'medium' | 'low',
  over: Record<string, unknown> = {}
) => ({
  id,
  short: id.toUpperCase(),
  label,
  description: `${label}.`,
  family: 'traditional',
  entity: 'player',
  kind: 'recorded',
  aggregation: 'sum',
  unit: 'count',
  decimals: 1,
  direction: 'higher',
  sources: ['Box scores'],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'minutes',
  stability: {
    yearToYear: reliability === 'high' ? 0.78 : reliability === 'medium' ? 0.5 : 0.29,
    pairs: 3412,
    splitHalf: 0.88,
    halfPairs: 5120,
    prior: null,
    reliability,
    firstSeason: 1997,
    lastSeason: 2026,
    reason: null
  },
  ...over
})

const line = (
  id: string,
  label: string,
  value: string,
  percentile: number | null,
  rank: string | null,
  reliability: 'high' | 'medium' | 'low' = 'high',
  over: Record<string, unknown> = {}
) => ({
  metric: id,
  label,
  value,
  percentile,
  rank,
  missing: null,
  title: '',
  info: info(id, label, reliability, over),
  ...(over.missing ? { missing: over.missing } : {})
})

const scoring = {
  title: 'Scoring',
  note: 'Per game · among 71 qualified centers',
  lines: [
    line('pts', 'Points', '29.3', 99, '1st'),
    line('ts_pct', 'True shooting percentage', '66.2%', 97, '3rd', 'medium'),
    line('fg_pct', 'Field-goal percentage', '57.4%', 62, '28th', 'medium'),
    line('fg3_pct', 'Three-point percentage', '41.2%', 86, '9th', 'low'),
    line('ft_pct', 'Free-throw percentage', '80.6%', 79, '15th')
  ]
}

const creating = {
  title: 'Creating',
  lines: [
    line('ast', 'Assists', '10.4', 100, '1st'),
    line('tov', 'Turnovers', '3.3', 6, '67th', 'high', { direction: 'lower' }),
    line('usg_pct', 'Usage percentage', '29.6%', 92, null, 'high', { direction: 'neutral' }),
    line('ast_pct', 'Assist percentage', '44.8%', 100, '1st'),
    line('pot_ast', 'Potential assists', '17.9', 100, '1st', 'medium')
  ]
}

const boards = {
  title: 'Boards and defense',
  lines: [
    line('reb', 'Rebounds', '12.6', 98, '2nd'),
    line('oreb', 'Offensive rebounds', '2.9', 55, '32nd'),
    line('stl', 'Steals', '1.8', 97, '3rd', 'medium'),
    line('blk', 'Blocks', '0.7', 31, '49th'),
    line('def_rim_fg_pct', 'Field-goal percentage defended at the rim', '61.9%', 24, '54th', 'low', {
      direction: 'lower'
    })
  ]
}

const impact = {
  title: 'Impact',
  note: 'Models and composites',
  lines: [
    line('plus_minus', 'Plus-minus', '+9.4', 96, '4th', 'low'),
    line('gmsc', 'Game score', '27.1', 100, '1st'),
    line('per', 'Player efficiency rating', '32.0', 100, '1st'),
    line('ws_48', 'Win shares per 48 minutes', '0.307', 100, '1st', 'medium'),
    line('raptor', 'RAPTOR', '—', null, null, 'medium', {
      missing: 'Published from 2013-14 to 2022-23.'
    })
  ]
}

const sections = (s: unknown[]) => s as never

// A dashboard page wide enough for two columns of 480 px.
export const TwoColumns = () => (
  <div style={{ width: 1040 }}>
    <StatSections sections={sections([scoring, creating, boards, impact])} />
  </div>
)

// A narrow window: the grid falls to one column.
export const OneColumn = () => (
  <div style={{ width: 560 }}>
    <StatSections sections={sections([scoring, creating])} />
  </div>
)

// A category tab's open section: its head is the fold's button, so the lines go untitled.
export const UntitledUnderAFold = () => (
  <div style={{ width: 560 }}>
    <StatSections
      sections={sections([{ ...boards, title: '', note: undefined }])}
    />
  </div>
)
