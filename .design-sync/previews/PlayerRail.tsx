import { PlayerRail } from 'metis-ui'

const metric = (id: string, label: string, short: string) => ({
  id,
  label,
  short,
  description: label,
  family: 'traditional',
  entity: 'player',
  kind: 'recorded',
  aggregation: 'sum',
  unit: 'count',
  decimals: 1,
  direction: 'higher',
  sources: ["The NBA's box scores"],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'games',
  stability: null
})

const byId = new Map(
  [
    metric('pts', 'Points', 'PTS'),
    metric('reb', 'Rebounds', 'REB'),
    metric('ast', 'Assists', 'AST'),
    metric('stl', 'Steals', 'STL'),
    metric('blk', 'Blocks', 'BLK'),
    metric('ts_pct', 'True shooting percentage', 'TS%'),
    metric('usg_pct', 'Usage percentage', 'USG%')
  ].map((m) => [m.id, m])
)

const TEAMS = [
  { id: '1610612738', code: 'BOS', name: 'Boston Celtics', conference: 'east', division: 'atlantic' },
  { id: '1610612743', code: 'DEN', name: 'Denver Nuggets', conference: 'west', division: 'northwest' },
  { id: '1610612752', code: 'NYK', name: 'New York Knicks', conference: 'east', division: 'atlantic' },
  {
    id: '1610612760',
    code: 'OKC',
    name: 'Oklahoma City Thunder',
    conference: 'west',
    division: 'northwest'
  },
  { id: '1610612759', code: 'SAS', name: 'San Antonio Spurs', conference: 'west', division: 'southwest' }
]

const LEADERS: [string, string, string, string][] = [
  ['Luka Doncic', 'LAL', 'G', '33.4'],
  ['Shai Gilgeous-Alexander', 'OKC', 'G', '32.1'],
  ['Giannis Antetokounmpo', 'MIL', 'F', '30.6'],
  ['Tyrese Maxey', 'PHI', 'G', '29.8'],
  ['Nikola Jokic', 'DEN', 'C', '29.2'],
  ['Anthony Edwards', 'MIN', 'G', '28.5'],
  ['Donovan Mitchell', 'CLE', 'G', '28.1'],
  ['Jaylen Brown', 'BOS', 'F', '27.6'],
  ['Jalen Brunson', 'NYK', 'G', '27.3'],
  ['Victor Wembanyama', 'SAS', 'C', '26.4'],
  ['Kevin Durant', 'HOU', 'F', '25.9'],
  ['Cade Cunningham', 'DET', 'G', '25.7'],
  ['Devin Booker', 'PHX', 'G', '25.2'],
  ['Lauri Markkanen', 'UTA', 'F', '24.8'],
  ['Stephen Curry', 'GSW', 'G', '24.6'],
  ['Jamal Murray', 'DEN', 'G', '23.9'],
  ['Paolo Banchero', 'ORL', 'F', '23.5'],
  ['Trae Young', 'ATL', 'G', '23.1'],
  ['Karl-Anthony Towns', 'NYK', 'C', '22.7'],
  ['Alperen Sengun', 'HOU', 'C', '22.3'],
  ['Franz Wagner', 'ORL', 'F', '21.9'],
  ['Pascal Siakam', 'IND', 'F', '21.4'],
  ['Jalen Johnson', 'ATL', 'F', '21.0'],
  ['Austin Reaves', 'LAL', 'G', '20.7'],
  ['Deni Avdija', 'POR', 'F', '20.3'],
  ['Scottie Barnes', 'TOR', 'F', '19.8'],
  ['Evan Mobley', 'CLE', 'C', '19.4'],
  ['Chet Holmgren', 'OKC', 'C', '18.9'],
  ['Bam Adebayo', 'MIA', 'C', '18.2'],
  ['Josh Giddey', 'CHI', 'G', '17.6']
]

