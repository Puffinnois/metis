// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { StatsApp } from '@/screens/stats/StatsApp'
import { INTENSITIES, teamTheme, type ColourPair } from '@/lib/teamTheme'
import type {
  StatsGame,
  StatsQuery,
  StatsResult,
  StatsSeason,
  StatsStanding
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
  through: { season: 2009, date: '2009-06-14' },
  updatedAt: '2026-11-06T12:00:00Z',
  builtAt: '2026-11-06T12:00:00Z',
  busy: false,
  progress: null,
  paused: false,
  noRoom: null
}

const FRANCHISE = '60'

const SEASONS: StatsSeason[] = [
  {
    season: 2009,
    firstDate: '2008-10-28',
    lastDate: '2009-06-14',
    types: [
      { type: 'regular', games: 1230 },
      { type: 'playoffs', games: 85 }
    ],
    teams: [
      {
        id: FRANCHISE,
        code: 'OKC',
        name: 'Oklahoma City Thunder',
        conference: 'west',
        division: 'northwest'
      },
      { id: '20', code: 'LAL', name: 'Los Angeles Lakers', conference: 'west', division: 'pacific' }
    ]
  },
  {
    season: 2008,
    firstDate: '2007-10-30',
    lastDate: '2008-06-17',
    types: [{ type: 'regular', games: 1230 }],
    teams: [
      {
        id: FRANCHISE,
        code: 'SEA',
        name: 'Seattle SuperSonics',
        conference: 'west',
        division: 'northwest'
      }
    ]
  },
  {
    season: 1995,
    firstDate: '1994-11-04',
    lastDate: '1995-06-14',
    types: [{ type: 'regular', games: 1107 }],
    teams: [
      { id: '20', code: 'LAL', name: 'Los Angeles Lakers', conference: 'west', division: 'p' }
    ]
  }
]

const game = (id: string, date: string, season: number, us: number, them: number): StatsGame => ({
  id,
  season,
  type: 'regular',
  date,
  home: { id: FRANCHISE, code: season === 2009 ? 'OKC' : 'SEA', name: 'Home', score: us },
  away: { id: '20', code: 'LAL', name: 'Los Angeles Lakers', score: them },
  played: true,
  hasBox: true,
  overtimes: 0
})

const GAMES: Record<number, StatsGame[]> = {
  2009: [
    game('w', '2009-01-05', 2009, 110, 100),
    game('l', '2009-01-07', 2009, 90, 100),
    {
      ...game('n', '2099-01-07', 2009, 0, 0),
      played: false,
      home: { id: FRANCHISE, code: 'OKC', name: 'Home', score: null },
      away: { id: '20', code: 'LAL', name: 'Lakers', score: null }
    }
  ],
  2008: [game('old', '2008-01-05', 2008, 100, 90)]
}

const STANDING: StatsStanding = {
  teamId: FRANCHISE,
  code: 'OKC',
  name: 'Oklahoma City Thunder',
  conference: 'West',
  division: 'Northwest',
  conferenceRank: 13,
  divisionRank: 5,
  wins: 23,
  losses: 59,
  winPct: 0.28,
  conferenceGamesBack: 42,
  divisionGamesBack: 31,
  home: '15-26',
  road: '8-33',
  conferenceRecord: '10-42',
  divisionRecord: '4-12',
  last10: '4-6',
  streak: 'W 1',
  pointsPerGame: 97,
  allowedPerGame: 103.1,
  differential: -6.1
}

