// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { HomeFavourites, READ_MAX } from '@/components/stats/HomeFavourites'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import { forgetKept } from '@/lib/stats/kept'
import { emptyFavourites, type Favourite } from '@shared/favourites'
import type {
  MetricInfo,
  StatsGame,
  StatsPlayerGames,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import { GAME_COUNTS } from '@shared/stats/highs'

vi.mock('@/lib/api', () => ({
  api: {
    stats: {
      status: vi.fn(),
      seasons: vi.fn(),
      catalogue: vi.fn(),
      games: vi.fn(),
      query: vi.fn(),
      playerGames: vi.fn(() =>
        Promise.resolve({
          playerId: '',
          games: [],
          draftYear: null,
          start: {
            draftYear: null,
            firstSeason: null,
            experience: null,
            class: null,
            divisionI: null,
            rosteredBefore: null
          },
          gaps: [],
          reason: null
        })
      )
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
    toggle: vi.fn(() => Promise.resolve('stored' as const)),
    all,
    ready: true
  }
}

/**
 * A provider whose star really toggles, as the app's does: at once, then what the store answers. With
 * `fails`, the store refuses the change and the star goes back, as `useFavouritesState` does.
 */
function Live({
  start,
  fails = false
}: {
  start: Favourite[]
  fails?: boolean
}): React.JSX.Element {
  const [list, setList] = useState(start)
  const value = {
    ...provider(list),
    isFavourite: (kind: string, id: string) => list.some((f) => f.kind === kind && f.id === id),
    toggle: (kind: string, id: string, name: string) => {
      const before = list
      const on = !list.some((f) => f.kind === kind && f.id === id)
      setList(
        on
          ? [...list, fav(kind as 'player' | 'team', id, name)]
          : list.filter((f) => !(f.kind === kind && f.id === id))
      )
      if (fails) setTimeout(() => setList(before), 0)
      return Promise.resolve(fails ? 'failed' : 'stored')
    }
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
  forgetKept()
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
    // What was read is kept under the build time of the tables it was read from (T1909).
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'v1'
    } as never)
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

  it('says “No game in the data” where the league holds no season', async () => {
    vi.mocked(api.stats.seasons).mockResolvedValue([])
    draw([fav('player', '9', 'Long Retired')])
    const card = await screen.findByRole('article', { name: 'Long Retired' })
    expect(within(card).getByText('No game in the data')).toBeTruthy()
  })

  it('shows the cards one row holds, in the Favourites page’s order, and the rest one step away', async () => {
    widthOf(1236)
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

  it('leaves a card where it is when its star is taken away, as a board row does; nothing is read', async () => {
    widthOf(1236)
    const five = [
      fav('team', '10', 'Boston Celtics'),
      ...['1', '2', '3', '4'].map((id) => fav('player', id, `Player ${id}`))
    ]
    render(<Live start={five} />)
    await screen.findByRole('article', { name: 'Player 1' })
    const reads = vi.mocked(api.stats.games).mock.calls.length
    expect(screen.getByRole('button', { name: 'All 5 favourites →' })).toBeTruthy()
    const star = within(screen.getByRole('article', { name: 'Player 1' })).getByRole('button', {
      name: /Remove Player 1/
    })
    star.focus()
    fireEvent.click(star)
    // The same tick: the cards are all there, in place, the star empty and still focused.
    const names = screen.getAllByRole('article').map((c) => c.getAttribute('aria-label'))
    expect(names).toEqual(['Player 1', 'Player 2', 'Player 3', 'Player 4'])
    expect(star.getAttribute('aria-pressed')).toBe('false')
    expect(document.activeElement).toBe(star)
    expect(document.querySelector('[data-home-fav-placeholder]')).toBeNull()
    // The link's count follows at once.
    expect(screen.getByRole('button', { name: 'All 4 favourites →' })).toBeTruthy()
    // Pressed again, they are starred back; still nothing read.
    fireEvent.click(star)
    expect(star.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'All 5 favourites →' })).toBeTruthy()
    expect(vi.mocked(api.stats.games).mock.calls.length).toBe(reads)
  })

  it('keeps the last card too when its star is taken away; the home opened again has the empty line', async () => {
    const one = [fav('team', '10', 'Boston Celtics')]
    render(<Live start={one} />)
    const card = await screen.findByRole('article', { name: 'Boston Celtics' })
    fireEvent.click(within(card).getByRole('button', { name: /Remove Boston Celtics/ }))
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
    cleanup()
    draw([])
    expect(screen.getByText(/No NBA favourites yet/)).toBeTruthy()
  })

  it('fills the star again when the store refuses to take it away', async () => {
    render(<Live start={[fav('team', '10', 'Boston Celtics')]} fails />)
    const card = await screen.findByRole('article', { name: 'Boston Celtics' })
    const star = within(card).getByRole('button', { name: /Remove Boston Celtics/ })
    fireEvent.click(star)
    expect(star.getAttribute('aria-pressed')).toBe('false')
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(star.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
  })

  it('fits the cards again when the window is resized', async () => {
    let resized: (() => void) | null = null
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          resized = cb
        }
        observe = vi.fn()
        disconnect = vi.fn()
      }
    )
    widthOf(1236)
    draw(Array.from({ length: 12 }, (_, i) => fav('player', String(100 + i), `Player ${i}`)))
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(4)
    widthOf(1548)
    act(() => resized!())
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(5)
    widthOf(500)
    act(() => resized!())
    expect(document.querySelectorAll('[data-home-fav-placeholder]')).toHaveLength(1)
    vi.unstubAllGlobals()
  })

  it('gives one card a card’s width, not the row’s', () => {
    widthOf(1236)
    draw([fav('team', '10', 'Boston Celtics')])
    const grid = document.querySelector<HTMLElement>('[data-home-fav-cols]')!
    expect(grid.dataset.homeFavCols).toBe('4')
  })

  it('says the season over an old season’s games, and gives them no next game', async () => {
    const OLD: StatsSeason = { ...SEASON, season: 2020 }
    vi.mocked(api.stats.seasons).mockResolvedValue([SEASON, OLD])
    vi.mocked(api.stats.games).mockResolvedValue(GAMES.map((x) => ({ ...x, season: 2020 })))
    render(
      <FavouritesContext.Provider value={provider([fav('team', '10', 'Boston Celtics')])}>
        <HomeFavourites league="nba" season={2020} version="v1" onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    const card = await screen.findByRole('article', { name: 'Boston Celtics' })
    expect(screen.getByText('Last games of 2019-20')).toBeTruthy()
    expect(screen.queryByText(/data through/)).toBeNull()
    expect(card.querySelector('[data-next]')).toBeNull()
  })

  it('says a game dated on or before the data’s day is not in the data yet, never “Next”', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({ through: { date: '2025-11-06' } } as never)
    draw([fav('team', '10', 'Boston Celtics')])
    const card = await screen.findByRole('article', { name: 'Boston Celtics' })
    expect(within(card).getByText('Nov 5 vs LAL: not in the data yet')).toBeTruthy()
    expect(within(card).queryByText(/^Next:/)).toBeNull()
  })

  it('reads once on a league switch, though the screen still gives the old league’s version', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'nba-built'
    } as never)
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    const { rerender } = render(at('wnba-built'))
    await screen.findByRole('article', { name: 'Boston Celtics' })
    rerender(at('nba-built'))
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(api.stats.games).toHaveBeenCalledTimes(1)
    // A refresh of this league, a version new to the row: read again, the cards staying meanwhile.
    // The row's own status read gives the new build time, which its reads are kept under (T1909).
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'nba-refreshed'
    } as never)
    rerender(at('nba-refreshed'))
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
    await act(async () => new Promise((r) => setTimeout(r, 5)))
    expect(api.stats.games).toHaveBeenCalledTimes(2)
  })

  it('mounted again during a refresh’s read, shows the last section until the new one is in (T1909)', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'built-1'
    } as never)
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    render(at('built-1'))
    await screen.findByRole('article', { name: 'Boston Celtics' })
    cleanup()
    // The tables are built again: the store drops the league's answers, and the new read hangs.
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'built-2'
    } as never)
    vi.mocked(api.stats.games).mockImplementationOnce(
      () => new Promise<StatsGame[]>(() => undefined)
    )
    render(at('built-2'))
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
    await vi.waitFor(() => expect(api.stats.games).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
  })

  it('shows no last section for a league with no build time: its data may be gone (T1909)', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'built-1'
    } as never)
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string | null): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    render(at('built-1'))
    const read = (await screen.findByRole('article', { name: 'Boston Celtics' })).textContent
    cleanup()
    // The league's file deleted: no build time, and nothing of the old section stands in.
    vi.mocked(api.stats.status).mockResolvedValue({ through: null, builtAt: null } as never)
    vi.mocked(api.stats.seasons).mockResolvedValue([])
    render(at(null))
    const card = (): string | null | undefined =>
      screen.queryByRole('article', { name: 'Boston Celtics' })?.textContent
    expect(card()).not.toBe(read)
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(card()).not.toBe(read)
  })

  it('tries a failed read again when the data changes, while the home stays open', async () => {
    vi.mocked(api.stats.games).mockRejectedValueOnce(new Error('worker gone'))
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    const { rerender } = render(at('v1'))
    expect(await screen.findByText(/could not be read: worker gone/)).toBeTruthy()
    rerender(at('v2'))
    expect(await screen.findByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
    expect(api.stats.games).toHaveBeenCalledTimes(2)
  })

  it('reads again after a read during which the version changed twice', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'built-1'
    } as never)
    let answer: (g: StatsGame[]) => void = () => undefined
    vi.mocked(api.stats.games).mockImplementationOnce(
      () => new Promise<StatsGame[]>((r) => (answer = r))
    )
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    const { rerender } = render(at('built-1'))
    await vi.waitFor(() => expect(api.stats.games).toHaveBeenCalledTimes(1))
    // Two refreshes land while the first read is under way; a status read now gives the last.
    vi.mocked(api.stats.status).mockResolvedValue({
      through: { date: '2025-11-02' },
      builtAt: 'built-3'
    } as never)
    rerender(at('built-2'))
    rerender(at('built-3'))
    await act(async () => answer(GAMES))
    // The answer was built at built-1, older than built-3: read again, once.
    await vi.waitFor(() => expect(api.stats.games).toHaveBeenCalledTimes(2))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(api.stats.games).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('article', { name: 'Boston Celtics' })).toBeTruthy()
  })

  it('tries a read that keeps failing once per new version, then stops', async () => {
    vi.mocked(api.stats.games).mockRejectedValue(new Error('worker gone'))
    const list = [fav('team', '10', 'Boston Celtics')]
    const at = (version: string): React.JSX.Element => (
      <FavouritesContext.Provider value={provider(list)}>
        <HomeFavourites league="nba" season={2026} version={version} onOpenPage={vi.fn()} />
      </FavouritesContext.Provider>
    )
    const settle = (): Promise<void> => act(async () => new Promise((r) => setTimeout(r, 50)))
    const { rerender } = render(at('v1'))
    expect(await screen.findByText(/could not be read: worker gone/)).toBeTruthy()
    await settle()
    expect(api.stats.games).toHaveBeenCalledTimes(1)
    rerender(at('v2'))
    await settle()
    expect(api.stats.games).toHaveBeenCalledTimes(2)
    rerender(at('v3'))
    await settle()
    expect(api.stats.games).toHaveBeenCalledTimes(3)
    expect(screen.getByText(/could not be read: worker gone/)).toBeTruthy()
  })

  it('says none is in the data yet on the latest season before its first game, as its cards look ahead', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({ through: null } as never)
    draw([fav('team', '10', 'Boston Celtics')])
    const card = await screen.findByRole('article', { name: 'Boston Celtics' })
    expect(screen.getByText('Last games · none in the data yet')).toBeTruthy()
    expect(card.querySelector('[data-next]')).toBeTruthy()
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

describe('a favourite card’s mark (T1908)', () => {
  const byId = new Map<string, MetricInfo>(
    ['pts', 'reb', 'ast', 'ts_pct', 'min'].map((id) => [
      id,
      {
        id,
        label: id === 'pts' ? 'Points' : id,
        direction: 'higher',
        unit: 'number',
        decimals: 1
      } as MetricInfo
    ])
  )
  /** Twenty games of 10 points, then the card's last game, g1, of `pts`. */
  const careerTo = (pts: number): StatsPlayerGames => ({
    playerId: '1',
    draftYear: 2017,
    start: {
      draftYear: 2017,
      firstSeason: 2018,
      experience: 0,
      class: null,
      divisionI: null,
      rosteredBefore: false
    },
    gaps: [],
    reason: null,
    games: [
      ...Array.from({ length: 21 }, (_, i) => ({
        gameId: `e${i}`,
        date: `2025-10-${String(i + 1).padStart(2, '0')}`,
        season: 2026,
        gameType: 'regular' as const,
        team: 'BOS',
        opponentId: null,
        opponent: null,
        home: true,
        won: true,
        counts: GAME_COUNTS.map((c) => (c === 'pts' ? 10 : 0))
      })),
      {
        gameId: 'g1',
        date: '2025-11-01',
        season: 2026,
        gameType: 'regular' as const,
        team: 'BOS',
        opponentId: '20',
        opponent: 'LAL',
        home: true,
        won: true,
        counts: GAME_COUNTS.map((c) => (c === 'pts' ? pts : 0))
      }
    ]
  })
  const drawWith = (leadsIn: boolean): void => {
    render(
      <FavouritesContext.Provider value={provider([fav('player', '1', 'Jayson Tatum')])}>
        <HomeFavourites league="nba" season={2026} leadsIn={leadsIn} version="v1" byId={byId} />
      </FavouritesContext.Provider>
    )
  }

  it('names the statistic of a career high; a screen reader hears its proof once, with the earlier best’s date', async () => {
    vi.mocked(api.stats.playerGames).mockResolvedValue(careerTo(31))
    drawWith(true)
    const card = await screen.findByRole('article', { name: 'Jayson Tatum' })
    const chip = await within(card).findByText(/^Career high in points/)
    expect(chip.closest('[data-mark]')?.textContent).toMatch(
      /^◆Career high in points\. 31 in their last game, .*Before: 10, on Oct 21, 2025\.$/
    )
  })

  it('names a lead only where the home’s scope can carry one', async () => {
    vi.mocked(api.stats.playerGames).mockResolvedValue(careerTo(10))
    const card = vi.mocked(api.stats.query).getMockImplementation()!
    vi.mocked(api.stats.query).mockImplementation(async (l, q) =>
      // The leaders' boards: every player of the season, not the card's own.
      !q.scope.players && q.metrics.includes('min')
        ? ({
            ...result(
              [
                ['1', 30],
                ['2', 20]
              ].map(([id, v]) => ({
                id: String(id),
                name: String(id),
                team: 'BOS',
                position: 'F',
                group: {},
                games: 60,
                values: Object.fromEntries(
                  [q.metrics[0], 'min'].map((m) => [
                    m,
                    {
                      value: Number(v),
                      raw: Number(v),
                      sample: 1,
                      qualified: true,
                      percentile: null,
                      rank: null
                    }
                  ])
                )
              }))
            ),
            columns: [{ id: q.metrics[0], ownQualifier: true }]
          } as unknown as StatsResult)
        : card(l, q)
    )
    drawWith(true)
    const led = await screen.findByRole('article', { name: 'Jayson Tatum' })
    expect(
      (await within(led).findByText(/^Leads the NBA in points/)).closest('[data-mark]')
    ).toBeTruthy()
    cleanup()
    drawWith(false)
    const not = await screen.findByRole('article', { name: 'Jayson Tatum' })
    await act(async () => {})
    expect(not.querySelector('[data-mark]')).toBeNull()
  })
})
