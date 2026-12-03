import { FavouritesContext, PctChip, Scatter, scales } from 'metis-ui'

// The panel the Chart screen draws the scatter in.
const panel = {
  width: 840,
  background: 'var(--panel)',
  borderRadius: 10,
  padding: '12px 8px 4px',
  boxShadow: '0 0 0 1px var(--line)'
} as const

/** A small seeded generator, so the crowd falls the same way on every render. */
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

/** The axes' domains as the Chart screen gives them to `scales`: the field's least and most. */
function domainOf(dots: { x: number; y: number }[]) {
  const span = (vs: number[]): [number, number] => [Math.min(...vs), Math.max(...vs)]
  return { x: span(dots.map((d) => d.x)), y: span(dots.map((d) => d.y)) }
}

const mean = (vs: number[]): number => vs.reduce((t, v) => t + v, 0) / vs.length

/** 0–100 by rank among the dots; a lower-is-better metric ranks the other way. */
function percentiles(values: number[], lower = false): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  return values.map((v) => {
    const p = (sorted.indexOf(v) / (values.length - 1)) * 100
    return lower ? 100 - p : p
  })
}

// ───────────────────────── Players: usage against true shooting ─────────────────────────

// name, team, position, usage %, true shooting %, assist %
const STARS: [string, string, string, number, number, number][] = [
  ['Shai Gilgeous-Alexander', 'OKC', 'G', 33.8, 65.1, 31.2],
  ['Nikola Jokić', 'DEN', 'C', 29.4, 66.3, 44.8],
  ['Giannis Antetokounmpo', 'MIL', 'F', 35.1, 62.4, 33.0],
  ['Luka Dončić', 'LAL', 'G', 34.6, 59.8, 38.5],
  ['Anthony Edwards', 'MIN', 'G', 31.2, 59.1, 20.4],
  ['Jayson Tatum', 'BOS', 'F', 29.9, 58.6, 24.9],
  ['Stephen Curry', 'GSW', 'G', 28.6, 62.0, 28.7],
  ['Victor Wembanyama', 'SAS', 'C', 30.3, 60.7, 18.6],
  ['Cade Cunningham', 'DET', 'G', 32.4, 56.2, 41.6],
  ['Tyrese Haliburton', 'IND', 'G', 21.6, 61.9, 40.9],
  ['Rudy Gobert', 'MIN', 'C', 13.2, 68.8, 6.1],
  ['Jarrett Allen', 'CLE', 'C', 15.4, 71.2, 9.3],
  ['Jordan Poole', 'NOP', 'G', 28.1, 53.4, 21.5],
  ['Kyle Kuzma', 'MIL', 'F', 24.4, 51.2, 12.8],
  ['Mikal Bridges', 'NYK', 'F', 18.9, 58.3, 14.0],
  ['Josh Hart', 'NYK', 'G', 13.9, 60.9, 21.1],
  ['Donovan Mitchell', 'CLE', 'G', 30.8, 58.9, 25.3],
  ['Devin Booker', 'PHX', 'G', 29.2, 59.4, 30.6],
  ['Kevin Durant', 'HOU', 'F', 28.4, 64.2, 19.7],
  ['Jalen Brunson', 'NYK', 'G', 30.1, 60.3, 33.4],
  ['Trae Young', 'ATL', 'G', 29.7, 57.1, 46.2],
  ['Paolo Banchero', 'ORL', 'F', 31.5, 55.4, 23.8],
  ['Domantas Sabonis', 'SAC', 'C', 21.3, 65.4, 27.9],
  ['Derrick White', 'BOS', 'G', 19.6, 60.1, 21.0]
]
const SURNAMES = [
  'Okafor', 'Reyes', 'Lindqvist', 'Moreau', 'Achebe', 'Tanaka', 'Whitfield', 'Barros', 'Kowalski',
  'Santoro', 'Hale', 'Diallo', 'Novak', 'Prescott', 'Idowu', 'Brandt', 'Marsh', 'Ferreira', 'Osei',
  'Calloway', 'Petrov', 'Nwosu', 'Larkin', 'Vega', 'Stroud', 'Amari', 'Keane', 'Bellamy', 'Soto',
  'Rhodes', 'Mbeki', 'Tolliver', 'Arden', 'Castell', 'Yoon', 'Driscoll', 'Faure', 'Ojo', 'Pruitt',
  'Sandoval', 'Vance', 'Winslow', 'Zubov', 'Hartley', 'Ibarra', 'Jovic'
]
const FIRST = ['Malik', 'Tre', 'Jalen', 'Mateo', 'Isaiah', 'Dario', 'Kobe', 'Luca', 'Amir', 'Cole']
const TEAMS = [
  'ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL',
  'MEM', 'MIA', 'MIL', 'MIN', 'NOP', 'NYK', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR',
  'UTA', 'WAS'
]

