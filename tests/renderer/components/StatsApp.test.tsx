// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { StatsApp } from '@/screens/stats/StatsApp'
import { setLeague, TURN_ON, useLeague } from '@/lib/stats/league'
import { LEAGUES } from '@shared/leagues'
import type { LeagueDownload, LeagueDownloads, StatsSeason } from '@shared/stats/types'
import { createSessionStore, SessionContext, type SessionStore } from '@/lib/stats/session'
import { sessionFromPlace, type KeptPlace } from '@/lib/places'
import type { FocusApplier, StatsFocus } from '@/screens/stats/StatsApp'
import type { NavLocation } from '@/lib/navHistory'
import { useState } from 'react'

vi.mock('@/lib/api', () => ({
  api: {
    // An existing profile: the first run's question has its answer.
    leagues: {
      onScreen: vi.fn(async () => undefined),
      downloads: vi.fn().mockResolvedValue({ decided: true, leagues: [], freeBytes: null })
    },
    stats: { status: vi.fn(), data: vi.fn(), onChanged: vi.fn(() => () => {}) },
    dev: { mode: vi.fn().mockResolvedValue(false), onModeChanged: vi.fn(() => () => {}) },
    places: {
      initial: vi.fn(() => ({})),
      keep: vi.fn(async () => undefined),
      keepNow: vi.fn(() => true)
    }
  }
}))

const EMPTY = {
  available: true,
  through: null,
  updatedAt: null,
  builtAt: null,
  busy: false,
  progress: null,
  paused: false,
  noRoom: null
}

function renderApp(onLocation = vi.fn()): void {
  render(
    <StatsApp
      update={{ status: 'idle' }}
      version="0.1.0"
      onOpenUpdate={() => {}}
      onToggleTheme={() => {}}
      onLocation={onLocation}
    />
  )
}

afterEach(() => {
  cleanup()
  setLeague('nba')
  localStorage.clear()
})

describe('the shell', () => {
  it('opens on Leaderboards, says the database is empty, and has no fantasy link', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    renderApp()
    expect(await screen.findByText('No stats yet')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Leaderboards' })).toBeTruthy()
    expect(screen.getByText('Metis')).toBeTruthy()
    expect(screen.queryByText(/fantasy/i)).toBeNull()
    const nav = within(screen.getByRole('navigation'))
    for (const name of ['Leaderboards', 'Players', 'Teams', 'Explore', 'Games', 'Glossary']) {
      expect(nav.getByRole('button', { name })).toBeTruthy()
    }
  })

  it('moves between screens and reports each page for Back', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const onLocation = vi.fn()
    renderApp(onLocation)
    fireEvent.click(screen.getByRole('button', { name: 'Games' }))
    expect(screen.getByRole('heading', { name: 'Games' })).toBeTruthy()
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        // The page; its scope goes with it, for Back after a move to another season (T1304.5).
        expect.objectContaining({
          league: 'nba',
          screen: 'games',
          team: null,
          player: null
        })
      )
    )
  })

  it('opens the Data panel from the status line', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    vi.mocked(api.stats.data).mockResolvedValue({ families: [], databaseBytes: 0, freeBytes: null })
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'No stats yet' }))
    expect(await screen.findByRole('heading', { name: 'Data' })).toBeTruthy()
  })

  it('reads the status again as a load progresses', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    renderApp()
    await screen.findByText('No stats yet')
    expect(screen.getByText(/NBA data has not been loaded/)).toBeTruthy()
    vi.mocked(api.stats.status).mockResolvedValue({
      ...EMPTY,
      busy: true,
      progress: { done: 3, total: 3107 }
    })
    // Every listener hears it: the shell's status read and the read-ahead's refresh gate (T1909).
    const changed = (league: 'nba'): void =>
      vi.mocked(api.stats.onChanged).mock.calls.forEach(([listen]) => listen(league))
    changed('nba')
    expect(await screen.findByText('Loading the stats · 3 of 3,107 files')).toBeTruthy()
    expect(screen.getByText(/^NBA data is loading\./)).toBeTruthy()
  })

  const through = { season: 2027, date: '2026-11-04' }
  it.each([
    ['loading, before any box score', { busy: true }, /^NBA data is loading\./],
    ['loading, with box scores in', { busy: true, through }, /^NBA data is loading\./],
    ['paused', { paused: true }, /^Loading is paused\./],
    ['paused, with box scores in', { paused: true, through }, /^Loading is paused\./],
    // Files loaded with no table built: no date, which is the tables' last game, only the load's time.
    [
      'stopped with no tables',
      { updatedAt: '2026-11-05T10:00:00Z' },
      /^The tables are not built yet\./
    ],
    [
      'out of disk space',
      { noRoom: { neededBytes: 1, freeBytes: 0 } },
      /^Not enough disk space to load/
    ]
  ])('says what is happening when %s', async (_, status, note) => {
    vi.mocked(api.stats.status).mockResolvedValue({ ...EMPTY, ...status })
    renderApp()
    expect(await screen.findByText(note)).toBeTruthy()
    expect(screen.queryByText(/still being built/)).toBeNull()
  })

  it('says so when the stats database is off', async () => {
    vi.mocked(api.stats.status).mockResolvedValue({ ...EMPTY, available: false })
    renderApp()
    expect(await screen.findByText(/could not be opened/)).toBeTruthy()
  })

  it('shows the error when the status cannot be read', async () => {
    vi.mocked(api.stats.status).mockRejectedValue(new Error('worker gone'))
    renderApp()
    expect(await screen.findByText('worker gone')).toBeTruthy()
  })
})

