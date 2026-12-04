import { describe, expect, it } from 'vitest'
import {
  cardsThatFit,
  lastTeamGame,
  lineWords,
  monthDay,
  nextTeamGame,
  playerCard,
  rowOrder,
  shortDay,
  teamCard
} from '@/lib/stats/homeFavourites'
import type { GameLine } from '@/lib/stats/favouritesPage'
import type { Favourite } from '@shared/favourites'
import type { StatsGame } from '@shared/stats/types'

const BOS = { id: '10', code: 'BOS', name: 'Boston Celtics' }
const LAL = { id: '20', code: 'LAL', name: 'Los Angeles Lakers' }
const MIN = { id: '30', code: 'MIN', name: 'Minnesota Timberwolves' }

const game = (
  id: string,
  date: string,
  home: typeof BOS,
  away: typeof BOS,
  score: [number, number] | null,
  over: Partial<StatsGame> = {}
): StatsGame => ({
  id,
  season: 2026,
  type: 'regular',
  date,
  home: { ...home, score: score ? score[0] : null },
  away: { ...away, score: score ? score[1] : null },
  played: score !== null,
  hasBox: score !== null,
  overtimes: score ? 0 : null,
  ...over
})

const GAMES: StatsGame[] = [
  game('g1', '2025-11-01', BOS, LAL, [110, 100]),
  game('g2', '2025-11-03', LAL, BOS, [99, 104]),
  game('pre', '2025-10-05', BOS, MIN, [90, 80], { type: 'preseason' }),
  game('g3', '2025-11-05', MIN, BOS, [120, 101]),
  game('g4', '2025-11-07', BOS, MIN, null),
  game('g5', '2025-11-09', LAL, BOS, null)
]

const line = (g: string, date: string, values: Record<string, number | null>): GameLine => ({
  game: g,
  date,
  type: 'regular',
  team: '10',
  values,
  out: null
})