function playerDots(search: string, picks: string[]) {
  const next = seeded(7)
  const crowd = SURNAMES.map((surname, i): [string, string, string, number, number, number] => {
    const usage = 12 + next() * 15
    return [
      `${FIRST[i % FIRST.length]} ${surname}`,
      TEAMS[(i * 7) % TEAMS.length],
      ['G', 'F', 'C'][i % 3],
      Number(usage.toFixed(1)),
      Number((52 + next() * 11 + (usage - 20) * 0.08).toFixed(1)),
      Number((6 + next() * 20).toFixed(1))
    ]
  })
  const rows = [...crowd, ...STARS]
  const pu = percentiles(rows.map((r) => r[3]))
  const pt = percentiles(rows.map((r) => r[4]))
  const pa = percentiles(rows.map((r) => r[5]))
  return rows.map(([name, team, position, usage, ts, ast], i) => ({
    id: `p${i}`,
    name,
    team,
    position,
    x: usage,
    y: ts,
    qualified: true,
    values: { usg_pct: usage, ts_pct: ts, ast_pct: ast },
    percentiles: { usg_pct: pu[i], ts_pct: pt[i], ast_pct: pa[i] },
    category: position,
    matched: search !== '' && name.toLowerCase().includes(search),
    pick: picks.indexOf(name),
    games: 58 + (i % 20),
    sample: Math.round(usage * 38)
  }))
}

const one = (v: number) => `${v.toFixed(1)}%`
const whole = (v: number) => `${v.toFixed(0)}%`

const playerCard = (d: ReturnType<typeof playerDots>[number]) => ({
  title: d.name,
  sub: `${d.team} · ${d.position}`,
  lines: [
    {
      label: 'Usage percentage',
      text: one(d.x),
      chip: <PctChip percentile={d.percentiles.usg_pct} qualified={d.qualified} />
    },
    {
      label: 'True shooting percentage',
      text: one(d.y),
      chip: <PctChip percentile={d.percentiles.ts_pct} qualified={d.qualified} />
    }
  ],
  sample: `${d.games} G · ${d.sample.toLocaleString('en-US')} true shooting attempts`
})

const playerCorners = {
  tr: 'High usage, efficient',
  tl: 'Low usage, efficient',
  br: 'High usage, inefficient',
  bl: 'Low usage, inefficient'
}

function Players({
  search = '',
  picks = [],
  size = null,
  colour = null
}: {
  search?: string
  picks?: string[]
  size?: string | null
  colour?: string | null
}) {
  const dots = playerDots(search, picks)
  // Searched and picked dots are drawn last, over the crowd.
  const special = (d: (typeof dots)[number]) => d.matched || d.pick >= 0
  const ordered = [...dots.filter((d) => !special(d)), ...dots.filter(special)]
  return (
    <div style={panel}>
      <Scatter
        entity="player"
        dots={ordered}
        scales={scales(domainOf(dots), { x: false, y: false })}
        mean={{ x: mean(dots.map((d) => d.x)), y: mean(dots.map((d) => d.y)) }}
        corners={playerCorners}
        xLabel="Usage percentage"
        yLabel="True shooting percentage"
        format={{ x: whole, y: whole }}
        size={size}
        colour={colour}
        card={playerCard}
        onOpen={() => undefined}
        onPick={() => undefined}
        label="True shooting percentage against Usage percentage"
      />
    </div>
  )
}

export const PlayersUsageVsEfficiency = () => <Players />

export const SearchedAndPicked = () => (
  <Players search="wemb" picks={['Shai Gilgeous-Alexander', 'Nikola Jokić', 'Luka Dončić']} />
)

export const SizedAndColouredByAssistPercentage = () => (
  <Players size="ast_pct" colour="ast_pct" />
)

export const ColouredByPosition = () => <Players colour="@position" />

/** The favourites the chart reads from the provider above the shell, by the dots' ids. */
function Starred({ names, children }: { names: string[]; children: React.ReactNode }) {
  const players = new Set(
    playerDots('', [])
      .filter((d) => names.includes(d.name))
      .map((d) => d.id)
  )
  const teams = new Set<string>()
  const value = {
    players,
    teams,
    isFavourite: (kind: 'player' | 'team', id: string) =>
      (kind === 'player' ? players : teams).has(id),
    toggle: () => undefined,
    all: { nba: [], wnba: [], ncaam: [], ncaaw: [] },
    ready: true
  }
  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>
}

const FAVOURITES = ['Victor Wembanyama', 'Stephen Curry', 'Cade Cunningham', 'Josh Hart']

/** Favourites are gold with a gold ring, drawn over the crowd. */
export const FavouritesInGold = () => (
  <Starred names={FAVOURITES}>
    <Players />
  </Starred>
)

