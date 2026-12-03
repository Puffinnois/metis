import { useEffect } from 'react'
import { CareerStrip } from 'metis-ui'

// The strip takes the other league's career as a prop, and reads two things through the app's
// bridge when it mounts: which leagues are downloaded (`api.leagues.downloads`, then each one's
// `api.stats.status`), and the player's own seasons (`api.stats.query`). The stand-in bridge holds
// no data, so this file answers those three calls. The league on screen is the NBA; its pair is
// NCAA Men.

const VERSION = '2026-06-18T09:12:44.000Z'
const FLAGG = '1642843'
const BANCHERO = '1631094'
const WEMBANYAMA = '1641705'
const WILLIAMSON = '1629627'

// season, team code, games, then the per-game line the strip shows.
type Own = [number, string, number, number, number, number, number, number, number, number, number, number]
const OWN: Record<string, { name: string; lines: Own[] }> = {
  [FLAGG]: {
    name: 'Cooper Flagg',
    lines: [[2026, 'DAL', 76, 33.8, 18.9, 7.4, 4.3, 1.3, 1.0, 0.468, 0.341, 0.792]]
  },
  [BANCHERO]: {
    name: 'Paolo Banchero',
    lines: [
      [2023, 'ORL', 72, 33.8, 20.0, 6.9, 3.7, 0.8, 0.5, 0.427, 0.298, 0.738],
      [2024, 'ORL', 80, 35.0, 22.6, 6.9, 5.4, 0.9, 0.6, 0.455, 0.339, 0.725],
      [2025, 'ORL', 46, 34.4, 25.9, 7.5, 4.8, 0.8, 0.6, 0.452, 0.32, 0.727],
      [2026, 'ORL', 74, 35.1, 24.3, 7.8, 5.1, 0.9, 0.6, 0.461, 0.331, 0.741]
    ]
  }
}
const METRICS = ['min', 'pts', 'reb', 'ast', 'stl', 'blk', 'fg_pct', 'fg3_pct', 'ft_pct']

const value = (v: number) => ({
  value: v,
  raw: v,
  sample: null,
  qualified: true,
  percentile: null,
  rank: null
})

const never = new Promise<never>(() => {})
const bridge = (window as any).api

// The strip's own query: the player's seasons, per game, a row a season.
bridge.stats.query = (_league: string, query: { scope: { players?: string[] } }) => {
  const id = query.scope.players?.[0] ?? ''
  const own = OWN[id]
  if (!own) return never
  const rows = own.lines.map(([season, team, games, ...line]) => ({
    id,
    name: own.name,
    team,
    position: 'F',
    group: { season },
    games,
    values: Object.fromEntries(METRICS.map((m, i) => [m, value(line[i])]))
  }))
  return Promise.resolve({ grain: 'season', columns: [], rows, total: rows.length, notes: [], ms: 4 })
}
bridge.stats.status = () => Promise.resolve({ builtAt: VERSION })

// The downloads read names no player, so it cannot tell one story from another by what it is
// asked. Each story says what it wants just before its strip mounts: a sibling's effect runs first.
let collegeOn = true
const download = (league: string, on: boolean) => ({
  league,
  on,
  hasFile: on,
  fileBytes: on ? 2_400_000_000 : 0,
  hasData: on,
  roomNeeded: 0
})
bridge.leagues.downloads = () =>
  Promise.resolve({
    decided: true,
    leagues: [download('nba', true), download('ncaam', collegeOn)],
    freeBytes: 180_000_000_000
  })
function College({ on }: { on: boolean }): null {
  useEffect(() => {
    collegeOn = on
  }, [on])
  return null
}

const team = (id: string, code: string, name: string) => ({
  id,
  code,
  name,
  conference: null,
  division: null
})
const TEAMS = [
  team('1610612742', 'DAL', 'Dallas Mavericks'),
  team('1610612753', 'ORL', 'Orlando Magic')
]
const data = {
  status: null,
  catalogue: [],
  byId: new Map(),
  seasons: [2023, 2024, 2025, 2026].map((season) => ({
    season,
    firstDate: `${season - 1}-10-21`,
    lastDate: `${season}-06-18`,
    types: [{ type: 'regular', games: 1230 }],
    teams: TEAMS
  })),
  version: VERSION,
  error: null
} as never