describe('the league menu', () => {
  const NO_WNBA = LEAGUES.wnba.noData
  const NOT_BUILT = LEAGUES.wnba.notBuilt
  const download = (league: 'nba' | 'wnba', hasData: boolean): LeagueDownload => ({
    league,
    on: hasData,
    hasFile: hasData,
    fileBytes: hasData ? 1 : 0,
    hasData,
    roomNeeded: 0
  })
  const downloads = (wnba: boolean): LeagueDownloads => ({
    decided: true,
    leagues: [download('nba', true), download('wnba', wnba)],
    freeBytes: null
  })

  // As App builds it: the shell again for each league, the sessions kept above it.
  function Shell({ onLocation }: { onLocation: (l: unknown) => void }): React.JSX.Element {
    const league = useLeague()
    const [store] = useState(createSessionStore)
    return (
      <SessionContext.Provider value={store}>
        <StatsApp
          key={league.id}
          update={{ status: 'idle' }}
          version="1.0.0"
          onOpenUpdate={() => {}}
          onToggleTheme={() => {}}
          onLocation={onLocation}
        />
      </SessionContext.Provider>
    )
  }

  function pick(name: RegExp): void {
    fireEvent.keyDown(screen.getByRole('button', { name: /^League: / }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitemradio', { name }))
  }

  afterEach(() => {
    vi.mocked(api.leagues.downloads).mockResolvedValue({
      decided: true,
      leagues: [],
      freeBytes: null
    })
  })

  it('lists every league by name with its real state, and switches, keeping the screen', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(downloads(false))
    vi.mocked(api.stats.status).mockImplementation((league) =>
      Promise.resolve(
        league === 'wnba' ? { ...EMPTY, available: false, noData: NO_WNBA } : { ...EMPTY }
      )
    )
    const onLocation = vi.fn()
    render(<Shell onLocation={onLocation} />)
    expect(await screen.findByText('No stats yet')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Games' }))

    fireEvent.keyDown(screen.getByRole('button', { name: 'League: NBA' }), { key: 'Enter' })
    const nba = screen.getByRole('menuitemradio', { name: /^NBA/ })
    const wnba = screen.getByRole('menuitemradio', { name: /^WNBA/ })
    expect(nba.getAttribute('aria-checked')).toBe('true')
    // The NBA is on with nothing built yet (its status has no build): it says so (T1304.5).
    expect(nba.textContent).toMatch(/No tables yet$/)
    expect(wnba.textContent).toMatch(/No stats yet$/)
    fireEvent.click(wnba)

    // The WNBA's Games, off: its reason, no error, and the way to turn it on.
    expect(await screen.findByText(NO_WNBA)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Games' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'No WNBA stats yet' })).toBeTruthy()
    expect(screen.queryByText(/could not be opened/)).toBeNull()
    expect(screen.getByRole('button', { name: 'League: WNBA' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: TURN_ON.label })).toBeTruthy()
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        // The page; its scope goes with it, for Back after a move to another season (T1304.5).
        expect.objectContaining({
          league: 'wnba',
          screen: 'games',
          team: null,
          player: null
        })
      )
    )
    expect(localStorage.getItem('metis.league')).toBe('wnba')

    // And back: the NBA's Games.
    pick(/^NBA/)
    expect(await screen.findByText('No stats yet')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Games' })).toBeTruthy()
  })

  it('opens the Data panel from a league that is off, where it is turned on', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(downloads(false))
    vi.mocked(api.stats.status).mockResolvedValue({ ...EMPTY, available: false, noData: NO_WNBA })
    setLeague('wnba')
    render(<Shell onLocation={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: TURN_ON.label }))
    expect(await screen.findByRole('heading', { name: 'Data' })).toBeTruthy()
    expect(screen.queryByText(NO_WNBA)).toBeNull()
  })

  it('reads a loaded league with no tables yet as such, on screen, in the menu and the status line', async () => {
    // The WNBA's entry listing its identity alone, as before T1301.6: no league in the registry lacks
    // its game tables any more, so the state is shown on a variant of its entry.
    const wnba = LEAGUES.wnba as { builds: (typeof LEAGUES.wnba)['builds'] }
    const built = wnba.builds
    wnba.builds = ['identity']
    onTestFinished(() => {
      wnba.builds = built
    })
    vi.mocked(api.leagues.downloads).mockResolvedValue(downloads(true))
    vi.mocked(api.stats.status).mockResolvedValue({ ...EMPTY, noData: NOT_BUILT })
    setLeague('wnba')
    render(<Shell onLocation={() => {}} />)
    expect(await screen.findByText(NOT_BUILT)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'WNBA files loaded · no tables yet' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: TURN_ON.label })).toBeNull()
    expect(screen.queryByText(/could not be opened/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Standings' }))
    expect(screen.getByRole('heading', { name: 'Standings' })).toBeTruthy()
    expect(screen.getByText(NOT_BUILT)).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('button', { name: 'League: WNBA' }), { key: 'Enter' })
    expect(screen.getByRole('menuitemradio', { name: /^WNBA/ }).textContent).toMatch(
      /No tables yet$/
    )
  })
})