/** Under a colour-by a favourite keeps its heat colour and takes a wider gold ring. */
export const FavouritesUnderAColourBy = () => (
  <Starred names={FAVOURITES}>
    <Players colour="ts_pct" />
  </Starred>
)

// ───────────────────────── Teams: offense against defense ─────────────────────────

// code, name, conference, offensive rating, defensive rating
const CLUBS: [string, string, string, number, number][] = [
  ['OKC', 'Oklahoma City Thunder', 'West', 119.2, 106.6],
  ['BOS', 'Boston Celtics', 'East', 119.5, 110.1],
  ['CLE', 'Cleveland Cavaliers', 'East', 121.0, 111.8],
  ['DEN', 'Denver Nuggets', 'West', 118.9, 115.1],
  ['NYK', 'New York Knicks', 'East', 117.3, 113.3],
  ['HOU', 'Houston Rockets', 'West', 114.9, 110.3],
  ['MIN', 'Minnesota Timberwolves', 'West', 115.7, 110.8],
  ['LAL', 'Los Angeles Lakers', 'West', 115.0, 113.8],
  ['GSW', 'Golden State Warriors', 'West', 114.2, 111.0],
  ['LAC', 'LA Clippers', 'West', 114.3, 109.4],
  ['MEM', 'Memphis Grizzlies', 'West', 117.2, 112.6],
  ['IND', 'Indiana Pacers', 'East', 115.4, 113.3],
  ['MIL', 'Milwaukee Bucks', 'East', 115.1, 112.7],
  ['DET', 'Detroit Pistons', 'East', 114.6, 112.5],
  ['ORL', 'Orlando Magic', 'East', 108.9, 109.1],
  ['SAC', 'Sacramento Kings', 'West', 115.3, 115.3],
  ['ATL', 'Atlanta Hawks', 'East', 113.7, 114.8],
  ['DAL', 'Dallas Mavericks', 'West', 114.0, 115.0],
  ['MIA', 'Miami Heat', 'East', 112.4, 112.0],
  ['CHI', 'Chicago Bulls', 'East', 113.2, 114.8],
  ['PHX', 'Phoenix Suns', 'West', 115.0, 117.7],
  ['SAS', 'San Antonio Spurs', 'West', 113.5, 116.3],
  ['POR', 'Portland Trail Blazers', 'West', 110.9, 113.7],
  ['TOR', 'Toronto Raptors', 'East', 109.6, 113.6],
  ['PHI', 'Philadelphia 76ers', 'East', 111.0, 117.3],
  ['BKN', 'Brooklyn Nets', 'East', 108.1, 115.4],
  ['NOP', 'New Orleans Pelicans', 'West', 109.7, 119.1],
  ['UTA', 'Utah Jazz', 'West', 110.2, 119.4],
  ['CHA', 'Charlotte Hornets', 'East', 106.7, 115.7],
  ['WAS', 'Washington Wizards', 'East', 105.8, 118.0]
]

function teamDots(coloured: boolean) {
  const po = percentiles(CLUBS.map((c) => c[3]))
  const pd = percentiles(CLUBS.map((c) => c[4]), true)
  return CLUBS.map(([code, name, conference, ortg, drtg], i) => ({
    id: `16106127${37 + i}`,
    name,
    team: code,
    position: null,
    x: ortg,
    y: drtg,
    qualified: true,
    values: { team_ortg: ortg, team_drtg: drtg },
    percentiles: { team_ortg: po[i], team_drtg: pd[i] },
    category: coloured ? conference : null,
    matched: false,
    pick: -1,
    games: 82,
    sample: null
  }))
}

const rating = (v: number) => v.toFixed(1)

function Teams({ colour = null }: { colour?: string | null }) {
  const dots = teamDots(colour !== null)
  return (
    <div style={panel}>
      <Scatter
        entity="team"
        dots={dots}
        // A lower defensive rating is better, so that axis runs reversed: up and right is better.
        scales={scales(domainOf(dots), { x: false, y: true })}
        mean={{ x: mean(dots.map((d) => d.x)), y: mean(dots.map((d) => d.y)) }}
        corners={{
          tr: 'Good offense, good defense',
          tl: 'Poor offense, good defense',
          br: 'Good offense, poor defense',
          bl: 'Poor offense, poor defense'
        }}
        xLabel="Offensive rating"
        yLabel="Defensive rating ↓"
        format={{ x: rating, y: rating }}
        size={null}
        colour={colour}
        card={(d) => ({
          title: d.name,
          sub: d.team ?? d.id,
          lines: [],
          sample: `${d.games} G`
        })}
        onOpen={() => undefined}
        onPick={() => undefined}
        label="Defensive rating against Offensive rating"
      />
    </div>
  )
}

export const TeamsOffenseVsDefense = () => <Teams />

export const TeamsColouredByConference = () => <Teams colour="@conference" />