const heatAt = (i: number, n: number): string => {
  const p = 1 - i / Math.max(1, n - 1)
  return p > 0.9 ? 'h3' : p > 0.75 ? 'h2' : p > 0.6 ? 'h1' : p > 0.4 ? 'n' : p > 0.2 ? 'l1' : 'l2'
}

const leaders = LEADERS.map(([name, team, position, value], i) => ({
  id: `p${i + 1}`,
  name,
  team,
  position,
  rank: i + 1,
  value,
  heat: heatAt(i, LEADERS.length),
  title: `${value} points per game`
}))

const THUNDER = [
  { id: 'p2', name: 'Shai Gilgeous-Alexander', team: 'OKC', position: 'G', rank: 1, value: '32.1', heat: 'h3', title: '' },
  { id: 'p28', name: 'Chet Holmgren', team: 'OKC', position: 'C', rank: 2, value: '18.9', heat: 'h1', title: '' },
  { id: 'o3', name: 'Jalen Williams', team: 'OKC', position: 'F', rank: 3, value: '17.4', heat: 'h1', title: '' },
  { id: 'o4', name: 'Ajay Mitchell', team: 'OKC', position: 'G', rank: 4, value: '14.2', heat: 'n', title: '' },
  { id: 'o5', name: 'Isaiah Hartenstein', team: 'OKC', position: 'C', rank: 5, value: '11.8', heat: 'n', title: '' },
  { id: 'o6', name: 'Aaron Wiggins', team: 'OKC', position: 'G', rank: 6, value: '10.1', heat: 'l1', title: '' },
  { id: 'o7', name: 'Luguentz Dort', team: 'OKC', position: 'G', rank: 7, value: '8.6', heat: 'l1', title: '' },
  { id: 'o8', name: 'Cason Wallace', team: 'OKC', position: 'G', rank: 8, value: '7.9', heat: 'l2', title: '' },
  // Below the minimum, listed because theirs is the page on screen.
  { id: 'o9', name: 'Nikola Topic', team: 'OKC', position: 'G', rank: null, value: '6.3', heat: 'n', title: '' }
]

const keep = (): void => {}

// The rail fills the height of the player page beside it.
const frame = (height: number) =>
  ({ display: 'flex', height, background: 'var(--bg)', color: 'var(--fg)' }) as const

const base = {
  position: 'ALL',
  onPosition: keep,
  metric: 'pts',
  onMetric: keep,
  teams: TEAMS,
  team: null,
  onTeam: keep,
  loading: false,
  error: null,
  range: 'Whole season',
  byId,
  selected: 'p2',
  onSelect: keep
}

export const Ranked = () => (
  <div style={frame(560)}>
    <PlayerRail {...base} rows={() => leaders} />
  </div>
)

export const OneTeam = () => (
  <div style={frame(540)}>
    <PlayerRail
      {...base}
      position="ALL"
      team="1610612760"
      selected="o9"
      rows={() => THUNDER}
    />
  </div>
)

export const Centers = () => (
  <div style={frame(440)}>
    <PlayerRail
      {...base}
      position="C"
      selected="p10"
      rows={() =>
        leaders
          .filter((r) => r.position === 'C')
          .map((r, i, all) => ({ ...r, rank: i + 1, heat: heatAt(i, all.length) }))
      }
    />
  </div>
)

export const Loading = () => (
  <div style={frame(320)}>
    <PlayerRail {...base} loading selected={null} rows={() => []} />
  </div>
)

export const NoneQualified = () => (
  <div style={frame(320)}>
    <PlayerRail
      {...base}
      team="1610612759"
      range="Last 5 games"
      selected={null}
      rows={() => []}
    />
  </div>
)

export const Failed = () => (
  <div style={frame(320)}>
    <PlayerRail
      {...base}
      selected={null}
      error="The stats could not be read. Refresh the data and try again."
      rows={() => []}
    />
  </div>
)
