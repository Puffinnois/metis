// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import type { SectionData } from '@/lib/stats/favouritesSection'
import { PlayerItem, StatsFavourites, TeamItem } from '@/screens/stats/StatsFavourites'
import { emptyFavourites, type Favourite } from '@shared/favourites'
import type { StatsGame } from '@shared/stats/types'

vi.mock('@/lib/api', () => ({
  api: {
    leagues: {
      onScreen: vi.fn(async () => undefined),
      downloads: vi.fn().mockResolvedValue({ decided: true, leagues: [], freeBytes: null }),
      onDownloads: vi.fn(() => () => {})
    },
    stats: {
      status: vi.fn(async () => null),
      onChanged: vi.fn(() => () => {})
    },
    pictures: {
      state: vi.fn(async () => ({ on: false, available: false })),
      onChanged: vi.fn(() => () => {})
    }
  }
}))

/** The rebuilt Favourites (T1907): cards and chips, and the game a chip still opens. */
const provider = (all = emptyFavourites()): Favourites => ({
  players: new Set(),
  teams: new Set(),
  isFavourite: () => true,
  toggle: vi.fn(),
  all,
  ready: true
})

const fav = (kind: 'player' | 'team', id: string, name: string): Favourite => ({
  league: 'nba',
  kind,
  id,
  name,
  starredAt: '2026-01-01T00:00:00Z',
  from: null
})

const game = (over: Partial<StatsGame> = {}): StatsGame => ({
  id: 'g1',
  season: 2026,
  type: 'regular',
  date: '2026-01-05',
  home: { id: '10', code: 'BOS', name: 'Boston Celtics', score: null },
  away: { id: '20', code: 'LAL', name: 'Los Angeles Lakers', score: null },
  played: false,
  hasBox: false,
  overtimes: null,
  ...over
})

const section = (games: StatsGame[]): SectionData => ({
  league: 'nba',
  status: 'ready',
  error: null,
  season: {
    season: 2026,
    firstDate: '2025-10-21',
    lastDate: '2026-04-12',
    types: [{ type: 'regular', games: 1230 }],
    teams: [
      {
        id: '10',
        code: 'BOS',
        name: 'Boston Celtics',
        conference: 'East',
        division: 'Atlantic',
        primary: '007a33',
        alternate: 'ba9653'
      }
    ]
  },
  through: '2026-01-04',
  games,
  byGame: new Map(games.map((g) => [g.id, g])),
  players: new Map(),
  teams: new Map(),
  days: ['2026-01-05'],
  known: new Set(),
  ms: null
})

const inProvider = (ui: React.ReactNode): ReturnType<typeof render> =>
  render(<FavouritesContext.Provider value={provider()}>{ui}</FavouritesContext.Provider>)

afterEach(cleanup)

describe('the Favourites page (T1907)', () => {
  it('with no favourite, says so and offers the leaderboards and the player search', async () => {
    const open = vi.fn()
    inProvider(
      <StatsFavourites league="nba" through={null} onOpenPage={open} onOpenData={vi.fn()} />
    )
    expect(await screen.findByRole('heading', { name: 'No favourites yet' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open the leaderboards' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'home' }))
    fireEvent.click(screen.getByRole('button', { name: 'Find a player' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'player' }))
  })

  it('opens the game from a player whose team’s game is not loaded yet, and the player from the name', () => {
    const open = vi.fn()
    const g = game()
    inProvider(
      <PlayerItem
        fav={fav('player', '1', 'Jayson Tatum')}
        data={{ state: { kind: 'pending', game: g, team: '10' }, lines: [], team: '10' }}
        section={section([g])}
        open={open}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Not loaded yet' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'games', game: 'g1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Jayson Tatum' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'player' }))
  })

  it('has no game to open for a player with no game that day', () => {
    inProvider(
      <PlayerItem
        fav={fav('player', '1', 'Jayson Tatum')}
        data={{ state: { kind: 'nogame', team: '10' }, lines: [], team: '10' }}
        section={section([])}
        open={vi.fn()}
      />
    )
    expect(screen.getByText('No game')).toBeTruthy()
    expect(screen.queryByTitle('Open this game')).toBeNull()
  })

  it('opens the game from a team whose game has no box score', () => {
    const open = vi.fn()
    const g = game({
      played: true,
      home: { id: '10', code: 'BOS', name: 'Boston Celtics', score: 101 }
    })
    inProvider(
      <TeamItem
        fav={fav('team', '10', 'Boston Celtics')}
        section={section([g])}
        day="2026-01-05"
        scorers={null}
        open={open}
      />
    )
    const link = screen.getByRole('button', { name: 'No box score for this game' })
    expect(link.getAttribute('title')).toBe('Open this game')
    fireEvent.click(link)
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'games', game: 'g1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Boston Celtics' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'team', team: '10' }))
  })
})