const read = (career: unknown) => ({ value: career, error: null, loading: false }) as never

// A college season's totals, as the read gives them.
const college = (
  season: number,
  school: string,
  gameType: string | null,
  [games, minutes, pts, reb, ast, stl, blk, fgm, fga, fg3m, fg3a, ftm, fta]: number[]
) => ({
  season,
  gameType,
  teams: [school],
  teamsInOrder: true,
  games,
  starts: games,
  minutes,
  pts,
  reb,
  oreb: null,
  ast,
  stl,
  blk,
  tov: null,
  pf: null,
  fgm,
  fga,
  fg3m,
  fg3a,
  ftm,
  fta
})

const draft = (draftYear: number, club: string, organization: string, type = 'College/University') => ({
  league: 'nba',
  draftYear,
  round: 1,
  roundPick: 1,
  overallPick: 1,
  team: club,
  organization,
  organizationType: type
})

const FLAGG_CAREER = {
  league: 'ncaam',
  link: { method: 'draft', playerId: '4433137', espnId: 4433137, name: 'Cooper Flagg' },
  draft: draft(2025, 'Dallas Mavericks', 'Duke'),
  source: { kind: 'metis', label: 'Metis' },
  seasons: [
    college(2025, 'Duke Blue Devils', 'regular', [37, 1134, 711, 277, 155, 52, 50, 240, 499, 52, 135, 179, 213])
  ],
  reason: null
}

const BANCHERO_CAREER = {
  league: 'ncaam',
  link: { method: 'draft', playerId: null, espnId: 4432573, name: 'Paolo Banchero' },
  draft: draft(2022, 'Orlando Magic', 'Duke'),
  source: { kind: 'espn', label: 'ESPN season totals' },
  seasons: [
    college(2022, 'Duke Blue Devils', null, [39, 1284, 671, 303, 124, 42, 36, 239, 500, 52, 154, 141, 194])
  ],
  reason: null
}

const WEMBANYAMA_CAREER = {
  league: 'ncaam',
  link: null,
  draft: draft(2023, 'San Antonio Spurs', 'Metropolitans 92 (France)', 'Other Team/Club'),
  source: null,
  seasons: [],
  reason: { kind: 'drafted-abroad', text: 'Drafted from a club, not a college.' }
}

const WILLIAMSON_CAREER = {
  league: 'ncaam',
  link: null,
  draft: draft(2019, 'New Orleans Pelicans', 'Duke'),
  source: null,
  seasons: [],
  reason: {
    kind: 'college-before-window',
    text: 'College seasons before 2021-22 are not in Metis.'
  }
}

const open = () => {}
// The table needs about 980 px before it scrolls, and pulls itself 8 px left for the favourite’s edge.
const page = { width: 1000, paddingLeft: 8 } as const

// NCAA Men downloaded: the college season from Metis's own lines, the draft between, then the NBA
// season, marked as this page's. The college row and the draft row open their pages.
export const CollegeThenPro = () => (
  <div style={page}>
    <College on />
    <CareerStrip
      data={data}
      player={FLAGG}
      playerName="Cooper Flagg"
      career={read(FLAGG_CAREER)}
      onOpenData={open}
      onOpenPage={open}
    />
  </div>
)

// NCAA Men not downloaded: the college season from ESPN's totals, and the way to the Data panel.
export const CollegeNotDownloaded = () => (
  <div style={page}>
    <College on={false} />
    <CareerStrip
      data={data}
      player={BANCHERO}
      playerName="Paolo Banchero"
      career={read(BANCHERO_CAREER)}
      onOpenData={open}
      onOpenPage={open}
    />
  </div>
)

// No college career, with the reason the draft gives: one line under the heading.
export const DraftedFromAClub = () => (
  <div style={page}>
    <College on />
    <CareerStrip
      data={data}
      player={WEMBANYAMA}
      playerName="Victor Wembanyama"
      career={read(WEMBANYAMA_CAREER)}
    />
  </div>
)

// A college career before the seasons Metis loads.
export const CollegeBeforeTheWindow = () => (
  <div style={page}>
    <College on />
    <CareerStrip
      data={data}
      player={WILLIAMSON}
      playerName="Zion Williamson"
      career={read(WILLIAMSON_CAREER)}
    />
  </div>
)
