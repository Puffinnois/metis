import { PlayerHighs } from 'metis-ui'

// The Highs tab reads every game line of a player through the app's bridge
// (`api.stats.playerGames`) and works its tables out from them. The stand-in bridge holds no data,
// so this file answers that one call, by the player's id; a player it does not know is left
// unanswered and the tab stays in its wait.

// A fixed sequence, so every capture reads the same games.
const sequence = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// What a player averages at their peak; a season's `level` scales the volume.
interface Profile {
  minutes: number
  fga: number
  fg: number
  fg3a: number
  fg3: number
  fta: number
  ft: number
  oreb: number
  dreb: number
  ast: number
  stl: number
  blk: number
  tov: number
}

const OPPONENTS = [
  ['1610612738', 'BOS'],
  ['1610612744', 'GSW'],
  ['1610612747', 'LAL'],
  ['1610612749', 'MIL'],
  ['1610612756', 'PHX'],
  ['1610612748', 'MIA'],
  ['1610612752', 'NYK'],
  ['1610612760', 'OKC'],
  ['1610612743', 'DEN'],
  ['1610612758', 'SAC'],
  ['1610612745', 'HOU'],
  ['1610612763', 'MEM'],
  ['1610612755', 'PHI'],
  ['1610612739', 'CLE']
]

const day = (season: number, offset: number): string =>
  new Date(Date.UTC(season - 1, 9, 23 + offset)).toISOString().slice(0, 10)

// A player's regular-season lines, oldest first: `seasons` is [season, team, games, level].
function lines(
  seed: number,
  profile: Profile,
  seasons: [number, string, number, number][]
): unknown[] {
  const next = sequence(seed)
  // A count around its mean, never below 0.
  const around = (mean: number, spread = 0.5): number =>
    Math.max(0, Math.round(mean * (1 + spread * (next() + next() + next() - 1.5))))
  // A small count, which is 0 in many games and now and then several times its mean.
  const few = (mean: number): number => {
    const floor = Math.exp(-mean)
    let n = 0
    for (let p = next(); p > floor; p *= next()) n++
    return n
  }
  const made = (attempts: number, rate: number): number => {
    let n = 0
    for (let i = 0; i < attempts; i++) if (next() < rate) n++
    return n
  }
  return seasons.flatMap(([season, team, games, level]) =>
    Array.from({ length: games }, (_, i) => {
      const [opponentId, opponent] = OPPONENTS.filter(([, code]) => code !== team)[
        (i * 5 + season) % (OPPONENTS.length - 1)
      ]
      const fg3a = around(profile.fg3a * level)
      const fg2a = around((profile.fga - profile.fg3a) * level)
      const fg3m = made(fg3a, profile.fg3)
      const fgm = fg3m + made(fg2a, profile.fg + 0.07)
      const fta = few(profile.fta * level)
      const ftm = made(fta, profile.ft)
      const oreb = few(profile.oreb * level)
      const dreb = few(profile.dreb * level)
      const seconds = Math.min(48 * 60, around(profile.minutes * 60 * (0.7 + 0.3 * level), 0.22))
      const margin = Math.round(34 * (next() + next() - 0.94))
      return {
        gameId: `002${String(season - 1).slice(2)}0${String(i * 15 + 11).padStart(4, '0')}`,
        date: day(season, Math.floor((i * 172) / games)),
        season,
        gameType: 'regular',
        team,
        opponentId,
        opponent,
        home: i % 2 === 0,
        won: margin > 0,
        counts: [
          seconds,
          fgm,
          fg2a + fg3a,
          fg3m,
          fg3a,
          ftm,
          fta,
          oreb,
          dreb,
          oreb + dreb,
          few(profile.ast * level),
          few(profile.stl),
          few(profile.blk),
          few(profile.tov * level),
          few(2.4),
          2 * fgm + fg3m + ftm,
          margin
        ]
      }
    })
  )
}

const DONCIC = '1629029'
const WEMBANYAMA = '1641705'
const NOT_BUILT = '1630162'
const WAITING = '1628983'