describe('going back to a page as it was left (T1914)', () => {
  const S = { season: 2016, seasonType: 'regular', range: { kind: 'season' } } as const
  const at = (location: Partial<NavLocation>, nonce: number): StatsFocus => ({
    location: { league: 'nba', screen: 'home', team: null, player: null, ...location },
    nonce
  })
  function FocusedApp({
    focus,
    onLocation,
    store
  }: {
    focus: StatsFocus | null
    onLocation: (l: NavLocation, replace?: boolean) => void
    store?: SessionStore
  }): React.JSX.Element {
    const app = (
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
        focus={focus}
        onLocation={onLocation}
      />
    )
    return store ? <SessionContext.Provider value={store}>{app}</SessionContext.Provider> : app
  }

  it('restores the scope, the tab and the board of a page of the history', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const onLocation = vi.fn()
    const { rerender } = render(<FocusedApp focus={null} onLocation={onLocation} />)
    rerender(
      <FocusedApp
        focus={at({ screen: 'explore', exploreTab: 'trends', scope: S }, 1)}
        onLocation={onLocation}
      />
    )
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ screen: 'explore', exploreTab: 'trends', scope: S })
      )
    )
    const board = {
      entity: 'player',
      tab: 'ALL',
      columns: ['pts'],
      mode: 'perGame',
      sort: { by: 'pts', dir: 'desc' }
    } as unknown as NavLocation['board']
    rerender(<FocusedApp focus={at({ screen: 'players', board }, 2)} onLocation={onLocation} />)
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ screen: 'players', board })
      )
    )
  })

  it('goes back to Games with no game chosen as that page, not the game chosen since', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const onLocation = vi.fn()
    const { rerender } = render(<FocusedApp focus={null} onLocation={onLocation} />)
    rerender(<FocusedApp focus={at({ screen: 'games', game: 'G1' }, 1)} onLocation={onLocation} />)
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ screen: 'games', game: 'G1' })
      )
    )
    rerender(<FocusedApp focus={at({ screen: 'games', game: null }, 2)} onLocation={onLocation} />)
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ screen: 'games', game: null })
      )
    )
  })

  it('scrolls a page of the history back to where it was left, once, and a new page to its top', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const tall = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => 2000
    })
    onTestFinished(() => {
      if (tall) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', tall)
      else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight
    })
    const onLocation = vi.fn()
    const { rerender } = render(<FocusedApp focus={null} onLocation={onLocation} />)
    const main = document.querySelector('main')!
    rerender(
      <FocusedApp
        focus={at({ screen: 'standings', scroll: { main: 300 } }, 1)}
        onLocation={onLocation}
      />
    )
    await waitFor(() => expect(main.scrollTop).toBe(300))
    // The same page again from the history, left at its top this time: the old offset is used up.
    rerender(
      <FocusedApp focus={at({ screen: 'standings', scroll: {} }, 2)} onLocation={onLocation} />
    )
    await waitFor(() => expect(main.scrollTop).toBe(0))
    main.scrollTop = 500
    fireEvent.click(screen.getByRole('button', { name: 'Games' }))
    await waitFor(() => expect(main.scrollTop).toBe(0))
  })

  it('keeps restoring after the shell is told the page is open, until the rows arrive', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    let height = 0
    const tall = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => height
    })
    onTestFinished(() => {
      if (tall) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', tall)
      else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight
    })
    const onLocation = vi.fn()
    const { rerender } = render(<FocusedApp focus={null} onLocation={onLocation} />)
    const main = document.querySelector('main')!
    rerender(
      <FocusedApp
        focus={at({ screen: 'standings', scroll: { main: 300 } }, 1)}
        onLocation={onLocation}
      />
    )
    // App clears the focus once the page is open (onFocused), before the page's rows are in.
    rerender(<FocusedApp focus={null} onLocation={onLocation} />)
    height = 2000
    await waitFor(() => expect(main.scrollTop).toBe(300))
  })

  it('goes back to a page now shorter than it was at its nearest point', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const tall = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get: () => 1200
    })
    onTestFinished(() => {
      if (tall) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', tall)
      else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight
    })
    const onLocation = vi.fn()
    const { rerender } = render(<FocusedApp focus={null} onLocation={onLocation} />)
    const main = document.querySelector('main')!
    main.scrollTop = 900
    rerender(
      <FocusedApp
        focus={at({ screen: 'standings', scroll: { main: 1500 } }, 1)}
        onLocation={onLocation}
      />
    )
    // jsdom's clientHeight is 0: the page has 1200 to scroll, short of the 1500 it was left at.
    await waitFor(() => expect(main.scrollTop).toBe(1200))
  })

  describe('Games as it was left, its day and filters with it', () => {
    const games = (store: SessionStore): unknown => store.sessions.get('nba')?.games
    const gamesStore = (state: Record<string, unknown>): SessionStore => {
      const store = createSessionStore()
      store.screen = 'games'
      store.sessions.set('nba', { ...sessionFromPlace(gamesPlace), games: state as never })
      return store
    }
    const gamesPlace: KeptPlace = {
      screen: 'games',
      scope: null,
      player: null,
      team: null,
      game: null,
      playerTab: 'overview',
      teamTab: 'overview',
      exploreTab: 'chart',
      board: null,
      view: null
    }

    it('keeps the favourites filter through a game, a player and Back twice', async () => {
      vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
      const store = gamesStore({ date: null, game: null, favourites: true })
      const onLocation = vi.fn()
      const app = (focus: StatsFocus | null): React.JSX.Element => (
        <FocusedApp focus={focus} onLocation={onLocation} store={store} />
      )
      const { rerender } = render(app(null))
      // A game picked on the page, then a player opened from it.
      rerender(app(at({ screen: 'games', game: 'G1' }, 1)))
      rerender(app(at({ screen: 'player', player: { id: 'P1', position: null } }, 2)))
      // Back, and Back again.
      rerender(app(at({ screen: 'games', game: 'G1' }, 3)))
      await waitFor(() => expect(games(store)).toMatchObject({ game: 'G1', favourites: true }))
      rerender(app(at({ screen: 'games', game: null }, 4)))
      await waitFor(() => expect(games(store)).toMatchObject({ game: null, favourites: true }))
    })

    it('keeps the day chosen when Back leaves a game opened on it', async () => {
      vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
      // The day before chosen, then a game of it picked on the page.
      const store = gamesStore({ date: '2026-01-09', game: 'G2', officials: false })
      const onLocation = vi.fn()
      const app = (focus: StatsFocus | null): React.JSX.Element => (
        <FocusedApp focus={focus} onLocation={onLocation} store={store} />
      )
      const { rerender } = render(app(null))
      rerender(app(at({ screen: 'games', game: null }, 1)))
      await waitFor(() =>
        expect(games(store)).toEqual({ date: '2026-01-09', game: null, officials: false })
      )
    })
  })
})

