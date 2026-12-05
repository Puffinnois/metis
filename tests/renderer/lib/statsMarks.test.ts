import { describe, expect, it } from 'vitest'
import { GAME_COUNTS } from '@shared/stats/highs'
import type {
  GameCount,
  GameType,
  MetricInfo,
  StatsPlayerGame,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import {
  FIRST_GAMES,
  cardLead,
  cardMark,
  careerHighGames,
  careerHighSeason,
  leaderQuery,
  leadWords,
  leadsLeague,
  markName,
  meetsWholeSeason,
  teamGamesIn,
  wholeSeasonLines,
  wholeCareer,
  type SeasonLine,
  wholeSeason
} from '@/lib/stats/marks'
import type { StatsScope } from '@/lib/stats/scope'

const FIRST = 1994

/** A game line with the counts given, every other count 0. */
function game(
  n: number,
  counts: Partial<Record<GameCount, number | null>>,
  { season = 2020, type = 'regular' as GameType } = {}
): StatsPlayerGame {
  return {
    gameId: `g${n}`,
    date: `2020-01-${String(n).padStart(2, '0')}`,
    season,
    gameType: type,
    team: 'LAL',
    opponentId: null,
    opponent: null,
    home: true,
    won: true,
    counts: GAME_COUNTS.map((c) => (c in counts ? (counts[c] ?? null) : 0))
  }
}

/** `FIRST_GAMES` ordinary games of 10 points, then the games given. */
const career = (...after: StatsPlayerGame[]): StatsPlayerGame[] => [
  ...Array.from({ length: FIRST_GAMES }, (_, i) => game(i + 1, { pts: 10 })),
  ...after
]

describe('a career high, a game', () => {
  it('is a count strictly above every earlier game of the same season type', () => {
    const highs = careerHighGames(career(game(21, { pts: 31, reb: 4 })), FIRST)
    expect(highs.get('g21')).toEqual([
      { count: 'pts', value: 31, before: 10, of: 20 },
      // Every earlier game had 0 rebounds.
      { count: 'reb', value: 4, before: 0, of: 20 }
    ])
  })

  it('is not marked on a tie', () => {
    expect(careerHighGames(career(game(21, { pts: 10 })), FIRST).size).toBe(0)
  })

  it('is not marked within the first 20 career games', () => {
    const games = [game(1, { pts: 10 }), game(2, { pts: 40 })]
    expect(careerHighGames(games, FIRST).size).toBe(0)
    // The 21st game is the first that can be one.
    const at21 = careerHighGames(career(game(21, { pts: 11 })), FIRST)
    expect(at21.has('g21')).toBe(true)
  })

  it('keeps the regular season and the playoffs apart, and marks no other type', () => {
    const games = career(
      game(21, { pts: 30 }, { type: 'playoffs' }),
      game(22, { pts: 25 }, { type: 'playoffs' }),
      game(23, { pts: 50 }, { type: 'all-star' }),
      game(24, { pts: 20 })
    )
    const highs = careerHighGames(games, FIRST)
    // The first playoff game has no earlier playoff game to be above.
    expect(highs.has('g21')).toBe(false)
    expect(highs.has('g22')).toBe(false)
    expect(highs.has('g23')).toBe(false)
    expect(highs.get('g24')?.[0]).toMatchObject({ count: 'pts', value: 20, before: 10 })
  })

  it('does not count the All-Star game or the preseason among the first 20', () => {
    const games = [
      ...Array.from({ length: 19 }, (_, i) => game(i + 1, { pts: 10 })),
      game(20, { pts: 5 }, { type: 'preseason' }),
      game(21, { pts: 30 })
    ]
    expect(careerHighGames(games, FIRST).size).toBe(0)
  })

  it('is not marked where an earlier game of the type lacks the count', () => {
    const games = career(game(21, { blk: null }), game(22, { blk: 3 }))
    expect(careerHighGames(games, FIRST).get('g22')).toBeUndefined()
  })

  it('needs the whole career in the data: their first game after the league’s first season', () => {
    const inFirst = career(game(21, { pts: 40 })).map((g) => ({ ...g, season: FIRST }))
    expect(wholeCareer(inFirst, FIRST)).toBe(false)
    expect(careerHighGames(inFirst, FIRST).size).toBe(0)
    // The colleges' data starts in 2021-22: a player there that season gets none.
    const college = career(game(21, { pts: 40 })).map((g) => ({ ...g, season: 2022 }))
    expect(careerHighGames(college, 2022).size).toBe(0)
    expect(careerHighGames(college, 2021).size).toBe(1)
  })

  it('marks each count it is a high on: points, rebounds, assists, steals, blocks, threes', () => {
    const highs = careerHighGames(
      career(game(21, { pts: 11, reb: 1, ast: 1, stl: 1, blk: 1, fg3m: 1, fgm: 9, tov: 9 })),
      FIRST
    )
    expect(highs.get('g21')?.map((h) => h.count)).toEqual([
      'pts',
      'reb',
      'ast',
      'stl',
      'blk',
      'fg3m'
    ])
  })
})

describe('a career high, a season figure', () => {
  const line = (season: number, value: number | null, qualified = true): SeasonLine => ({
    season,
    value,
    qualified
  })

  it('is the season qualified and strictly best of their earlier qualified seasons', () => {
    const lines = [line(2020, 20), line(2021, 25), line(2022, 24), line(2023, 26)]
    expect(careerHighSeason(lines, 2023, 'higher', FIRST)).toEqual({
      value: 26,
      before: 25,
      beforeSeason: 2021,
      of: 3
    })
    expect(careerHighSeason(lines, 2022, 'higher', FIRST)).toBeNull()
  })

  it('needs one earlier qualified season, and itself qualified', () => {
    expect(careerHighSeason([line(2020, 20)], 2020, 'higher', FIRST)).toBeNull()
    expect(
      careerHighSeason([line(2020, 20, false), line(2021, 10)], 2021, 'higher', FIRST)
    ).toBeNull()
    expect(
      careerHighSeason([line(2020, 20), line(2021, 30, false)], 2021, 'higher', FIRST)
    ).toBeNull()
  })

  it('is not marked on a tie, on a figure with no better side, or where the career began before the data', () => {
    expect(careerHighSeason([line(2020, 20), line(2021, 20)], 2021, 'higher', FIRST)).toBeNull()
    expect(careerHighSeason([line(2020, 20), line(2021, 30)], 2021, 'neutral', FIRST)).toBeNull()
    expect(careerHighSeason([line(1994, 20), line(1995, 30)], 1995, 'higher', FIRST)).toBeNull()
  })

  it('reads the better side the catalogue states: lower for a figure where less is better', () => {
    expect(careerHighSeason([line(2020, 3), line(2021, 2)], 2021, 'lower', FIRST)?.before).toBe(3)
  })
})

/** A result of rows with one metric each: [id, value, qualified]. */
function result(metric: string, rows: [string, number | null, boolean][]): StatsResult {
  return {
    rows: rows.map(([id, value, qualified]) => ({
      id,
      name: id,
      team: null,
      position: null,
      group: {},
      games: 10,
      values: {
        [metric]: { value, raw: value, sample: 1, qualified, percentile: null, rank: null }
      }
    }))
  } as unknown as StatsResult
}

describe('a season still being played', () => {
  const scaled = { gamesRule: { kind: 'scaled' as const }, minimumsGames: 82 }
  const perGame = { qualifyBy: 'games', minSample: 58 }
  const line = (games: number, sample: number | null = null, qualified = true): SeasonLine => ({
    season: 2027,
    value: 30,
    qualified,
    games,
    sample
  })

  it('meets the whole season only with the games a whole season asks: 58 of 82, not 16', () => {
    expect(meetsWholeSeason(line(16), perGame, scaled, 82)).toBe(false)
    expect(meetsWholeSeason(line(58), perGame, scaled, 82)).toBe(true)
    // A 44-game season asks 31.
    expect(meetsWholeSeason(line(30), perGame, scaled, 44)).toBe(false)
    expect(meetsWholeSeason(line(31), perGame, scaled, 44)).toBe(true)
  })

  it('holds a sample against the whole season’s count, and a share against the whole schedule', () => {
    const ts = { minSample: 1500 }
    expect(meetsWholeSeason(line(40, 900), ts, scaled, 82)).toBe(false)
    expect(meetsWholeSeason(line(40, 1500), ts, scaled, 82)).toBe(true)
    const share = {
      gamesRule: { kind: 'share' as const, share: 0.75, perGame: [] },
      minimumsGames: 82
    }
    expect(meetsWholeSeason(line(23), perGame, share, 31)).toBe(false)
    expect(meetsWholeSeason(line(24), perGame, share, 31)).toBe(true)
  })

  it('waits for the season to end where the rule is another, or the line is not qualified at all', () => {
    expect(meetsWholeSeason(line(80, 900), { qualifyBy: 'fgm', minSample: 300 }, scaled, 82)).toBe(
      false
    )
    expect(meetsWholeSeason(line(80), perGame, scaled, null)).toBe(false)
    expect(meetsWholeSeason(line(80, null, false), perGame, scaled, 82)).toBe(false)
  })

  it('judges only the running season so; finished seasons keep their own qualification', () => {
    const lines = [
      { season: 2026, value: 25, qualified: true },
      { season: 2027, value: 28, qualified: true, games: 16 }
    ]
    const judged = wholeSeasonLines(lines, 2027, () => false)
    expect(judged.map((l) => l.qualified)).toEqual([true, false])
    expect(careerHighSeason(judged, 2027, 'higher', FIRST)).toBeNull()
    expect(
      careerHighSeason(
        wholeSeasonLines(lines, null, () => false),
        2027,
        'higher',
        FIRST
      )
    ).not.toBeNull()
  })

  it('counts a team’s games in a season from its games and teams', () => {
    const season = {
      season: 2026,
      types: [
        { type: 'regular', games: 1230 },
        { type: 'playoffs', games: 80 },
        { type: 'all-star', games: 1 }
      ],
      teams: Array.from({ length: 30 }, () => ({}))
    } as unknown as StatsSeason
    expect(teamGamesIn(season, 'regular')).toBe(82)
    expect(teamGamesIn(season, 'counted')).toBeCloseTo((1310 * 2) / 30)
    expect(teamGamesIn(undefined, 'regular')).toBeNull()
  })
})

describe('leads the league', () => {
  it('is the sole first among the qualified, with the second it is above', () => {
    const r = result('pts', [
      ['a', 37.2, true],
      ['b', 31.7, true],
      ['c', 40, false]
    ])
    expect(leadsLeague(r, 'a', 'pts', 'higher')).toEqual({
      value: 37.2,
      second: 31.7,
      secondId: 'b'
    })
    expect(leadsLeague(r, 'b', 'pts', 'higher')).toBeNull()
    expect(leadsLeague(r, 'c', 'pts', 'higher')).toBeNull()
  })

  it('is not marked on a tie, nor on a metric with no better side', () => {
    const tie = result('pts', [
      ['a', 30, true],
      ['b', 30, true]
    ])
    expect(leadsLeague(tie, 'a', 'pts', 'higher')).toBeNull()
    const r = result('tov', [['a', 5, true]])
    expect(leadsLeague(r, 'a', 'tov', 'neutral')).toBeNull()
  })

  it('reads the better side: the lowest leads where lower is better', () => {
    const r = result('drtg', [
      ['a', 101, true],
      ['b', 99, true]
    ])
    expect(leadsLeague(r, 'b', 'drtg', 'lower')?.second).toBe(101)
  })

  it('names the league as the app does; the colleges lead Division I', () => {
    expect(leadWords({ name: 'NBA' })).toBe('Leads the NBA')
    expect(leadWords({ name: 'NCAA Men', divisionIOnly: true })).toBe('Leads Division I')
  })

  it('is read in a whole season only, the qualified for players, every team for teams', () => {
    const scope: StatsScope = { season: 2027, seasonType: 'regular', range: { kind: 'season' } }
    const byId = new Map([['pts', { direction: 'higher' } as MetricInfo]])
    expect(wholeSeason(scope)).toBe(true)
    expect(wholeSeason({ ...scope, range: { kind: 'last', n: 5, of: 'team' } })).toBe(false)
    const q = leaderQuery('player', 'pts', scope, 'perGame', byId)
    expect(q.scope.qualifiedOnly).toBe(true)
    expect(q.sort).toEqual({ metric: 'pts', dir: 'desc' })
    expect(leaderQuery('team', 'pts', scope, 'perGame', byId).scope.qualifiedOnly).toBeUndefined()
  })
})

describe("a favourite's card", () => {
  it('has one mark: a career high in the last game before a league lead', () => {
    expect(cardMark('high', 'lead')).toBe('high')
    expect(cardMark(null, 'lead')).toBe('lead')
    expect(cardMark(null, null)).toBeNull()
  })

  it('names the first headline figure they lead on', () => {
    const byId = new Map([
      ['pts', { direction: 'higher' } as MetricInfo],
      ['reb', { direction: 'higher' } as MetricInfo]
    ])
    const pts = result('pts', [
      ['b', 30, true],
      ['a', 20, true]
    ])
    const reb = result('reb', [
      ['a', 14, true],
      ['b', 9, true]
    ])
    expect(cardLead([pts, reb], ['pts', 'reb'], 'a', byId)?.metric).toBe('reb')
    expect(cardLead([pts, reb], ['pts', 'reb'], 'c', byId)).toBeNull()
  })
})

describe('a statistic named in a card’s mark', () => {
  it('is its name where short, else its short form, so the longest wording fits', () => {
    expect(markName({ label: 'Points', short: 'PTS' }, 'pts')).toBe('points')
    expect(markName({ label: 'True shooting percentage', short: 'TS%' }, 'ts_pct')).toBe('TS%')
    expect(markName(undefined, 'pts')).toBe('pts')
  })
})
