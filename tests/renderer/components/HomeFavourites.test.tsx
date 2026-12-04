// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { HomeFavourites, ROW_MAX } from '@/components/stats/HomeFavourites'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import { forgetKeptSections } from '@/lib/stats/favouritesSection'
import { emptyFavourites, type Favourite } from '@shared/favourites'
import type { StatsGame, StatsResult, StatsSeason } from '@shared/stats/types'

vi.mock('@/lib/api', () => ({
  api: {
    stats: {
      status: vi.fn(),
      seasons: vi.fn(),
      catalogue: vi.fn(),
      games: vi.fn(),
      query: vi.fn()
    },
    pictures: {
      state: vi.fn(async () => ({ on: false, available: false })),
      onChanged: vi.fn(() => () => {})
    }
  }
}))

const SEASON: StatsSeason = {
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
    },
    {
      id: '20',
      code: 'LAL',
      name: 'Los Angeles Lakers',
      conference: 'West',
      division: 'Pacific',
      primary: '552583',
      alternate: 'fdb927'
    }
  ]
}

const g = (id: string, date: string, score: [number, number] | null): StatsGame => ({
  id,
  season: 2026,
  type: 'regular',
  date,
  home: { id: '10', code: 'BOS', name: 'Boston Celtics', score: score ? score[0] : null },
  away: { id: '20', code: 'LAL', name: 'Los Angeles Lakers', score: score ? score[1] : null },
  played: score !== null,
  hasBox: score !== null,
  overtimes: score ? 0 : null
})

const GAMES = [g('g1', '2025-11-01', [110, 100]), g('g2', '2025-11-05', null)]

const result = (rows: StatsResult['rows']): StatsResult => ({
  grain: 'game',
  columns: [],
  rows,
  total: rows.length,
  notes: [],
  ms: 1
})

const fav = (kind: 'player' | 'team', id: string, name: string): Favourite => ({
  league: 'nba',
  kind,
  id,
  name,
  starredAt: '2026-01-01T00:00:00Z',
  from: null
})

const provider = (list: Favourite[]): Favourites => {
  const all = emptyFavourites()
  all.nba = list
  return {
    players: new Set(list.filter((f) => f.kind === 'player').map((f) => f.id)),
    teams: new Set(list.filter((f) => f.kind === 'team').map((f) => f.id)),
    isFavourite: () => true,
    toggle: vi.fn(),
    all,
    ready: true
  }
}

const draw = (list: Favourite[], open = vi.fn()): ReturnType<typeof vi.fn> => {
  render(
    <FavouritesContext.Provider value={provider(list)}>
      <HomeFavourites league="nba" season={2026} version="v1" onOpenPage={open} />
    </FavouritesContext.Provider>
  )
  return open
}

beforeEach(() => {
  vi.mocked(api.stats.status).mockResolvedValue({ through: { date: '2025-11-02' } } as never)
  vi.mocked(api.stats.seasons).mockResolvedValue([SEASON])
  vi.mocked(api.stats.catalogue).mockResolvedValue([])
  vi.mocked(api.stats.games).mockResolvedValue(GAMES)
  vi.mocked(api.stats.query).mockImplementation(async (_l, q) =>
    q.entity === 'player'
      ? result([
          {
            id: '1',
            name: 'Jayson Tatum',
            team: 'BOS',
            position: 'F',
            group: { game: 'g1' },
            games: 1,
            values: {
              pts: { value: 31, raw: 31, sample: 1, qualified: true, percentile: null, rank: null },
              reb: { value: 8, raw: 8, sample: 1, qualified: true, percentile: null, rank: null },
              ast: { value: 5, raw: 5, sample: 1, qualified: true, percentile: null, rank: null }
            }
          }
        ])
      : result([])
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  forgetKeptSections()
})

describe('the home’s row of favourites (T1912)', () => {
  it('with no favourite in the league, says how to star a team and reads nothing', () => {
    draw([])
    expect(screen.getByText(/No NBA favourites yet\. Star a team with/)).toBeTruthy()
    expect(api.stats.seasons).not.toHaveBeenCalled()
  })

  it('keeps each card’s room while it loads, then shows the team’s last game, record and next', async () => {
    const open = draw([fav('team', '10', 'Boston Celtics'), fav('player', '1', 'Jayson Tatum')])
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(2)
    const team = await screen.findByRole('article', { name: 'Boston Celtics' })
    expect(within(team).getByText('1-0')).toBeTruthy()
    expect(within(team).getByText('Next: Wed, Nov 5 vs LAL')).toBeTruthy()
    fireEvent.click(within(team).getByTitle(/^Open this game/))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'games', game: 'g1' }))
    fireEvent.click(within(team).getByRole('button', { name: 'Boston Celtics' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'team', team: '10' }))
    const player = screen.getByRole('article', { name: 'Jayson Tatum' })
    expect(within(player).getByText('31 PTS · 8 REB · 5 AST')).toBeTruthy()
    fireEvent.click(within(player).getByRole('button', { name: 'Jayson Tatum' }))
    expect(open).toHaveBeenLastCalledWith(
      expect.objectContaining({ screen: 'player', player: { id: '1', position: null } })
    )
    expect(screen.getByText('Last games · data through Nov 2, 2025')).toBeTruthy()
  })

  it('shows what it read at once when the home opens again, and reads nothing', async () => {
    const list = [fav('team', '10', 'Boston Celtics')]
    draw(list)
    await screen.findByRole('article', { name: 'Boston Celtics' })
    const reads = vi.mocked(api.stats.games).mock.calls.length
    cleanup()
    draw(list)
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
    expect(document.querySelector('[data-home-fav-placeholder]')).toBeNull()
    expect(vi.mocked(api.stats.games).mock.calls.length).toBe(reads)
  })

  it('says plainly when a favourite has no game in the season', async () => {
    draw([fav('player', '9', 'Long Retired')])
    const card = await screen.findByRole('article', { name: 'Long Retired' })
    expect(within(card).getByText('No game in 2025-26')).toBeTruthy()
  })

  it('shows at most the row’s cards, and the rest one step away', async () => {
    const many = Array.from({ length: ROW_MAX + 3 }, (_, i) =>
      fav('player', String(100 + i), `Player ${i}`)
    )
    const open = draw(many)
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(ROW_MAX)
    fireEvent.click(screen.getByRole('button', { name: `All ${ROW_MAX + 3} favourites →` }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'favourites' }))
  })

  it('says what failed when the favourites cannot be read', async () => {
    vi.mocked(api.stats.games).mockRejectedValue(new Error('worker gone'))
    draw([fav('team', '10', 'Boston Celtics')])
    expect(await screen.findByText(/Your favourites could not be read: worker gone/)).toBeTruthy()
  })
})
