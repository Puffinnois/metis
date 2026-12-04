// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { HomeFavourites, READ_MAX } from '@/components/stats/HomeFavourites'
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

/** A provider whose star really removes, as the app's does: the row follows without a reload. */
function Live({ start }: { start: Favourite[] }): React.JSX.Element {
  const [list, setList] = useState(start)
  const value = {
    ...provider(list),
    isFavourite: (kind: string, id: string) => list.some((f) => f.kind === kind && f.id === id),
    toggle: (kind: string, id: string) =>
      setList((l) => l.filter((f) => !(f.kind === kind && f.id === id)))
  } as Favourites
  return (
    <FavouritesContext.Provider value={value}>
      <HomeFavourites league="nba" season={2026} version="v1" onOpenPage={vi.fn()} />
    </FavouritesContext.Provider>
  )
}

/** The row's width, as the layout would measure it. */
const widthOf = (px: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => px })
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
  // jsdom lays nothing out: its width is 0, which shows every card read.
  widthOf(0)
  vi.clearAllMocks()
  forgetKeptSections()
})

describe('the home’s row of favourites (T1912)', () => {
  it('with no favourite in the league, says how to star a team or a player and reads nothing', () => {
    draw([])
    expect(screen.getByText(/No NBA favourites yet\. Star a team or a player with/)).toBeTruthy()
    expect(api.stats.seasons).not.toHaveBeenCalled()
  })

  it('keeps each card’s room while it loads, then shows the team’s last game, record and next', async () => {
    const open = draw([fav('team', '10', 'Boston Celtics'), fav('player', '1', 'Jayson Tatum')])
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(2)
    const team = await screen.findByRole('article', { name: 'Boston Celtics' })
    expect(within(team).getByText('1-0')).toBeTruthy()
    expect(within(team).getByText('Next: Wed, Nov 5 vs LAL')).toBeTruthy()
    // The result says its day: each favourite's last game is on a day of its own.
    const result = within(team).getByTitle(/^Open this game/)
    expect(result.textContent).toBe('Nov 1 ·W110–100 vs LAL')
    // Each control is one Tab stop, a native button with the app's focus ring.
    for (const b of within(team).getAllByRole('button')) {
      expect(b.tagName).toBe('BUTTON')
      expect(b.getAttribute('tabindex')).toBeNull()
      expect(b.className).toMatch(/focus-visible:shadow/)
    }
    fireEvent.click(result)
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

  it('shows the cards one row holds, in the Favourites page’s order, and the rest one step away', async () => {
    widthOf(1036)
    const twelve = Array.from({ length: 12 }, (_, i) =>
      i < 2
        ? fav('team', String(10 + i * 10), i ? 'Los Angeles Lakers' : 'Boston Celtics')
        : fav('player', String(100 + i), `Player ${i}`)
    )
    const open = draw(twelve)
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(4)
    const cards = await screen.findAllByRole('article')
    // Players first, as the Favourites page lists them: the two teams do not fit in four.
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Player 2',
      'Player 3',
      'Player 4',
      'Player 5'
    ])
    fireEvent.click(screen.getByRole('button', { name: 'All 12 favourites →' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ screen: 'favourites' }))
    // A row reads at most READ_MAX favourites, whatever the width.
    expect(READ_MAX).toBeGreaterThanOrEqual(cards.length)
  })

  it('lets the card’s star remove the favourite, the row following; the last leaves the empty line', async () => {
    render(
      <Live start={[fav('team', '10', 'Boston Celtics'), fav('player', '1', 'Jayson Tatum')]} />
    )
    const player = await screen.findByRole('article', { name: 'Jayson Tatum' })
    fireEvent.click(within(player).getByRole('button', { name: /Remove Jayson Tatum/ }))
    expect(screen.queryByRole('article', { name: 'Jayson Tatum' })).toBeNull()
    const team = await screen.findByRole('article', { name: 'Boston Celtics' })
    fireEvent.click(within(team).getByRole('button', { name: /Remove Boston Celtics/ }))
    expect(screen.queryByRole('article')).toBeNull()
    expect(screen.getByText(/No NBA favourites yet/)).toBeTruthy()
  })

  it('says what failed when the favourites cannot be read', async () => {
    vi.mocked(api.stats.games).mockRejectedValue(new Error('worker gone'))
    draw([fav('team', '10', 'Boston Celtics')])
    expect(await screen.findByText(/Your favourites could not be read: worker gone/)).toBeTruthy()
    // One plain line, no empty band of cards or placeholders.
    expect(screen.queryByRole('article')).toBeNull()
    expect(document.querySelector('[data-home-fav-placeholder]')).toBeNull()
  })
})