const ANSWERS: Record<string, unknown> = {
  // Eight seasons of a scorer who also passes and rebounds: triple-doubles and 40-point games.
  [DONCIC]: {
    playerId: DONCIC,
    games: lines(
      77,
      {
        minutes: 36.5,
        fga: 21.5,
        fg: 0.47,
        fg3a: 9.4,
        fg3: 0.355,
        fta: 8.6,
        ft: 0.76,
        oreb: 0.9,
        dreb: 7.9,
        ast: 8.7,
        stl: 1.3,
        blk: 0.4,
        tov: 4.0
      },
      [
        [2019, 'DAL', 72, 0.74],
        [2020, 'DAL', 61, 0.96],
        [2021, 'DAL', 66, 0.94],
        [2022, 'DAL', 65, 0.98],
        [2023, 'DAL', 66, 1.06],
        [2024, 'DAL', 70, 1.1],
        [2025, 'LAL', 50, 0.97],
        [2026, 'LAL', 71, 1.04]
      ]
    ),
    draftYear: 2018,
    reason: null
  },
  // Three seasons of a shot blocker.
  [WEMBANYAMA]: {
    playerId: WEMBANYAMA,
    games: lines(
      5,
      {
        minutes: 32.5,
        fga: 18.2,
        fg: 0.48,
        fg3a: 8.1,
        fg3: 0.345,
        fta: 5.2,
        ft: 0.82,
        oreb: 2.0,
        dreb: 9.0,
        ast: 3.8,
        stl: 1.2,
        blk: 3.7,
        tov: 3.3
      },
      [
        [2024, 'SAS', 71, 0.9],
        [2025, 'SAS', 46, 1.02],
        [2026, 'SAS', 68, 1.08]
      ]
    ),
    draftYear: 2023,
    reason: null
  },
  [NOT_BUILT]: {
    playerId: NOT_BUILT,
    games: [],
    draftYear: null,
    reason: 'Built at this league’s next refresh.'
  }
}

const never = new Promise<never>(() => {})
const bridge = (window as any).api
bridge.stats.playerGames = (_league: string, player: string) =>
  ANSWERS[player] ? Promise.resolve(ANSWERS[player]) : never

// The catalogue's names for the thirteen counts a high is kept of.
const METRICS: [string, string, string][] = [
  ['pts', 'PTS', 'Points'],
  ['reb', 'REB', 'Rebounds'],
  ['ast', 'AST', 'Assists'],
  ['stl', 'STL', 'Steals'],
  ['blk', 'BLK', 'Blocks'],
  ['fg3m', '3PM', 'Three-pointers made'],
  ['fgm', 'FGM', 'Field goals made'],
  ['ftm', 'FTM', 'Free throws made'],
  ['oreb', 'OREB', 'Offensive rebounds'],
  ['dreb', 'DREB', 'Defensive rebounds'],
  ['tov', 'TOV', 'Turnovers'],
  ['min', 'MIN', 'Minutes'],
  ['plus_minus', '+/-', 'Plus-minus']
]
const VERSION = '2026-06-18T09:12:44.000Z'
const data = {
  status: null,
  catalogue: [],
  byId: new Map(
    METRICS.map(([id, short, label]) => [id, { id, short, label, firstSeason: 1994 }])
  ),
  seasons: [2024, 2025, 2026].map((season) => ({
    season,
    firstDate: `${season - 1}-10-21`,
    lastDate: `${season}-06-18`,
    types: [{ type: 'regular', games: 1230 }],
    teams: []
  })),
  version: VERSION,
  error: null
} as never

const scope = (seasonType: string, range: unknown = { kind: 'season' }) =>
  ({ season: 2026, seasonType, range }) as never
const open = () => {}
// The two tables by season are 874 px at least with their gutter; all four pull themselves 8 px left.
const page = { width: 880, paddingLeft: 8 } as const

// A player's Highs tab: season and career highs, streaks, games over each threshold and the highs
// by season. The season on the scope bar reads in cobalt.
export const SeasonAndCareer = () => (
  <div style={page}>
    <PlayerHighs data={data} scope={scope('regular')} player={DONCIC} onOpenGame={open} />
  </div>
)

// A short career, with a date range on the scope bar: the tab says it reads whole seasons.
export const ShortCareerWithARange = () => (
  <div style={page}>
    <PlayerHighs
      data={data}
      scope={scope('regular', { kind: 'last', n: 10, of: 'appearances' })}
      player={WEMBANYAMA}
      onOpenGame={open}
    />
  </div>
)

// A season type the player has no game in.
export const NoGamesOfTheType = () => (
  <div style={page}>
    <PlayerHighs data={data} scope={scope('playoffs')} player={WEMBANYAMA} onOpenGame={open} />
  </div>
)

// A file from before the game lines were kept: the reason in place of the tables.
export const NotBuiltYet = () => (
  <div style={page}>
    <PlayerHighs data={data} scope={scope('regular')} player={NOT_BUILT} onOpenGame={open} />
  </div>
)

// Until the read answers.
export const Waiting = () => (
  <div style={page}>
    <PlayerHighs data={data} scope={scope('regular')} player={WAITING} onOpenGame={open} />
  </div>
)
