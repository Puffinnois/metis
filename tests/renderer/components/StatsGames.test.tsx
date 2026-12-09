// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { forgetKept } from '@/lib/stats/kept'
import { api } from '@/lib/api'
import { StatsApp } from '@/screens/stats/StatsApp'
import type {
  StatsGame,
  StatsGameMatchup,
  StatsOfficiatingTotals,
  StatsQuery,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'

vi.mock('@/lib/api', () => ({
  api: {
    // An existing profile: the first run's question has its answer.
    leagues: {
      onScreen: vi.fn(async () => undefined),
      downloads: vi.fn().mockResolvedValue({ decided: true, leagues: [], freeBytes: null })
    },
    stats: {
      status: vi.fn(),
      data: vi.fn(),
      onChanged: vi.fn(() => () => {}),
      catalogue: vi.fn(),
      seasons: vi.fn(),
      query: vi.fn(),
      views: vi.fn(),
      player: vi.fn(),
      games: vi.fn(),
      game: vi.fn(),
      standings: vi.fn(),
      // A player page opened from here asks for it once its own reads are in.
      otherCareer: vi.fn(() => new Promise(() => {})),
      availability: vi.fn(() => Promise.resolve([])),
      coaches: vi.fn(() => Promise.resolve([])),
      assists: vi.fn(() => Promise.resolve({ pairs: [], total: 0, reason: null })),
      gameFlow: vi.fn(() =>
        Promise.resolve({
          points: [],
          periods: 4,
          homeTeam: '',
          awayTeam: '',
          summary: null,
          reason: null
        })
      ),
      gameMatchups: vi.fn(() => Promise.resolve({ pairs: [], reason: null })),
      officialsSeason: vi.fn(() => Promise.resolve(null)),
      officialCareer: vi.fn(() => Promise.resolve(null))
    },
    dev: { mode: vi.fn().mockResolvedValue(false), onModeChanged: vi.fn(() => () => {}) }
  }
}))

const BUILT = {
  available: true,
  through: { season: 2026, date: '2026-01-07' },
  updatedAt: '2026-11-06T12:00:00Z',
  builtAt: '2026-11-06T12:00:00Z',
  busy: false,
  progress: null,
  paused: false,
  noRoom: null
}

const SEASONS: StatsSeason[] = [
  {
    season: 2026,
    firstDate: '2025-10-21',
    lastDate: '2026-01-07',
    types: [{ type: 'regular', games: 1230 }],
    teams: [
      { id: '10', code: 'BOS', name: 'Boston Celtics', conference: 'east', division: 'atlantic' },
      { id: '20', code: 'LAL', name: 'Los Angeles Lakers', conference: 'west', division: 'pacific' }
    ]
  },
  {
    season: 2025,
    firstDate: '2024-10-21',
    lastDate: '2025-06-22',
    types: [{ type: 'regular', games: 1230 }],
    teams: []
  }
]

const game = (id: string, date: string, over: Partial<StatsGame> = {}): StatsGame => ({
  id,
  season: 2026,
  type: 'regular',
  date,
  home: { id: '10', code: 'BOS', name: 'Boston Celtics', score: 110 },
  away: { id: '20', code: 'LAL', name: 'Los Angeles Lakers', score: 102 },
  played: true,
  hasBox: true,
  overtimes: 0,
  ...over
})

const GAMES: StatsGame[] = [
  game('pre', '2025-10-02', { type: 'preseason', hasBox: false, overtimes: null }),
  game('first', '2026-01-05'),
  game('second', '2026-01-05', {
    home: { id: '20', code: 'LAL', name: 'Los Angeles Lakers', score: 95 },
    away: { id: '10', code: 'BOS', name: 'Boston Celtics', score: 99 },
    overtimes: 1
  }),
  game('last', '2026-01-07')
]

/** Columns the engine answers with no seasons, and the reason it gives (T1917's test). */
let outside: Record<string, string> = {}

function answer(q: StatsQuery): StatsResult {
  const metrics = catalogueFixture().filter((m) => q.metrics.includes(m.id))
  const values = (pts: number): StatsResult['rows'][number]['values'] =>
    Object.fromEntries(
      metrics.map((m) => [
        m.id,
        {
          value: outside[m.id]
            ? null
            : m.id === 'pts' || m.id === 'team_pts'
              ? pts
              : m.id === 'gs'
                ? 1
                : 4,
          raw: 4,
          sample: 1,
          qualified: true,
          percentile: null,
          rank: null
        }
      ])
    )
  const rows =
    q.entity === 'player'
      ? [
          { id: '1', name: 'Jayson Tatum', team: 10, pts: 110 },
          { id: '2', name: 'Luka Dončić', team: 20, pts: 100 }
        ].map((p) => ({
          id: p.id,
          name: p.name,
          team: null,
          position: 'F',
          group: { team: p.team },
          games: 1,
          values: values(p.pts)
        }))
      : [
          { id: '10', pts: 110 },
          { id: '20', pts: 102 }
        ].map((t) => ({
          id: t.id,
          name: t.id,
          team: null,
          position: null,
          group: {},
          games: 1,
          values: values(t.pts)
        }))
  return {
    grain: 'game',
    columns: metrics.map((m) => ({
      id: m.id,
      label: m.label,
      short: m.short,
      unit: m.unit,
      decimals: m.decimals,
      direction: m.direction,
      seasons: outside[m.id] ? [] : [2026],
      reason: outside[m.id] ?? null
    })),
    rows,
    total: rows.length,
    notes: [],
    ms: 1
  }
}

async function openGames(): Promise<ReturnType<typeof within>> {
  render(
    <StatsApp
      update={{ status: 'idle' }}
      version="0.1.0"
      onOpenUpdate={() => {}}
      onToggleTheme={() => {}}
    />
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Games' }))
  const rail = await screen.findByRole('complementary', { name: 'Games' })
  return within(rail)
}

beforeEach(() => {
  vi.mocked(api.stats.status).mockResolvedValue(BUILT)
  vi.mocked(api.stats.catalogue).mockResolvedValue(catalogueFixture())
  vi.mocked(api.stats.seasons).mockResolvedValue(SEASONS)
  vi.mocked(api.stats.views).mockResolvedValue([])
  vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(answer(q)))
  vi.mocked(api.stats.games).mockImplementation((_league, s) =>
    Promise.resolve(s === 2026 ? GAMES : [])
  )
  vi.mocked(api.stats.standings).mockResolvedValue([])
  vi.mocked(api.stats.player).mockResolvedValue(null)
  vi.mocked(api.stats.game).mockImplementation((_league, id) =>
    Promise.resolve({
      id,
      venue: 'TD Garden',
      city: 'Boston',
      attendance: 19156,
      note: null,
      periods: { home: [30, 30, 25, 25], away: [25, 25, 26, 26] },
      officials: [],
      elo: null
    })
  )
})

afterEach(() => {
  outside = {}
  cleanup()
  vi.clearAllMocks()
})

describe('the games screen', () => {
  it('opens on the latest day played, with its box score', async () => {
    const rail = await openGames()
    expect(await rail.findByText(/1 GAME · JAN 7, 2026/)).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 1, name: 'Final' })).toBeTruthy()
    expect(await screen.findByText('TD Garden, Boston · 19,156')).toBeTruthy()
    const box = within(await screen.findByRole('table', { name: 'BOS box score' }))
    expect(box.getByRole('row', { name: /Jayson Tatum/ })).toBeTruthy()
    expect(box.getByText('Starters')).toBeTruthy()
    expect(box.getByText('Totals')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Score by period' })).toBeTruthy()
    expect(screen.getByRole('table', { name: 'The teams' })).toBeTruthy()
  })

  it('says a reason two of the teams’ rows share once under the table, each row keeping it on hover (T1917)', async () => {
    const TRACKED = 'Tracked from 2013-14.'
    outside = { team_stl: TRACKED, team_blk: TRACKED }
    await openGames()
    const table = await screen.findByRole('table', { name: 'The teams' })
    await waitFor(() => expect(within(table).getAllByTitle(TRACKED)).toHaveLength(2))
    expect(
      screen.getAllByText(TRACKED).filter((e) => !e.classList.contains('sr-only'))
    ).toHaveLength(1)
    expect(document.querySelector('[data-shared-reason]')?.textContent).toBe(TRACKED)
  })

  it('asks the engine for one game by its id', async () => {
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    const asked = vi.mocked(api.stats.query).mock.calls.map(([, q]) => q)
    expect(asked.some((q) => q.scope.games?.[0] === 'last' && q.entity === 'player')).toBe(true)
  })

  it('moves by day, and opens another of the day’s games', async () => {
    const rail = await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    expect(screen.getByRole('button', { name: 'The day after' })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: 'The day before' }))
    expect(await rail.findByText(/2 GAMES · JAN 5, 2026/)).toBeTruthy()
    // Each item of the list holds a real button, so a screen reader hears it as one.
    const items = within(rail.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const buttons = items.map((item) => within(item).getByRole('button'))
    expect(buttons[0].getAttribute('aria-current')).toBe('true')
    fireEvent.click(buttons[1])
    expect(await screen.findByRole('heading', { level: 1, name: 'Final/OT' })).toBeTruthy()
    await waitFor(() =>
      expect(
        vi.mocked(api.stats.query).mock.calls.some(([, q]) => q.scope.games?.[0] === 'second')
      ).toBe(true)
    )
  })

  it('says why a preseason game has no box score, and asks the engine nothing', async () => {
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    vi.mocked(api.stats.query).mockClear()
    fireEvent.change(screen.getByRole('combobox', { name: 'Day' }), {
      target: { value: '2025-10-02' }
    })
    expect(
      await screen.findByText('Preseason games have no box score in either source.')
    ).toBeTruthy()
    expect(screen.queryByRole('table', { name: 'BOS box score' })).toBeNull()
    expect(
      vi.mocked(api.stats.query).mock.calls.some(([, q]) => q.scope.games?.[0] === 'pre')
    ).toBe(false)
  })

  it('says when a season has nothing on the schedule', async () => {
    await openGames()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '2025' }
    })
    expect(await screen.findByText('No games on the schedule for 2024-25.')).toBeTruthy()
  })

  it('opens the team, from the header and from its box score', async () => {
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    // The header draws each side in its colours: the home side holds its team's tokens.
    const home = document.querySelector('[data-game-side="home"]') as HTMLElement
    expect(home.style.getPropertyValue('--team-hero-bg')).not.toBe('')
    // From the header: the home side's name opens its team.
    fireEvent.click(within(home).getByRole('button', { name: 'Boston Celtics' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Boston Celtics' })).toBeTruthy()
    cleanup()
    // From the box score, on the game opened again.
    await openGames()
    const box = within(await screen.findByRole('region', { name: 'BOS box score' }))
    fireEvent.click(box.getByRole('button', { name: 'Boston Celtics' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Boston Celtics' })).toBeTruthy()
  })

  it('labels the sides home and away only once the site is known not to be neutral', async () => {
    const label = (side: string): string =>
      document.querySelector(`[data-game-side="${side}"] [data-side-label]`)?.textContent ?? ''
    const withElo = (neutral: boolean | null): void => {
      vi.mocked(api.stats.game).mockImplementation((_league, id) =>
        Promise.resolve({
          id,
          venue: null,
          city: null,
          attendance: null,
          note: null,
          periods: null,
          officials: [],
          elo:
            neutral === null
              ? null
              : {
                  neutral,
                  homeCourt: neutral ? 0 : 80,
                  homeWin: 0.5,
                  homeMargin: 0,
                  home: { pre: 1500, post: 1510 },
                  away: { pre: 1500, post: 1490 }
                }
        })
      )
    }
    // No Elo row: the site is unknown, so neither side is called home or away.
    withElo(null)
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    expect(label('home')).toBe('BOS')
    expect(label('away')).toBe('LAL')
    expect(document.querySelector('[data-neutral]')).toBeNull()
    cleanup()
    // The game's page was read and kept (T1909): the mock's new answer needs a store emptied.
    forgetKept()
    withElo(false)
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    await waitFor(() => expect(label('home')).toBe('Home · BOS'))
    expect(label('away')).toBe('Away · LAL')
    expect(document.querySelector('[data-neutral]')).toBeNull()
    cleanup()
    forgetKept()
    withElo(true)
    await openGames()
    expect((await screen.findByText('Neutral site')).dataset.neutral).toBe('')
    expect(label('home')).toBe('BOS')
    expect(label('away')).toBe('LAL')
  })

  it.each([
    ['without an id', { id: null, code: 'BOS', name: 'Boston Celtics', score: 110 }],
    [
      'with the same id as the away side',
      { id: '20', code: 'BOS', name: 'Boston Celtics', score: 110 }
    ]
  ])('colours each box score by its side, the home side %s', async (_case, home) => {
    vi.mocked(api.stats.games).mockImplementation((_league, s) =>
      Promise.resolve(s === 2026 ? [game('last', '2026-01-07', { home })] : [])
    )
    await openGames()
    const boxes = await screen.findAllByRole('region', { name: /box score$/ })
    expect(boxes).toHaveLength(2)
    const head = (box: HTMLElement): HTMLElement =>
      box.querySelector('[data-box-head]') as HTMLElement
    const card = (side: string): HTMLElement =>
      document.querySelector(`[data-game-side="${side}"]`) as HTMLElement
    // Away first, home second: each head holds its own side's colours, as the header draws them.
    const bg = (el: HTMLElement): string => el.style.getPropertyValue('--team-hero-bg')
    expect(bg(head(boxes[0]))).toBe(bg(card('away')))
    expect(bg(head(boxes[1]))).toBe(bg(card('home')))
    expect(bg(head(boxes[1]))).not.toBe('')
  })

  it('gives each side’s record in full on one line, never cut', async () => {
    await openGames()
    await screen.findByRole('table', { name: 'BOS box score' })
    const records = [...document.querySelectorAll<HTMLElement>('[data-record]')]
    expect(records.length).toBeGreaterThan(0)
    for (const r of records) {
      expect(r.textContent).toMatch(/^\d+-\d+ coming in$/)
      expect(r.className).toContain('whitespace-nowrap')
      expect(r.className).not.toMatch(/truncate|ellipsis/)
      expect(r.title).toMatch(/^Record before this game: \d+-\d+$/)
    }
  })

  it('opens a player from the box score', async () => {
    await openGames()
    vi.mocked(api.stats.player).mockResolvedValue({
      id: '1',
      name: 'Jayson Tatum',
      position: 'F',
      team: null,
      seasons: [2026],
      number: null,
      height: null,
      weight: null,
      birthDate: null,
      school: null
    })
    const box = within(await screen.findByRole('table', { name: 'BOS box score' }))
    fireEvent.click(box.getByRole('row', { name: /Jayson Tatum/ }))
    expect(await screen.findByRole('heading', { level: 1, name: /Tatum/ })).toBeTruthy()
  })

  it('lists who guarded whom in the game, by the side on defense', async () => {
    const pair = (
      defTeamId: string,
      defName: string,
      offName: string,
      minutes: number
    ): StatsGameMatchup => ({
      offId: offName,
      offName,
      offTeamId: defTeamId === '10' ? '20' : '10',
      offPosition: 'F',
      defId: defName,
      defName,
      defTeamId,
      minutes,
      partialPoss: 30,
      pts: 6,
      fgm: 3,
      fga: 4,
      fg3m: 0,
      fg3a: 0,
      ftm: 0,
      fta: 0,
      ast: 1,
      tov: 2,
      blk: 0,
      sfl: 0
    })
    vi.mocked(api.stats.gameMatchups).mockResolvedValue({
      pairs: [
        pair('20', 'LeBron James', 'Jayson Tatum', 7.24),
        pair('10', 'Jrue Holiday', 'Luka Doncic', 6)
      ],
      reason: null
    })
    await openGames()
    const lal = within(await screen.findByRole('table', { name: 'LAL on defense' }))
    expect(lal.getByText('LeBron James')).toBeTruthy()
    expect(lal.getByText('7:14')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'BOS on defense' })).toBeTruthy()
    expect(vi.mocked(api.stats.gameMatchups)).toHaveBeenCalledWith('nba', 'last')
  })

  it('says why a game has no pairs', async () => {
    vi.mocked(api.stats.gameMatchups).mockResolvedValue({
      pairs: [],
      reason: 'Tracked from 2017-18.'
    })
    await openGames()
    expect(await screen.findByText('Tracked from 2017-18.')).toBeTruthy()
  })

  it('opens an official from the crew, and the season’s officials beside the league', async () => {
    const totals = (games: number): StatsOfficiatingTotals => ({
      games,
      homeFouls: 20 * games,
      awayFouls: 20 * games,
      homeFta: 22 * games,
      awayFta: 22 * games,
      homePts: 115 * games,
      awayPts: 110 * games,
      homeWins: games
    })
    vi.mocked(api.stats.game).mockImplementation((_league, id) =>
      Promise.resolve({
        id,
        venue: null,
        city: null,
        attendance: null,
        note: null,
        periods: null,
        officials: [{ id: '7', name: 'Ed Malloy' }],
        elo: null
      })
    )
    vi.mocked(api.stats.officialCareer).mockResolvedValue({
      id: '7',
      name: 'Ed Malloy',
      jersey: '7',
      seasons: [
        {
          season: 2026,
          totals: totals(4),
          league: totals(1230),
          coverage: { games: 1230, withCrew: 1230, crewSizes: { 3: 1230 } },
          reason: null
        }
      ]
    })
    vi.mocked(api.stats.officialsSeason).mockResolvedValue({
      season: 2026,
      coverage: { games: 1230, withCrew: 1230, crewSizes: { 3: 1230 } },
      league: totals(1230),
      officials: [{ id: '7', name: 'Ed Malloy', jersey: '7', totals: totals(4) }],
      reason: null
    })
    await openGames()
    fireEvent.click(await screen.findByRole('button', { name: 'Ed Malloy' }))
    const seasons = within(await screen.findByRole('table', { name: 'Seasons' }))
    expect(seasons.getByText('2025-26')).toBeTruthy()
    expect(seasons.getByText('League')).toBeTruthy()
    expect(seasons.getByText('4 games: few')).toBeTruthy()
    expect(vi.mocked(api.stats.officialCareer)).toHaveBeenCalledWith('nba', '7', ['regular'])
    fireEvent.click(screen.getByRole('button', { name: 'The game' }))
    expect(await screen.findByRole('table', { name: 'BOS box score' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Officials of 2025-26' }))
    const list = within(await screen.findByRole('table', { name: 'Officials' }))
    expect(list.getAllByRole('row').map((r) => r.textContent?.split(/\d/)[0])).toEqual([
      expect.any(String),
      'League',
      'Ed Malloy#'
    ])
    expect(
      screen.getByText('1,230 of 1,230 games have a crew listed; crews of 3 on 1,230.')
    ).toBeTruthy()
  })
})