describe('the home’s row of favourites (T1912)', () => {
  it('writes a game’s day short, from the calendar date', () => {
    expect(shortDay('2025-12-05')).toBe('Fri, Dec 5')
    expect(shortDay('2026-03-01')).toBe('Sun, Mar 1')
    expect(monthDay('2025-12-01')).toBe('Dec 1')
  })

  it('fits the cards one row holds, never a second row', () => {
    // Cards of at least 300 with gaps of 12: four need 1236.
    expect(cardsThatFit(1236, 12)).toBe(4)
    expect(cardsThatFit(1235, 12)).toBe(3)
    expect(cardsThatFit(1548, 12)).toBe(5)
    expect(cardsThatFit(1548, 2)).toBe(2)
    expect(cardsThatFit(200, 12)).toBe(1)
    // Before the width is measured (the first render), every card read.
    expect(cardsThatFit(0, 12)).toBe(12)
  })

  it('orders the row as the Favourites page does: players, then teams, each as starred', () => {
    const f = (kind: 'player' | 'team', id: string, at: string): Favourite => ({
      league: 'nba',
      kind,
      id,
      name: id,
      starredAt: at,
      from: null
    })
    const order = rowOrder([
      f('team', 'T1', '2026-01-01'),
      f('player', 'P2', '2026-01-03'),
      f('player', 'P1', '2026-01-02'),
      f('team', 'T0', '2025-12-01')
    ]).map((x) => x.id)
    expect(order).toEqual(['P1', 'P2', 'T0', 'T1'])
  })

  it('takes a team’s last game played and its next on the schedule, counted games only', () => {
    expect(lastTeamGame('10', GAMES, '2025-11-06')?.id).toBe('g3')
    // The data's date bounds the last game: one played after it is not in the data yet.
    expect(lastTeamGame('10', GAMES, '2025-11-04')?.id).toBe('g2')
    expect(nextTeamGame('10', GAMES, '2025-11-05')?.id).toBe('g4')
    expect(lastTeamGame('99', GAMES, null)).toBeNull()
    expect(lastTeamGame(null, GAMES, null)).toBeNull()
  })

  it('gives a team its last result, record after it and next game', () => {
    expect(teamCard('10', GAMES, '2025-11-06')).toMatchObject({
      lastWords: 'L 101–120 @ MIN',
      record: '2-1',
      nextWords: 'Fri, Nov 7 vs MIN'
    })
  })

  it('never gives a next game dated on or before the data’s day: that one is not in the data yet', () => {
    // The data runs to Nov 8: the game of Nov 7 has no result, a day behind or postponed.
    const c = teamCard('10', GAMES, '2025-11-08')
    expect(c.lastWords).toBe('L 101–120 @ MIN')
    expect(c.pending?.id).toBe('g4')
    expect(c.pendingWords).toBe('Nov 7 vs MIN')
    expect(c.next?.id).toBe('g5')
    // The data's own day counts as gone too.
    expect(teamCard('10', GAMES, '2025-11-07').pending?.id).toBe('g4')
    expect(teamCard('10', GAMES, '2025-11-06').pending).toBeNull()
  })

  it('gives a season that is not the latest held no next game and nothing pending', () => {
    const c = teamCard('10', GAMES, '2025-11-06', false)
    expect(c.lastWords).toBe('L 101–120 @ MIN')
    expect(c.next).toBeNull()
    expect(c.pending).toBeNull()
  })

  it('says a team has no next game where the schedule holds none: the off-season', () => {
    const played = GAMES.filter((g) => g.played)
    const c = teamCard('10', played, '2025-11-06')
    expect(c.lastWords).toBe('L 101–120 @ MIN')
    expect(c.next).toBeNull()
    expect(c.nextWords).toBeNull()
  })

  it('has no last game for a team without one in the season, and says nothing made up', () => {
    const c = teamCard('99', GAMES, '2025-11-06')
    expect(c).toMatchObject({ last: null, lastWords: null, record: null, next: null })
  })

  it('writes a player’s line from the counts it holds', () => {
    expect(lineWords({ pts: 31, reb: 8, ast: 5, stl: 1 })).toBe('31 PTS · 8 REB · 5 AST')
    expect(lineWords({ pts: 0, reb: null, ast: 2 })).toBe('0 PTS · 2 AST')
    expect(lineWords({})).toBe('No figures in the box score')
  })

  it('takes a player’s line in their team’s last game', () => {
    const lines = [
      line('g1', '2025-11-01', { pts: 20, reb: 5, ast: 3 }),
      line('g3', '2025-11-05', { pts: 31, reb: 8, ast: 5 })
    ]
    const c = playerCard(lines, GAMES, '2025-11-06')
    expect(c).toMatchObject({ kind: 'played', line: '31 PTS · 8 REB · 5 AST', team: '10' })
    expect(c.kind === 'played' && c.game.id).toBe('g3')
  })

  it('says a player did not play their team’s last game, with the listed reason', () => {
    const lines = [
      line('g1', '2025-11-01', { pts: 20, reb: 5, ast: 3 }),
      { ...line('g3', '2025-11-05', { games_out_injury: 1 }), out: 'injury' as const }
    ]
    const c = playerCard(lines, GAMES, '2025-11-06')
    expect(c).toMatchObject({ kind: 'dnp', reason: 'Listed Out: injury or illness' })
  })

  it('shows the team’s newest game even before its box score, never an older line as the latest', () => {
    const noBox = GAMES.map((g) => (g.id === 'g3' ? { ...g, hasBox: false } : g))
    const lines = [line('g2', '2025-11-03', { pts: 20, reb: 4, ast: 9 })]
    const c = playerCard(lines, noBox, '2025-11-06')
    // The same game the team's card shows: its result, and no line until the box score is in.
    expect(c.kind).toBe('nobox')
    expect(c.kind === 'nobox' && c.game.id).toBe(teamCard('10', noBox, '2025-11-06').last?.id)
  })

  it('says no box score, never a blank line, when none of the team’s games has one', () => {
    const noBox = GAMES.map((g) => ({ ...g, hasBox: false }))
    const c = playerCard([line('g1', '2025-11-01', { pts: 20 })], noBox, '2025-11-06')
    expect(c.kind).toBe('nobox')
  })

  it('never takes an All-Star Game as the last game, even one after the last real game', () => {
    // The source files some All-Star Games as regular season; the game table gives them their own type.
    const EAST = { id: '901', code: 'EST', name: 'Team East' }
    const WEST = { id: '902', code: 'WST', name: 'Team West' }
    const withStar = [
      ...GAMES.filter((g) => g.played),
      game('asg', '2025-11-06', EAST, WEST, [150, 140], { type: 'all-star' })
    ]
    const lines: GameLine[] = [
      line('g3', '2025-11-05', { pts: 31, reb: 8, ast: 5 }),
      { ...line('asg', '2025-11-06', { pts: 40, reb: 2, ast: 1 }), type: 'all-star', team: '901' }
    ]
    const c = playerCard(lines, withStar, '2025-11-07')
    expect(c).toMatchObject({ kind: 'played', line: '31 PTS · 8 REB · 5 AST', team: '10' })
    expect(c.kind === 'played' && c.game.id).toBe('g3')
    expect(lastTeamGame('901', withStar, '2025-11-07')).toBeNull()
  })

  it('takes a playoff game as the last when it is the latest that counts, and its record in it', () => {
    const playoffs = [
      ...GAMES.filter((g) => g.played),
      game('po1', '2025-11-06', BOS, MIN, [100, 90], { type: 'playoffs' })
    ]
    const c = teamCard('10', playoffs, '2025-11-07')
    expect(c.last?.id).toBe('po1')
    expect(c.last?.type).toBe('playoffs')
    expect(c.record).toBe('1-0')
  })

  it('shows a traded player’s last game with their new team, the team on the badge the same', () => {
    const lines: GameLine[] = [
      { ...line('g1', '2025-11-01', { pts: 20, reb: 5, ast: 3 }), team: '20' },
      line('g3', '2025-11-05', { pts: 12, reb: 2, ast: 1 })
    ]
    const c = playerCard(lines, GAMES, '2025-11-06')
    expect(c).toMatchObject({ kind: 'played', team: '10', line: '12 PTS · 2 REB · 1 AST' })
  })

  it('says no box score yet, never “did not play”, where only their team’s box score is missing', () => {
    const oneSide = GAMES.map((g) =>
      g.id === 'g3'
        ? { ...g, home: { ...g.home, hasBox: true }, away: { ...g.away, hasBox: false } }
        : g
    )
    // Boston is the away side of g3; its box score is not in, Minnesota's is.
    const c = playerCard([line('g1', '2025-11-01', { pts: 20 })], oneSide, '2025-11-06')
    expect(c.kind).toBe('nobox')
    expect(c.kind === 'nobox' && c.game.id).toBe('g3')
  })

  it('has nothing to show for a player with no game in the season', () => {
    expect(playerCard([], GAMES, '2025-11-06')).toEqual({ kind: 'none' })
  })
})