/** A franchise's rows read each season's name; a metric the season lacks reads null with a reason. */
function answer(q: StatsQuery): StatsResult {
  const season = q.scope.seasons[0]
  const metrics = catalogueFixture().filter((m) => q.metrics.includes(m.id))
  const values = (s: number): StatsResult['rows'][number]['values'] =>
    Object.fromEntries(
      metrics.map((m) => [
        m.id,
        {
          value: s < m.firstSeason ? null : 20,
          raw: 20,
          sample: 100,
          qualified: true,
          percentile: 60,
          rank: 12
        }
      ])
    )
  const rows =
    q.entity === 'player'
      ? [
          {
            id: '1',
            name: 'Kevin Durant',
            team: 'OKC',
            position: 'F',
            group: {},
            games: 74,
            values: values(season)
          }
        ]
      : q.groupBy?.includes('season')
        ? [2009, 2008].map((s) => ({
            id: FRANCHISE,
            name: s === 2009 ? 'Oklahoma City Thunder' : 'Seattle SuperSonics',
            team: s === 2009 ? 'OKC' : 'SEA',
            position: null,
            group: { season: s },
            games: 82,
            values: values(s)
          }))
        : [
            {
              id: FRANCHISE,
              name: 'Oklahoma City Thunder',
              team: 'OKC',
              position: null,
              group: {},
              games: 82,
              values: values(season)
            }
          ]
  return {
    grain: 'season',
    columns: metrics.map((m) => ({
      id: m.id,
      label: m.label,
      short: m.short,
      unit: m.unit,
      decimals: m.decimals,
      direction: m.direction,
      seasons: [season],
      reason: season < m.firstSeason ? `Recorded from 2008-09.` : null
    })),
    rows,
    total: rows.length,
    notes: [],
    ms: 1
  }
}

/** What the page root's `--team` may be for a pair: one per theme and intensity the test may run in. */
function teamTokens(pair: ColourPair): string[] {
  return (['light', 'grey', 'dark'] as const).flatMap((theme) =>
    INTENSITIES.map((i) => teamTheme(pair, 'nba', theme, i).vars['--team'])
  )
}

function pageRoot(): HTMLElement {
  return document.querySelector('[data-team-page]') as HTMLElement
}