describe('keeping where the league was left (D59)', () => {
  const place = (screen: KeptPlace['screen']): KeptPlace => ({
    screen,
    scope: null,
    player: null,
    team: null,
    game: null,
    playerTab: 'overview',
    teamTab: 'overview',
    exploreTab: 'chart',
    board: null,
    view: null
  })
  const restoredStore = (league: 'nba' | 'wnba', screen: KeptPlace['screen']): SessionStore => {
    const store = createSessionStore()
    store.sessions.set(league, sessionFromPlace(place(screen)))
    store.restored.add(league)
    store.keptScreen.set(league, screen)
    return store
  }

  it('writes a moment after the last change, and at once when the shell or the page goes', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Games' }))
    vi.mocked(api.places.keep).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Standings' }))
    expect(api.places.keep).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(api.places.keep).toHaveBeenLastCalledWith(
        'nba',
        expect.objectContaining({ screen: 'standings' })
      )
    )
    expect(api.places.keep).toHaveBeenCalledTimes(1)
    // A change, then the window closing within the wait: written before the page goes.
    fireEvent.click(screen.getByRole('button', { name: 'Teams' }))
    window.dispatchEvent(new Event('pagehide'))
    expect(api.places.keepNow).toHaveBeenLastCalledWith(
      'nba',
      expect.objectContaining({ screen: 'team' })
    )
    // A change, then the shell going (a league switch) within the wait.
    vi.mocked(api.places.keep).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Glossary' }))
    cleanup()
    await waitFor(() =>
      expect(api.places.keep).toHaveBeenLastCalledWith(
        'nba',
        expect.objectContaining({ screen: 'glossary' })
      )
    )
  })

  it('opens each league on its own kept screen the first time it is shown', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    const store = restoredStore('wnba', 'standings')
    store.screen = 'home'
    setLeague('wnba')
    render(
      <SessionContext.Provider value={store}>
        <StatsApp
          update={{ status: 'idle' }}
          version="0.1.0"
          onOpenUpdate={() => {}}
          onToggleTheme={() => {}}
        />
      </SessionContext.Provider>
    )
    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeTruthy()
    await waitFor(() => expect(store.keptScreen.has('wnba')).toBe(false))
  })

  // A league built: its catalogue and seasons read; every other read waits, so the screens stay as
  // they are while loading.
  const BUILT = { ...EMPTY, builtAt: '2026-11-20T10:00:00Z' }
  const season = (n: number): StatsSeason => ({
    season: n,
    firstDate: `${n - 1}-10-20`,
    lastDate: `${n}-04-12`,
    types: [{ type: 'regular', games: 1230 }],
    teams: []
  })
  function built(seasons: StatsSeason[]): void {
    const stats = api.stats as unknown as Record<string, unknown>
    for (const name of [
      'query',
      'standings',
      'games',
      'player',
      'profile',
      'playerGames',
      'views'
    ]) {
      stats[name] = vi.fn(() => new Promise(() => {}))
    }
    stats.catalogue = vi.fn(async () => [{ id: 'pts', label: 'Points' }])
    stats.seasons = vi.fn(async () => seasons)
  }
  const renderStore = (store: SessionStore): void => {
    render(
      <SessionContext.Provider value={store}>
        <StatsApp
          update={{ status: 'idle' }}
          version="0.1.0"
          onOpenUpdate={() => {}}
          onToggleTheme={() => {}}
        />
      </SessionContext.Provider>
    )
  }
  const inSeason = (store: SessionStore, n: number): SessionStore => {
    const s = store.sessions.get('nba')!
    store.sessions.set('nba', {
      ...s,
      chosen: { season: n, seasonType: 'regular', range: { kind: 'season' } }
    })
    return store
  }
  const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  // Every reader of the status hears the change (each hook subscribes on its own).
  const changed = (league: 'nba'): void => {
    for (const [heard] of vi.mocked(api.stats.onChanged).mock.calls)
      (heard as (l: string) => void)(league)
  }

  it('leaves a kept place as it was while the league’s data cannot be read', async () => {
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    vi.mocked(api.places.keep).mockClear()
    renderStore(restoredStore('nba', 'standings'))
    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeTruthy()
    await pause(1000)
    expect(api.places.keep).not.toHaveBeenCalled()
    // The reader's own change is kept as ever.
    fireEvent.click(screen.getByRole('button', { name: 'Games' }))
    await waitFor(() =>
      expect(api.places.keep).toHaveBeenLastCalledWith(
        'nba',
        expect.objectContaining({ screen: 'games' })
      )
    )
  })

  it('checks the place once an error gives way to the league’s seasons, not before', async () => {
    built([season(2025), season(2026)])
    vi.mocked(api.stats.status).mockRejectedValue(new Error('worker gone'))
    vi.mocked(api.places.keep).mockClear()
    renderStore(inSeason(restoredStore('nba', 'standings'), 2019))
    expect(await screen.findByText('worker gone')).toBeTruthy()
    await pause(1000)
    expect(api.places.keep).not.toHaveBeenCalled()
    // The league readable again: 2019 is no longer held, so the home, and that is what is kept.
    vi.mocked(api.stats.status).mockResolvedValue(BUILT)
    changed('nba')
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Standings' })).toBeNull())
    await waitFor(() =>
      expect(api.places.keep).toHaveBeenLastCalledWith(
        'nba',
        expect.objectContaining({ screen: 'home', scope: null })
      )
    )
  })

  it('opens a file built with no season on its home, and leaves the place kept as it was', async () => {
    built([])
    vi.mocked(api.stats.status).mockResolvedValue(BUILT)
    vi.mocked(api.places.keep).mockClear()
    renderStore(inSeason(restoredStore('nba', 'standings'), 2026))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Standings' })).toBeNull())
    await pause(1000)
    expect(api.places.keep).not.toHaveBeenCalled()
  })

  it('judges only the place restored, never a page the reader opened while it loaded', async () => {
    built([season(2025), season(2026)])
    vi.mocked(api.stats.status).mockResolvedValue(EMPTY)
    renderStore(inSeason(restoredStore('nba', 'standings'), 2019))
    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Glossary' }))
    // The seasons arrive: 2019 would send the restored Standings home, but the reader has moved on.
    vi.mocked(api.stats.status).mockResolvedValue(BUILT)
    changed('nba')
    await waitFor(() => expect(api.stats.seasons).toHaveBeenCalled())
    await pause(100)
    expect(screen.getByRole('heading', { name: 'Glossary' })).toBeTruthy()
  })

  // The fall back to the home (T1910): the box opened a player in another season, a history focus,
  // in the very render where the league's seasons first arrived. The restore was judged with the
  // focus's own changes not yet applied, the place did not hold, and the home took the player's
  // page, in the player's season. A move of the reader's now ends the restore before any judgement.
  describe('a move while the restore is pending', () => {
    const later = (): { seasons: Promise<StatsSeason[]>; land: () => void } => {
      let land = (): void => {}
      const seasons = new Promise<StatsSeason[]>(
        (r) => (land = () => r([season(2025), season(2026)]))
      )
      return { seasons, land }
    }
    function Shell({
      store,
      focus,
      onLocation,
      applier
    }: {
      store: SessionStore
      focus: StatsFocus | null
      onLocation: (l: NavLocation, replace?: boolean) => void
      applier?: { current: FocusApplier | null }
    }): React.JSX.Element {
      return (
        <SessionContext.Provider value={store}>
          <StatsApp
            update={{ status: 'idle' }}
            version="0.1.0"
            onOpenUpdate={() => {}}
            onToggleTheme={() => {}}
            focus={focus}
            onApplier={
              applier
                ? (a: FocusApplier) => {
                    applier.current = a
                    return () => {
                      if (applier.current === a) applier.current = null
                    }
                  }
                : undefined
            }
            onLocation={onLocation}
          />
        </SessionContext.Provider>
      )
    }
    const screens = (onLocation: ReturnType<typeof vi.fn>): string[] =>
      onLocation.mock.calls.map(([l]) => (l as NavLocation).screen)

    it('leaves the player opened from the box up when the seasons land in the same render', async () => {
      built([])
      const { seasons, land } = later()
      ;(api.stats as unknown as Record<string, unknown>).seasons = vi.fn(() => seasons)
      vi.mocked(api.stats.status).mockResolvedValue(BUILT)
      const onLocation = vi.fn()
      const store = inSeason(restoredStore('nba', 'standings'), 2019)
      const { rerender } = render(<Shell store={store} focus={null} onLocation={onLocation} />)
      expect(await screen.findByRole('heading', { name: 'Standings' })).toBeTruthy()
      await waitFor(() => expect(api.stats.seasons).toHaveBeenCalled())
      onLocation.mockClear()
      const focus: StatsFocus = {
        location: {
          league: 'nba',
          screen: 'player',
          team: null,
          player: { id: '203999', position: null },
          season: 2025
        },
        nonce: 1
      }
      // The seasons settle inside the scope, their render still to come, and the focus joins them:
      // one render sees both, as when the box's Enter met the seasons on the app.
      await act(async () => {
        land()
        await new Promise((r) => setTimeout(r, 0))
        rerender(<Shell store={store} focus={focus} onLocation={onLocation} />)
      })
      await pause(50)
      expect(screens(onLocation)).not.toContain('home')
      expect(screens(onLocation).at(-1)).toBe('player')
    })

    it('leaves a page opened in a transition up when the seasons land with it', async () => {
      built([])
      const { seasons, land } = later()
      ;(api.stats as unknown as Record<string, unknown>).seasons = vi.fn(() => seasons)
      vi.mocked(api.stats.status).mockResolvedValue(BUILT)
      const onLocation = vi.fn()
      const store = inSeason(restoredStore('nba', 'standings'), 2019)
      render(<Shell store={store} focus={null} onLocation={onLocation} />)
      expect(await screen.findByRole('heading', { name: 'Standings' })).toBeTruthy()
      await waitFor(() => expect(api.stats.seasons).toHaveBeenCalled())
      onLocation.mockClear()
      await act(async () => {
        land()
        await new Promise((r) => setTimeout(r, 0))
        fireEvent.click(screen.getByRole('button', { name: 'Glossary' }))
      })
      await pause(50)
      expect(screens(onLocation)).not.toContain('home')
      expect(screen.getByRole('heading', { name: 'Glossary' })).toBeTruthy()
    })

    it('still sends a place that does not hold to the home when the reader has not moved', async () => {
      built([season(2025), season(2026)])
      vi.mocked(api.stats.status).mockResolvedValue(BUILT)
      const onLocation = vi.fn()
      render(
        <Shell
          store={inSeason(restoredStore('nba', 'standings'), 2019)}
          focus={null}
          onLocation={onLocation}
        />
      )
      await waitFor(() => expect(screens(onLocation).at(-1)).toBe('home'))
      expect(screen.queryByRole('heading', { name: 'Standings' })).toBeNull()
    })

    it('keeps a restored place that holds', async () => {
      built([season(2025), season(2026)])
      vi.mocked(api.stats.status).mockResolvedValue(BUILT)
      const onLocation = vi.fn()
      render(
        <Shell
          store={inSeason(restoredStore('nba', 'standings'), 2026)}
          focus={null}
          onLocation={onLocation}
        />
      )
      await waitFor(() => expect(api.stats.seasons).toHaveBeenCalled())
      await pause(100)
      expect(screen.getByRole('heading', { name: 'Standings' })).toBeTruthy()
      expect(screens(onLocation)).not.toContain('home')
    })

    // Suspect 2 of the fall back (T1910): a press asks for a screen in a transition; the box then opens
    // a page in another season, as App does, in the event. A press for the screen already shown left
    // its update waiting, never rendered; the next render rebuilt the screen from it and dropped the
    // page opened since, so the home was pushed over the player in the player's season. App now
    // opens a page of the league on screen through the shell's own `arrive`, in the event; here as
    // there, with the prop when the shell has none.
    const PLAYER: StatsFocus['location'] = {
      league: 'nba',
      screen: 'player',
      team: null,
      player: { id: '203999', position: null },
      season: 2025
    }
    let nonce = 0
    const openFrom = (
      applier: { current: FocusApplier | null },
      rerender: (ui: React.JSX.Element) => void,
      shell: (focus: StatsFocus) => React.JSX.Element,
      location: StatsFocus['location']
    ): void => {
      const focus = { location, nonce: ++nonce }
      if (applier.current?.league === location.league) applier.current.arrive(focus)
      else rerender(shell(focus))
    }
    const readyShell = async (): Promise<{
      onLocation: ReturnType<typeof vi.fn>
      applier: { current: FocusApplier | null }
      rerender: (ui: React.JSX.Element) => void
      shell: (focus: StatsFocus | null) => React.JSX.Element
    }> => {
      built([season(2025), season(2026)])
      vi.mocked(api.stats.status).mockResolvedValue(BUILT)
      const onLocation = vi.fn()
      const applier: { current: FocusApplier | null } = { current: null }
      const store = createSessionStore()
      const shell = (focus: StatsFocus | null): React.JSX.Element => (
        <Shell store={store} focus={focus} onLocation={onLocation} applier={applier} />
      )
      const { rerender } = render(shell(null))
      await waitFor(() => expect(api.stats.seasons).toHaveBeenCalled())
      await pause(100)
      onLocation.mockClear()
      return { onLocation, applier, rerender, shell }
    }

    it('leaves the player opened from the box up after a press for the screen already shown', async () => {
      const { onLocation, applier, rerender, shell } = await readyShell()
      expect(screens(onLocation)).toEqual([])
      // The nav's Leaderboards on the home, then the box's Enter a moment later.
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Leaderboards' }))
      })
      await pause(50)
      await act(async () => openFrom(applier, rerender, shell, PLAYER))
      await pause(100)
      expect(screens(onLocation)).toEqual(['player'])
      const last = onLocation.mock.calls.at(-1)![0] as NavLocation
      expect(last.player?.id).toBe('203999')
      // In the season asked, set in the same event (not by the render phase).
      expect(last.scope?.season).toBe(2025)
    })

    it('ends on the player opened from the box while a press to another screen is pending', async () => {
      const { onLocation, applier, rerender, shell } = await readyShell()
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Teams' }))
        openFrom(applier, rerender, shell, PLAYER)
      })
      await pause(100)
      expect(screens(onLocation).at(-1)).toBe('player')
    })

    it('opens two pages asked in one task in the order asked', async () => {
      const { onLocation, applier, rerender, shell } = await readyShell()
      const GLOSSARY: StatsFocus['location'] = {
        league: 'nba',
        screen: 'glossary',
        team: null,
        player: null
      }
      await act(async () => {
        openFrom(applier, rerender, shell, PLAYER)
        openFrom(applier, rerender, shell, GLOSSARY)
      })
      await pause(100)
      expect(screens(onLocation).at(-1)).toBe('glossary')
      expect(screen.getByRole('heading', { name: 'Glossary' })).toBeTruthy()
    })
  })
})
