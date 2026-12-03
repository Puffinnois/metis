import { GameChart } from 'metis-ui'

// A season's schedule: a game every two or three days from late October, home and away.
const OPPONENTS = [
  'HOU', 'SAC', 'DAL', 'IND', 'ATL', 'WAS', 'NOP', 'LAC', 'MEM', 'DET', 'CHA', 'GSW', 'LAL', 'UTA',
  'POR', 'MIN', 'PHX', 'BOS', 'DEN', 'SAS', 'MIL', 'ORL', 'TOR', 'NYK', 'CLE', 'MIA', 'PHI', 'BKN',
  'CHI', 'HOU', 'DAL', 'LAC', 'MEM', 'DEN', 'MIN', 'GSW', 'SAS', 'UTA', 'POR', 'SAC', 'PHX', 'LAL'
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function schedule(games: number): { key: string; label: string; title: string }[] {
  const day = new Date(Date.UTC(2025, 9, 21))
  return Array.from({ length: games }, (_, i) => {
    day.setUTCDate(day.getUTCDate() + (i % 3 === 2 ? 3 : 2))
    const label = `${MONTHS[day.getUTCMonth()]} ${day.getUTCDate()}`
    const opponent = OPPONENTS[i % OPPONENTS.length]
    return { key: `00225${String(i + 1).padStart(5, '0')}`, label, title: `${label} ${i % 2 ? '@' : 'vs'} ${opponent}` }
  })
}

const series = (id: string, label: string, values: (number | null)[]) => ({
  id,
  label,
  points: schedule(values.length).map((g, i) => ({ ...g, value: values[i] }))
})

const POINTS = [
  35, 31, 30, 23, 30, 31, 33, 35, 30, 28, 37, 33, 23, 31, 37, 28, 39, 30, 33, 29, 32, 24, 41, 27,
  34, 30, 26, 38, 31, 35, 29, 44, 32, 27, 36, 30, 33, 25, 40, 31
]
const MARGIN = [
  8, 12, -3, 21, 17, 6, 30, -5, 14, 9, 26, 11, -2, 19, 7, 33, 4, 15, -8, 22, 10, 18, 3, 27, -4, 13,
  16, 24, 5, -11, 20, 9, 14, 31, 2, 12, -6, 17, 23, 8, 15, 28, -1, 11, 19, 6
]
// A star who missed two weeks in December: the line breaks, it does not run across the gap.
const ASSISTS = [
  7, 5, 9, 6, 8, 4, 11, 7, 6, 9, 5, 8, null, null, null, null, null, 4, 6, 7, 10, 8, 5, 9, 7, 12, 6,
  8
]
const ODDS = [
  52, 55, 51, 58, 62, 64, 61, 67, 70, 68, 73, 77, 75, 80, 83, 81, 85, 88, 87, 90, 92, 91, 94, 95, 96,
  95, 97, 98, 98, 99
]

const panel = { width: 720, background: 'var(--panel)', padding: 16, borderRadius: 10 } as const

export const PointsByGame = () => (
  <div style={panel}>
    <GameChart
      series={series('pts', 'Points', POINTS)}
      format={(v) => v.toFixed(0)}
      label="Shai Gilgeous-Alexander points by game"
    />
  </div>
)

export const MarginByGame = () => (
  <div style={panel}>
    <GameChart
      series={series('margin', 'Margin', MARGIN)}
      format={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`}
      label="Oklahoma City Thunder margin by game"
    />
  </div>
)

export const GamesMissed = () => (
  <div style={panel}>
    <GameChart
      series={series('ast', 'Assists', ASSISTS)}
      format={(v) => v.toFixed(0)}
      label="Tyrese Haliburton assists by game"
    />
  </div>
)

export const PlayoffOdds = () => (
  <div style={panel}>
    <GameChart
      series={series('odds', 'Playoff odds', ODDS)}
      format={(v) => `${Math.round(v)}%`}
      height={150}
      label="Detroit Pistons playoff odds by game"
    />
  </div>
)

export const NoGames = () => (
  <div style={panel}>
    <GameChart
      series={series('pts', 'Points', [])}
      format={(v) => v.toFixed(0)}
      label="Joel Embiid points by game"
    />
  </div>
)