async function openTeams(): Promise<void> {
  render(
    <StatsApp
      update={{ status: 'idle' }}
      version="0.1.0"
      onOpenUpdate={() => {}}
      onToggleTheme={() => {}}
    />
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Teams' }))
  await screen.findByRole('heading', { level: 1, name: 'Oklahoma City Thunder' })
}

beforeEach(() => {
  vi.mocked(api.stats.status).mockResolvedValue(BUILT)
  vi.mocked(api.stats.catalogue).mockResolvedValue(catalogueFixture())
  vi.mocked(api.stats.seasons).mockResolvedValue(SEASONS)
  vi.mocked(api.stats.views).mockResolvedValue([])
  vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(answer(q)))
  vi.mocked(api.stats.game).mockResolvedValue(null)
  vi.mocked(api.stats.games).mockImplementation((_league, s) => Promise.resolve(GAMES[s] ?? []))
  vi.mocked(api.stats.standings).mockImplementation((_league, s) =>
    Promise.resolve(s === 2009 ? [STANDING] : [])
  )
  vi.mocked(api.stats.player).mockResolvedValue(null)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the team dashboard', () => {
  it('opens on the best record, with its standing, record and results', async () => {
    await openTeams()
    expect(await screen.findByText(/13th in the West · 5th in the Northwest/)).toBeTruthy()
    expect(await screen.findByText('1-1')).toBeTruthy()
    // The 1.4 tiles' numbers, in the line under the band's record.
    expect(screen.getByText(/0\.0 margin/)).toBeTruthy()
    const strip = within(within(screen.getByRole('region', { name: 'Results' })).getByRole('list'))
    expect(strip.getByTitle('Open this game: W 110–100')).toBeTruthy()
    expect(strip.getByText('110–100')).toBeTruthy()
    expect(strip.getByTitle('Open this game: L 90–100')).toBeTruthy()
    expect(strip.getByText('Next')).toBeTruthy()
    // Each card is a real button inside its list item, so a screen reader hears it as one.
    const cards = strip.getAllByRole('listitem').map((item) => within(item).getByRole('button'))
    expect(cards.map((b) => b.getAttribute('title'))).toContain('Open this game: W 110–100')
    for (const name of ['Overview', 'Offense', 'Defense', 'Players', 'Schedule']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    }
  })

  it('wears the season’s colours on the page, and the league’s for a team with none (D56)', async () => {
    const OKC = { primary: '007ac1', alternate: 'ef3b24' }
    vi.mocked(api.stats.seasons).mockResolvedValue(
      SEASONS.map((x) => ({
        ...x,
        teams: x.teams.map((t) => (t.code === 'OKC' ? { ...t, ...OKC } : t))
      }))
    )
    await openTeams()
    await waitFor(() =>
      expect(teamTokens(OKC)).toContain(pageRoot().style.getPropertyValue('--team'))
    )
    // Seattle's season carries no colour: the page takes the league's.
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '2008' }
    })
    await screen.findByRole('heading', { level: 1, name: 'Seattle SuperSonics' })
    await waitFor(() =>
      expect(teamTokens({ primary: null, alternate: null })).toContain(
        pageRoot().style.getPropertyValue('--team')
      )
    )
  })

  it('keeps the summary above every tab from one read, with the ratings’ caveat', async () => {
    await openTeams()
    const glance = await screen.findByRole('region', { name: 'At a glance' })
    expect(await within(glance).findByText(/Possessions are estimated/)).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Players' }))
    await screen.findByRole('table', { name: 'Players' })
    expect(screen.getByRole('region', { name: 'At a glance' })).toBeTruthy()
    const ratingsReads = vi
      .mocked(api.stats.query)
      // The league's pool of teams, ungrouped (the season-by-season table is its own read).
      .mock.calls.filter(
        ([, q]) => q.entity === 'team' && !q.groupBy && q.metrics.includes('team_ortg')
      )
    expect(ratingsReads).toHaveLength(1)
  })

  it('draws a dash for the record of a team with no games played in scope, and says so', async () => {
    vi.mocked(api.stats.games).mockImplementation((_league, season) =>
      Promise.resolve((GAMES[season] ?? []).filter((g) => !g.played))
    )
    await openTeams()
    expect(await screen.findByText('No games in this scope')).toBeTruthy()
    expect(screen.getByTitle('Record').textContent).toBe('—')
    expect(screen.queryByText('0-0')).toBeNull()
  })

  it('ends the summary’s wait and says so when the season’s games fail to load', async () => {
    vi.mocked(api.stats.games).mockRejectedValue(new Error('The games could not be read.'))
    await openTeams()
    const glance = await screen.findByRole('region', { name: 'At a glance' })
    expect(await within(glance).findByText(/could not be read/)).toBeTruthy()
    expect(glance.getAttribute('aria-busy')).toBe('false')
  })

  it('follows a relocated franchise across seasons, under each season’s name', async () => {
    await openTeams()
    const history = within(await screen.findByRole('table', { name: 'Season by season' }))
    expect(history.getByText('Oklahoma City Thunder')).toBeTruthy()
    expect(history.getByText('Seattle SuperSonics')).toBeTruthy()
    fireEvent.click(history.getByRole('row', { name: /2007-08/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Seattle SuperSonics' })
    ).toBeTruthy()
    expect(await screen.findByText('1-0')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Season' })).toHaveProperty('value', '2008')
  })

  it('says so when the franchise did not play that season', async () => {
    await openTeams()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    expect(await screen.findByText('This franchise did not play in 1994-95.')).toBeTruthy()
    // The franchise stays chosen, under the code of its nearest season.
    expect(screen.getByRole('button', { name: /^Team: / }).getAttribute('data-value')).toBe(
      FRANCHISE
    )
  })

  it('reads a stat tab, and says why one is empty', async () => {
    await openTeams()
    // Offense and Defense are category tabs now (D52), their Key stats open first.
    fireEvent.click(screen.getByRole('tab', { name: 'Offense' }))
    expect(await screen.findByRole('button', { name: /Key stats/ })).toBeTruthy()
    expect((await screen.findAllByText(/among the 1 teams/)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('tab', { name: 'Defense' }))
    expect(
      (await screen.findAllByRole('button', { name: /Shooting allowed/ })).length
    ).toBeGreaterThan(0)
  })

  it('lists the players, and opens one', async () => {
    await openTeams()
    fireEvent.click(screen.getByRole('tab', { name: 'Players' }))
    const players = within(await screen.findByRole('table', { name: 'Players' }))
    expect(players.getByText('Kevin Durant')).toBeTruthy()
    vi.mocked(api.stats.player).mockResolvedValue({
      id: '1',
      name: 'Kevin Durant',
      position: 'F',
      team: null,
      seasons: [2009],
      number: null,
      height: null,
      weight: null,
      birthDate: null,
      school: null
    })
    fireEvent.click(players.getByRole('row', { name: /Kevin Durant/ }))
    expect(await screen.findByRole('heading', { level: 1, name: /Durant/ })).toBeTruthy()
  })

  it('lists the schedule with the record after each game', async () => {
    await openTeams()
    fireEvent.click(screen.getByRole('tab', { name: 'Schedule' }))
    const schedule = within(await screen.findByRole('table', { name: 'Schedule' }))
    expect(schedule.getAllByRole('row')).toHaveLength(4)
    expect(schedule.getByText('1-0')).toBeTruthy()
    expect(schedule.getByText('1-1')).toBeTruthy()
    fireEvent.click(schedule.getByRole('row', { name: /Jan 5/ }))
    await screen.findByRole('complementary', { name: 'Games' })
  })

  it('moves to the next team and to the leaderboards', async () => {
    await openTeams()
    fireEvent.click(screen.getByRole('button', { name: 'Next team' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Los Angeles Lakers' })
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Team leaderboards →' }))
    expect(await screen.findByRole('heading', { name: /team offense leaderboard/ })).toBeTruthy()
  })

  it("opens Trends on the dashboard's team", async () => {
    await openTeams()
    fireEvent.click(screen.getByRole('button', { name: 'Trends →' }))
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Trends' }).getAttribute('aria-selected')).toBe('true')
    )
    expect(document.querySelector('[data-subject]')?.getAttribute('data-subject')).toMatch(/^team:/)
  })
})

/** A statistic's L door on the page (not the rail's), pressed by key: the board it opens. */
async function boardFromADoor(
  which = 'main [data-metric-door]:not([data-rail-metric])'
): Promise<HTMLSelectElement> {
  const door = await waitFor(() => {
    const d = document.querySelector<HTMLElement>(which)
    expect(d).not.toBeNull()
    return d!
  })
  fireEvent.click(door)
  fireEvent.keyDown(document.activeElement!, { key: 'l' })
  return (await screen.findByRole('combobox', { name: 'Totals or rates' })) as HTMLSelectElement
}

// V3 of the review: a team's page sets the mode on show for a statistic's L door with its wrapper.
describe('the board a statistic opens from a team’s page (T1910)', () => {
  // A team's page opens in Totals, and its first figure (the win percentage) reads the same in
  // every mode: per 100 possessions, on a figure that has it, is the mode the shell never picks.
  it('opens it per 100 possessions from the page per 100', async () => {
    await openTeams()
    fireEvent.click(screen.getByRole('radio', { name: 'Per 100' }))
    expect((await boardFromADoor('main [data-metric-door="team_point_diff"]')).value).toBe('per100')
  })
})

describe('the standings', () => {
  const openStandings = async (): Promise<void> => {
    render(
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
      />
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Standings' }))
    await screen.findByRole('heading', { level: 1, name: 'Standings' })
  }

  it('reads the conference table, then the division’s, and opens a team', async () => {
    await openStandings()
    const west = within(await screen.findByRole('table', { name: 'West standings' }))
    expect(west.getByRole('row', { name: /Oklahoma City Thunder/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Division' }))
    const division = within(await screen.findByRole('table', { name: 'Northwest standings' }))
    fireEvent.click(division.getByRole('row', { name: /Oklahoma City Thunder/ }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Oklahoma City Thunder' })
    ).toBeTruthy()
  })

  it('says when they start', async () => {
    await openStandings()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    expect(await screen.findByText('Published standings start in 1995-96.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull())
  })
})
