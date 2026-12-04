import { describe, expect, it } from 'vitest'
import {
  lastTeamGame,
  lineWords,
  nextTeamGame,
  playerCard,
  shortDay,
  teamCard
} from '@/lib/stats/homeFavourites'
import type { GameLine } from '@/lib/stats/favouritesPage'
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

  it('gives the last line the data holds when the team’s newest game has no box score yet', () => {
    const noBox = GAMES.map((g) => (g.id === 'g3' ? { ...g, hasBox: false } : g))
    const lines = [line('g2', '2025-11-03', { pts: 20, reb: 4, ast: 9 })]
    const c = playerCard(lines, noBox, '2025-11-06')
    expect(c).toMatchObject({ kind: 'played', line: '20 PTS · 4 REB · 9 AST' })
    expect(c.kind === 'played' && c.game.id).toBe('g2')
  })

  it('says no box score, never a blank line, when none of the team’s games has one', () => {
    const noBox = GAMES.map((g) => ({ ...g, hasBox: false }))
    const c = playerCard([line('g1', '2025-11-01', { pts: 20 })], noBox, '2025-11-06')
    expect(c.kind).toBe('nobox')
  })

  it('has nothing to show for a player with no game in the season', () => {
    expect(playerCard([], GAMES, '2025-11-06')).toEqual({ kind: 'none' })
  })
})
