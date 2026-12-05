import { describe, expect, it } from 'vitest'
import { GAME_COUNTS } from '@shared/stats/highs'
import type {
  GameCount,
  GameType,
  MetricInfo,
  StatsCareerStart,
  StatsPlayerGame,
  StatsResult
} from '@shared/stats/types'
import { LEAGUES } from '@shared/leagues'
import {
  FIRST_GAMES,
  cardLead,
  cardLeadsIn,
  cardMark,
  careerHighGames,
  careerHighSeason,
  leadBoard,
  leaderQuery,
  leadScope,
  leadWords,
  leadsLeague,
  markName,
  meetsWholeSeason,
  runningSeasonGames,
  wholeSeasonLines,
  wholeCareer,
  type SeasonLine,
  wholeSeason
} from '@/lib/stats/marks'
import { boardRows } from '@/lib/stats/leaderboard'
import { fmtStat } from '@/lib/stats/format'
import { sampleLabel } from '@shared/stats/samples'
import type { StatsScope } from '@/lib/stats/scope'

const NBA = LEAGUES.nba
const WNBA = LEAGUES.wnba
const NCAAM = LEAGUES.ncaam
const START = (over: Partial<StatsCareerStart> = {}): StatsCareerStart => ({
  draftYear: null,
  firstSeason: null,
  experience: null,
  class: null,
  divisionI: null,
  rosteredBefore: null,
  ...over
})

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
    const highs = careerHighGames(career(game(21, { pts: 31, reb: 4 })), true)
    expect(highs.get('g21')).toEqual([
      { count: 'pts', value: 31, before: 10, of: 20, beforeDate: '2020-01-20' },
      // Every earlier game had 0 rebounds.
      { count: 'reb', value: 4, before: 0, of: 20, beforeDate: '2020-01-20' }
    ])
  })

  it('is not marked on a tie', () => {
    expect(careerHighGames(career(game(21, { pts: 10 })), true).size).toBe(0)
  })

  it('is not marked where the gaps are unknown (a file that cannot say)', () => {
    expect(careerHighGames(career(game(21, { pts: 31 })), true, null).size).toBe(0)
  })

  it('is not marked within the first 20 career games', () => {
    const games = [game(1, { pts: 10 }), game(2, { pts: 40 })]
    expect(careerHighGames(games, true).size).toBe(0)
    // The 21st game is the first that can be one.
    const at21 = careerHighGames(career(game(21, { pts: 11 })), true)
    expect(at21.has('g21')).toBe(true)
  })

  it('keeps the regular season and the playoffs apart, and marks no other type', () => {
    const games = career(
      game(21, { pts: 30 }, { type: 'playoffs' }),
      game(22, { pts: 25 }, { type: 'playoffs' }),
      game(23, { pts: 50 }, { type: 'all-star' }),
      game(24, { pts: 20 })
    )
    const highs = careerHighGames(games, true)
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
    expect(careerHighGames(games, true).size).toBe(0)
  })

  it('is not marked where an earlier game of the type lacks the count', () => {
    const games = career(game(21, { blk: null }), game(22, { blk: 3 }))
    expect(careerHighGames(games, true).get('g22')).toBeUndefined()
  })

  it('puts the games in order itself, whatever order they come in', () => {
    const games = career(game(21, { pts: 30 }), game(22, { pts: 20 }))
    const highs = careerHighGames([...games].reverse(), true)
    expect([...highs.keys()]).toEqual(['g21'])
    expect(highs.get('g21')?.[0]).toMatchObject({ value: 30, before: 10 })
  })

  it('marks nothing of a type after a game of their team’s of that type with no box score', () => {
    const games = career(game(21, { pts: 30 }), game(23, { pts: 40 }))
    const gap = { date: '2020-01-22', season: 2020, gameType: 'regular' as GameType }
    const highs = careerHighGames(games, true, [gap])
    expect(highs.has('g21')).toBe(true)
    expect(highs.has('g23')).toBe(false)
    // A playoff game with no box score leaves the regular season's highs alone.
    const playoff = { ...gap, gameType: 'playoffs' as GameType }
    expect(careerHighGames(games, true, [playoff]).has('g23')).toBe(true)
  })

  it('marks nothing where the data does not show the career’s start', () => {
    expect(careerHighGames(career(game(21, { pts: 40 })), false).size).toBe(0)
  })

  it('marks each count it is a high on: points, rebounds, assists, steals, blocks, threes', () => {
    const highs = careerHighGames(
      career(game(21, { pts: 11, reb: 1, ast: 1, stl: 1, blk: 1, fg3m: 1, fgm: 9, tov: 9 })),
      true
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

describe('whether the data holds the whole career', () => {
  const games = (season: number): StatsPlayerGame[] => [game(1, {}, { season })]

  it('in the WNBA, always: the league began with the data', () => {
    expect(wholeCareer(games(1997), START(), WNBA)).toBe(true)
  })

  it('in the NBA, not from the first game alone: a gap season before it proves nothing', () => {
    // Michael Jordan: drafted 1984, first game here in 1994-95 after a season out.
    expect(wholeCareer(games(1995), START({ draftYear: 1984 }), NBA)).toBe(false)
    // Magic Johnson in 1995-96, under an id with no draft row and no experience published.
    expect(wholeCareer(games(1996), START(), NBA)).toBe(false)
  })

  it('in the NBA, from a draft year no earlier than 1993, or a rookie’s experience of 0', () => {
    // A 1993 draftee playing in the data's first season is whole.
    expect(wholeCareer(games(1994), START({ draftYear: 1993 }), NBA)).toBe(true)
    expect(wholeCareer(games(1994), START({ draftYear: 1992 }), NBA)).toBe(false)
    // Ben Wallace, undrafted, a rookie on the 1996-97 roster.
    expect(wholeCareer(games(1997), START({ experience: 0 }), NBA)).toBe(true)
    expect(wholeCareer(games(1997), START({ experience: 3 }), NBA)).toBe(false)
  })

  it('in the NBA, not for a player with no season row or a null experience, and no draft', () => {
    // No row in player_season_attributes: every field of the start is null.
    expect(wholeCareer(games(2005), START({ firstSeason: 2005 }), NBA)).toBe(false)
    expect(wholeCareer(games(2005), START({ firstSeason: 2005, experience: null }), NBA)).toBe(
      false
    )
  })

  it('in the colleges, only a Division I freshman whose first season here is 2022-23 or later', () => {
    const fr = { class: 'Fr.', divisionI: true, firstSeason: 2024, rosteredBefore: false }
    expect(wholeCareer(games(2024), START(fr), NCAAM)).toBe(true)
    expect(wholeCareer(games(2023), START({ ...fr, firstSeason: 2023 }), NCAAM)).toBe(true)
    // 2020-21 did not count against eligibility: a freshman of 2021-22 may have played before it.
    expect(wholeCareer(games(2022), START({ ...fr, firstSeason: 2022 }), NCAAM)).toBe(false)
    // A freshman of a team outside Division I, seen against Division I sides, then transferring in.
    expect(wholeCareer(games(2024), START({ ...fr, divisionI: false }), NCAAM)).toBe(false)
    expect(wholeCareer(games(2024), START({ ...fr, divisionI: null }), NCAAM)).toBe(false)
    // On a roster before their first game here (injured, after Division I games before the data).
    expect(wholeCareer(games(2024), START({ ...fr, rosteredBefore: true }), NCAAM)).toBe(false)
    expect(wholeCareer(games(2024), START({ ...fr, rosteredBefore: null }), NCAAM)).toBe(false)
    // A transfer arriving as a junior, or no class published.
    expect(wholeCareer(games(2024), START({ ...fr, class: 'Jr.' }), NCAAM)).toBe(false)
    expect(wholeCareer(games(2024), START({ ...fr, class: null }), NCAAM)).toBe(false)
  })

  it('never with no games', () => {
    expect(wholeCareer([], START(), WNBA)).toBe(false)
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
    expect(careerHighSeason(lines, 2023, 'higher', true)).toEqual({
      value: 26,
      before: 25,
      beforeSeason: 2021,
      of: 3
    })
    expect(careerHighSeason(lines, 2022, 'higher', true)).toBeNull()
  })

  it('needs one earlier qualified season, and itself qualified', () => {
    expect(careerHighSeason([line(2020, 20)], 2020, 'higher', true)).toBeNull()
    expect(
      careerHighSeason([line(2020, 20, false), line(2021, 10)], 2021, 'higher', true)
    ).toBeNull()
    expect(
      careerHighSeason([line(2020, 20), line(2021, 30, false)], 2021, 'higher', true)
    ).toBeNull()
  })

  it('is not marked on a tie, on a figure with no better side, or where the career began before the data', () => {
    expect(careerHighSeason([line(2020, 20), line(2021, 20)], 2021, 'higher', true)).toBeNull()
    expect(careerHighSeason([line(2020, 20), line(2021, 30)], 2021, 'neutral', true)).toBeNull()
    expect(careerHighSeason([line(1994, 20), line(1995, 30)], 1995, 'higher', false)).toBeNull()
  })

  it('is a tie where the gap does not show at the precision the figure is shown at', () => {
    const shown = (v: number): string => v.toFixed(1)
    expect(
      careerHighSeason([line(2020, 33.46), line(2021, 33.48)], 2021, 'higher', true, shown)
    ).toBeNull()
    expect(
      careerHighSeason([line(2020, 33.44), line(2021, 33.56)], 2021, 'higher', true, shown)?.before
    ).toBe(33.44)
  })

  it('compares a percentage stored 0 to 1 as the page shows it, in percent', () => {
    const pct = (v: number): string => fmtStat(v, { unit: 'pct', decimals: 1 })
    // 63.1% and 63.5%: apart as shown, where a raw toFixed(1) would read both as 0.6.
    expect(
      careerHighSeason([line(2020, 0.631), line(2021, 0.635)], 2021, 'higher', true, pct)?.before
    ).toBe(0.631)
    // 63.12% and 63.14% both show 63.1%: a tie.
    expect(
      careerHighSeason([line(2020, 0.6312), line(2021, 0.6314)], 2021, 'higher', true, pct)
    ).toBeNull()
  })

  it('reads the better side the catalogue states: lower for a figure where less is better', () => {
    expect(careerHighSeason([line(2020, 3), line(2021, 2)], 2021, 'lower', true)?.before).toBe(3)
  })
})

const cell = (value: number | null, qualified: boolean): object => ({
  value,
  raw: value,
  sample: 1,
  qualified,
  percentile: null,
  rank: null
})

/**
 * A board's answer, in the engine's order: rows of [id, value, qualified on the metric, qualified on
 * the tab's minutes], the metric marked as carrying its own minimum where `own`.
 */
function result(
  metric: string,
  rows: [string, number | null, boolean, boolean?][],
  { own = false, total = rows.length } = {}
): StatsResult {
  return {
    columns: [{ id: metric, ...(own ? { ownQualifier: true } : {}) }, { id: 'min' }],
    total,
    rows: rows.map(([id, value, qualified, minutes = true]) => ({
      id,
      name: id,
      team: null,
      position: null,
      group: {},
      games: 10,
      values: { [metric]: cell(value, qualified), min: cell(1000, minutes) }
    }))
  } as unknown as StatsResult
}

const catalogue = new Map<string, MetricInfo>(
  ['pts', 'reb', 'ast', 'ts_pct', 'fg_pct', 'drtg', 'tov', 'min'].map((id) => [
    id,
    { id, direction: id === 'drtg' ? 'lower' : id === 'tov' ? 'neutral' : 'higher' } as MetricInfo
  ])
)
const board = (metric: string): ReturnType<typeof leadBoard> =>
  leadBoard('player', metric, 'perGame', catalogue)

describe('the length a running season is judged on', () => {
  it('is the running season’s own, not the last one’s, and none in the colleges', () => {
    // The NBA's 2011-12 ran to 66 games; 2012-13 to 82.
    expect(runningSeasonGames(NBA, 2012)).toBe(66)
    expect(runningSeasonGames(NBA, 2013)).toBe(82)
    expect(runningSeasonGames(NBA, null)).toBeNull()
    expect(runningSeasonGames(NCAAM, 2026)).toBeNull()
  })
})

describe('a season still being played', () => {
  const scaled = {
    gamesRule: { kind: 'scaled' as const },
    minimumsGames: 82,
    gameMinutes: 48,
    minimumsMinutes: 48
  }
  const perGame = { qualifyBy: 'games', minSample: 58, sampleLabel: 'games' }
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
    const ts = { minSample: 1500, sampleLabel: 'field-goal attempts' }
    expect(meetsWholeSeason(line(40, 900), ts, scaled, 82)).toBe(false)
    expect(meetsWholeSeason(line(40, 1500), ts, scaled, 82)).toBe(true)
    const share = {
      ...scaled,
      gamesRule: { kind: 'share' as const, share: 0.75, perGame: [] }
    }
    expect(meetsWholeSeason(line(23), perGame, share, 31)).toBe(false)
    expect(meetsWholeSeason(line(24), perGame, share, 31)).toBe(true)
  })

  it('scales a count of minutes to the league’s game length, as the engine does', () => {
    const minutes = { minSample: 1000, sampleLabel: sampleLabel('minutes') }
    const forty = { ...scaled, gameMinutes: 40 }
    // 1,000 minutes over 82 games of 48 minutes is 833 over 40-minute games.
    expect(meetsWholeSeason(line(40, 833), minutes, forty, 82)).toBe(false)
    expect(meetsWholeSeason(line(40, 834), minutes, forty, 82)).toBe(true)
    expect(meetsWholeSeason(line(40, 834), minutes, scaled, 82)).toBe(false)
  })

  it('takes the running season’s own length: a longer season than the last asks more', () => {
    // The WNBA's 2026 season is 44 games: 31 games to qualify, not the 40-game season's 28.
    expect(meetsWholeSeason(line(29), perGame, scaled, 44)).toBe(false)
    expect(meetsWholeSeason(line(29), perGame, scaled, 40)).toBe(true)
  })

  it('waits for the season to end where the rule is another, or the line is not qualified at all', () => {
    expect(
      meetsWholeSeason(
        line(80, 900),
        { qualifyBy: 'fgm', minSample: 300, sampleLabel: '' },
        scaled,
        82
      )
    ).toBe(false)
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
    expect(careerHighSeason(judged, 2027, 'higher', true)).toBeNull()
    expect(
      careerHighSeason(
        wholeSeasonLines(lines, null, () => false),
        2027,
        'higher',
        true
      )
    ).not.toBeNull()
  })
})

describe('leads the league', () => {
  it('is the board’s first ranked row, alone, with the second it is above', () => {
    const r = result('pts', [
      ['c', 40, false, false],
      ['a', 37.2, true],
      ['b', 31.7, true]
    ])
    expect(leadsLeague(r, board('pts'), 'a', 'higher')).toEqual({
      value: 37.2,
      second: 31.7,
      secondId: 'b'
    })
    expect(leadsLeague(r, board('pts'), 'b', 'higher')).toBeNull()
    expect(leadsLeague(r, board('pts'), 'c', 'higher')).toBeNull()
  })

  it('agrees with the board for a metric without its own qualifier: the tab’s minutes hold too', () => {
    // A scorer over true shooting's own sample but under the tab's minutes is not ranked on the board.
    const r = result('ts_pct', [
      ['x', 0.7, true, false],
      ['a', 0.65, true, true],
      ['b', 0.6, true, true]
    ])
    const first = boardRows(r, board('ts_pct'), '', null, null).find((x) => x.rank === 1)?.row.id
    expect(first).toBe('a')
    expect(leadsLeague(r, board('ts_pct'), first as string, 'higher')).not.toBeNull()
    expect(leadsLeague(r, board('ts_pct'), 'x', 'higher')).toBeNull()
    // A metric with the NBA's own minimum qualifies by that alone, on the board and for the lead.
    const own = result(
      'fg_pct',
      [
        ['x', 0.7, true, false],
        ['a', 0.65, true, true]
      ],
      { own: true }
    )
    expect(boardRows(own, board('fg_pct'), '', null, null)[0].row.id).toBe('x')
    expect(leadsLeague(own, board('fg_pct'), 'x', 'higher')).not.toBeNull()
  })

  it('is not marked on a tie, a gap that does not show, or a metric with no better side', () => {
    const tie = result('pts', [
      ['a', 30, true],
      ['b', 30, true]
    ])
    expect(leadsLeague(tie, board('pts'), 'a', 'higher')).toBeNull()
    const close = result('pts', [
      ['a', 33.48, true],
      ['b', 33.46, true]
    ])
    expect(leadsLeague(close, board('pts'), 'a', 'higher', (v) => v.toFixed(1))).toBeNull()
    expect(leadsLeague(close, board('pts'), 'a', 'higher', (v) => v.toFixed(2))).not.toBeNull()
    // A percentage stored 0 to 1, as the board shows it.
    const pct = (v: number): string => fmtStat(v, { unit: 'pct', decimals: 1 })
    const pcts = (a: number, b: number): ReturnType<typeof result> =>
      result('ts_pct', [
        ['a', a, true],
        ['b', b, true]
      ])
    expect(leadsLeague(pcts(0.635, 0.631), board('ts_pct'), 'a', 'higher', pct)).not.toBeNull()
    expect(leadsLeague(pcts(0.6314, 0.6312), board('ts_pct'), 'a', 'higher', pct)).toBeNull()
    expect(leadsLeague(result('tov', [['a', 5, true]]), board('tov'), 'a', 'neutral')).toBeNull()
  })

  it('is not the only standing row of a partial answer: a second may stand past it', () => {
    const partial = result(
      'ts_pct',
      [
        ['a', 0.7, true],
        ['b', 0.9, false, false]
      ],
      { total: 900 }
    )
    expect(leadsLeague(partial, board('ts_pct'), 'a', 'higher')).toBeNull()
    const whole = result('ts_pct', [
      ['a', 0.7, true],
      ['b', 0.9, false, false]
    ])
    expect(leadsLeague(whole, board('ts_pct'), 'a', 'higher')?.second).toBeNull()
  })

  it('reads the better side: the lowest leads where lower is better', () => {
    const r = result('drtg', [
      ['b', 99, true],
      ['a', 101, true]
    ])
    expect(leadsLeague(r, board('drtg'), 'b', 'lower')?.second).toBe(101)
  })

  it('names the league as the app does; the colleges lead Division I', () => {
    expect(leadWords({ name: 'NBA' })).toBe('Leads the NBA')
    expect(leadWords({ name: 'NCAA Men', divisionIOnly: true })).toBe('Leads Division I')
  })

  it('is read in a whole season of the league’s own type only, by the board’s own query', () => {
    const scope: StatsScope = { season: 2027, seasonType: 'regular', range: { kind: 'season' } }
    expect(wholeSeason(scope)).toBe(true)
    expect(leadScope(scope, NBA)).toBe(true)
    expect(leadScope({ ...scope, range: { kind: 'last', n: 5, of: 'team' } }, NBA)).toBe(false)
    for (const seasonType of ['playoffs', 'play-in', 'cup-final', 'all-star'] as const)
      expect(leadScope({ ...scope, seasonType }, NBA)).toBe(false)
    // The colleges' own type is every counted game, never a tournament alone.
    expect(leadScope({ ...scope, seasonType: 'counted' }, NCAAM)).toBe(true)
    expect(leadScope(scope, NCAAM)).toBe(false)
    const q = leaderQuery(board('pts'), scope, catalogue)
    expect(q.sort).toEqual({ metric: 'pts', dir: 'desc' })
    expect(q.metrics).toEqual(['pts', 'min'])
  })
})

describe("a favourite's card", () => {
  it('has one mark: a career high in the last game before a league lead', () => {
    expect(cardMark('high', 'lead')).toBe('high')
    expect(cardMark(null, 'lead')).toBe('lead')
    expect(cardMark(null, null)).toBeNull()
  })

  it('names the first headline figure they lead on', () => {
    const byId = catalogue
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

  it('names a lead only where the home’s season is the season of the game it shows', () => {
    expect(cardLeadsIn(2026, 2026)).toBe(true)
    expect(cardLeadsIn(2026, 2025)).toBe(false)
    expect(cardLeadsIn(2026, null)).toBe(false)
  })
})

describe('a statistic named in a card’s mark', () => {
  it('is its name where short, else its short form, so the longest wording fits', () => {
    expect(markName({ label: 'Points', short: 'PTS' }, 'pts')).toBe('points')
    expect(markName({ label: 'True shooting percentage', short: 'TS%' }, 'ts_pct')).toBe('TS%')
    expect(markName(undefined, 'pts')).toBe('pts')
  })
})
