// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { setLeague } from '@/lib/stats/league'
import { forgetMotion, setLastInput } from '@/lib/motion'
import { INTENSITIES, teamTheme } from '@/lib/teamTheme'
import { StatsApp, type StatsFocus } from '@/screens/stats/StatsApp'
import { LEAGUES } from '@shared/leagues'

const seasonLabel = (season: number): string => LEAGUES.nba.seasonLabel(season)
import type {
  StatsGame,
  StatsOtherCareer,
  StatsQuery,
  StatsResult,
  StatsSeason
} from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'
import { NO_POSITION, NOT_DIVISION_I, OUTSIDE_POOL } from '@/lib/stats/player'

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
      playerGames: vi.fn(() =>
        Promise.resolve({ playerId: '', games: [], draftYear: null, reason: null })
      ),
      views: vi.fn(),
      player: vi.fn(),
      games: vi.fn(),
      game: vi.fn(),
      standings: vi.fn(),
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
      officialCareer: vi.fn(() => Promise.resolve(null)),
      otherCareer: vi.fn(),
      otherPlayers: vi.fn(() => Promise.resolve([])),
      playerIndex: vi.fn(() => Promise.resolve([])),
      // On/off's with-or-without table: left reading, as no test reads it.
      withOrWithout: vi.fn(() => new Promise(() => {}))
    },
    dev: { mode: vi.fn().mockResolvedValue(false), onModeChanged: vi.fn(() => () => {}) }
  }
}))

const BUILT = {
  available: true,
  through: { season: 2026, date: '2026-06-13' },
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
    lastDate: '2026-06-13',
    types: [{ type: 'regular', games: 1230 }],
    teams: [
      { id: '10', code: 'BOS', name: 'Boston', conference: 'east', division: 'atlantic' },
      { id: '20', code: 'LAL', name: 'Los Angeles', conference: 'west', division: 'pacific' }
    ]
  },
  {
    season: 1995,
    firstDate: '1994-11-04',
    lastDate: '1995-06-14',
    types: [{ type: 'regular', games: 1107 }],
    teams: [{ id: '10', code: 'BOS', name: 'Boston', conference: 'east', division: 'atlantic' }]
  }
]

const GAMES: StatsGame[] = [
  {
    id: 'g1',
    season: 2026,
    type: 'regular',
    date: '2026-01-05',
    home: { id: '10', code: 'BOS', name: 'Boston', score: 110 },
    away: { id: '20', code: 'LAL', name: 'Los Angeles', score: 102 },
    played: true,
    hasBox: true,
    overtimes: 0
  },
  {
    id: 'g2',
    season: 2026,
    type: 'regular',
    date: '2026-01-07',
    home: { id: '20', code: 'LAL', name: 'Los Angeles', score: 100 },
    away: { id: '10', code: 'BOS', name: 'Boston', score: 90 },
    played: true,
    hasBox: true,
    overtimes: 1
  }
]

const NAMES = ['Luka Dončić', 'Jayson Tatum']
const reasons = (season: number, m: { firstSeason: number }): string | null =>
  season < m.firstSeason ? `Recorded from ${seasonLabel(m.firstSeason)}.` : null

/** Two players, one line a game. A player filter narrows them; a 1994-95 scope has no plus-minus. */
function answer(q: StatsQuery): StatsResult {
  const season = q.scope.seasons[0]
  const metrics = catalogueFixture().filter((m) => q.metrics.includes(m.id))
  const ids = (q.scope.players ?? ['1', '2']).filter((id) => season !== 2000 || id !== '1')
  const groups: Record<string, string | number>[] = q.groupBy?.includes('game')
    ? [{ game: 'g1' }, { game: 'g2' }]
    : q.groupBy?.includes('season')
      ? [{ season: 2026 }]
      : [{}]
  const rows = ids.flatMap((id) =>
    groups.map((group) => ({
      id,
      name: NAMES[Number(id) - 1],
      team: 'BOS',
      position: 'G',
      group,
      games: q.groupBy?.includes('game') ? 1 : 2,
      values: Object.fromEntries(
        metrics.map((m) => [
          m.id,
          {
            value: season < m.firstSeason ? null : q.groupBy?.includes('game') ? 10 : 20,
            raw: 20,
            sample: 100,
            qualified: true,
            percentile: 80,
            rank: 2
          }
        ])
      )
    }))
  )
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
      reason: reasons(season, m)
    })),
    rows,
    total: rows.length,
    notes: season === 1995 ? ['Plus-minus: starts in 1996-97.'] : [],
    ms: 1
  }
}

/** The links file's answer for a player with no link and nothing known about why. */
const NO_LINK: StatsOtherCareer = {
  league: 'ncaam',
  link: null,
  draft: null,
  source: null,
  seasons: [],
  reason: { kind: 'no-link', text: 'No linked NCAA Men career.' }
}

/** Dončić as if he had a Duke season: ESPN's totals, the NCAA Men not downloaded. */
const LINKED: StatsOtherCareer = {
  league: 'ncaam',
  link: { method: 'id', playerId: '5041939', espnId: 5041939, name: 'Luka Dončić' },
  draft: {
    league: 'nba',
    draftYear: 2025,
    round: 1,
    roundPick: 1,
    overallPick: 1,
    team: 'Dallas Mavericks',
    organization: 'Duke',
    organizationType: 'College/University'
  },
  source: { kind: 'espn', label: "ESPN's season totals, every game" },
  seasons: [
    {
      season: 2025,
      gameType: null,
      teams: ['Duke Blue Devils'],
      teamsInOrder: true,
      games: 37,
      starts: 37,
      minutes: 1134,
      pts: 709,
      reb: 278,
      oreb: 60,
      ast: 155,
      stl: 52,
      blk: 52,
      tov: 78,
      pf: 60,
      fgm: 239,
      fga: 497,
      fg3m: 50,
      fg3a: 130,
      ftm: 181,
      fta: 215
    }
  ],
  reason: null
}

const lastQuery = (): StatsQuery => {
  const calls = vi.mocked(api.stats.query).mock.calls
  return calls[calls.length - 1][1]
}

async function openDashboard(): Promise<void> {
  render(
    <StatsApp
      update={{ status: 'idle' }}
      version="0.1.0"
      onOpenUpdate={() => {}}
      onToggleTheme={() => {}}
    />
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Players' }))
  await screen.findByRole('heading', { level: 1, name: /Dončić/ })
}

beforeEach(() => {
  vi.mocked(api.stats.status).mockResolvedValue(BUILT)
  vi.mocked(api.stats.catalogue).mockResolvedValue(catalogueFixture())
  vi.mocked(api.stats.seasons).mockResolvedValue(SEASONS)
  vi.mocked(api.stats.views).mockResolvedValue([])
  vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(answer(q)))
  vi.mocked(api.stats.game).mockResolvedValue(null)
  vi.mocked(api.stats.games).mockResolvedValue(GAMES)
  vi.mocked(api.stats.otherCareer).mockResolvedValue(NO_LINK)
  vi.mocked(api.stats.player).mockImplementation((_league, id) =>
    Promise.resolve({
      id,
      name: NAMES[Number(id) - 1],
      position: 'G',
      team: { id: '10', code: 'BOS' },
      seasons: [1995, 2026],
      number: '77',
      height: '6-7',
      weight: '230',
      birthDate: 'FEB 28, 1999',
      school: null
    })
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

/** A statistic's L door on the page (not the rail's), pressed by key: the board it opens. */
async function boardFromADoor(): Promise<HTMLSelectElement> {
  const door = await waitFor(() => {
    const d = document.querySelector<HTMLElement>('main [data-metric-door]:not([data-rail-metric])')
    expect(d).not.toBeNull()
    return d!
  })
  fireEvent.click(door)
  fireEvent.keyDown(document.activeElement!, { key: 'l' })
  return (await screen.findByRole('combobox', { name: 'Totals or rates' })) as HTMLSelectElement
}

// V3 of the review: the mode on show goes with a statistic's L door, on the home and on a page. Each
// screen sets it with its own wrapper, so each is checked through the shell.
describe('the board a statistic opens, in the mode on show (T1910)', () => {
  it('opens it in Totals from the home in Totals', async () => {
    render(
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
      />
    )
    fireEvent.click(await screen.findByRole('radio', { name: 'Totals' }))
    expect((await boardFromADoor()).value).toBe('raw')
  })

  it('opens it per game from the home per game', async () => {
    render(
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
      />
    )
    await screen.findByRole('radio', { name: 'Totals' })
    expect((await boardFromADoor()).value).toBe('perGame')
  })

  it('opens it in Totals from a player’s page in Totals', async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('radio', { name: 'Totals' }))
    expect((await boardFromADoor()).value).toBe('raw')
  })
})

// V3 of the review: the shell holds the Glossary's arrival mark and lets it go when the Glossary is
// opened as a screen, from the nav or by its name in the jump box.
describe('the Glossary’s arrival, held by the shell (T1910)', () => {
  const marked = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('[data-glossary-entry][data-arrived]')].map(
      (e) => e.dataset.glossaryEntry!
    )
  async function arrive(): Promise<string> {
    Element.prototype.scrollIntoView = vi.fn()
    await openDashboard()
    const door = await waitFor(() => {
      const d = document.querySelector<HTMLElement>(
        'main [data-metric-door]:not([data-rail-metric])'
      )
      expect(d).not.toBeNull()
      return d!
    })
    fireEvent.click(door)
    fireEvent.keyDown(document.activeElement!, { key: 'g' })
    await screen.findByRole('heading', { name: 'Glossary' })
    await waitFor(() => expect(marked()).toEqual([door.dataset.metricDoor]))
    return door.dataset.metricDoor!
  }

  // V5 of the review: an arrival scrolls to its entry once. Back to the Glossary (a focus from the
  // history) finds the mark still there and leaves the scroll to the shell's restore.
  it('scrolls to the entry once: Back to the Glossary keeps the mark, and scrolls to nothing', async () => {
    const scrolledTo: string[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      const id = this.getAttribute('data-glossary-entry')
      if (id) scrolledTo.push(id)
    })
    const app = (focus: StatsFocus | null): React.JSX.Element => (
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
        focus={focus}
        onLocation={() => {}}
      />
    )
    const { rerender } = render(app(null))
    const nav = (): HTMLElement => screen.getByRole('navigation')
    fireEvent.click(await within(nav()).findByRole('button', { name: 'Players' }))
    await screen.findByRole('heading', { level: 1, name: /Dončić/ })
    const door = await waitFor(() => {
      const d = document.querySelector<HTMLElement>(
        'main [data-metric-door]:not([data-rail-metric])'
      )
      expect(d).not.toBeNull()
      return d!
    })
    const id = door.dataset.metricDoor!
    fireEvent.click(door)
    fireEvent.keyDown(document.activeElement!, { key: 'g' })
    await screen.findByRole('heading', { name: 'Glossary' })
    await waitFor(() => expect(scrolledTo).toEqual([id]))
    expect(marked()).toEqual([id])
    fireEvent.click(within(nav()).getByRole('button', { name: 'Players' }))
    await screen.findByRole('heading', { level: 1, name: /Dončić/ })
    rerender(
      app({
        location: { league: 'nba', screen: 'glossary', team: null, player: null },
        nonce: 1
      })
    )
    await screen.findByRole('heading', { name: 'Glossary' })
    await waitFor(() => expect(marked()).toEqual([id]))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    expect(scrolledTo).toEqual([id])
  }, 30_000)

  it('lets the mark go when the nav’s Glossary is pressed', async () => {
    await arrive()
    fireEvent.click(
      within(screen.getByRole('navigation')).getByRole('button', { name: 'Glossary' })
    )
    await waitFor(() => expect(marked()).toEqual([]))
  }, 30_000)

  it('lets the mark go when the Glossary is opened by its name in the jump box', async () => {
    await arrive()
    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true })
    const input = await waitFor(() => {
      const el = document.querySelector<HTMLInputElement>('[data-jump-box] input')
      expect(el).not.toBeNull()
      return el!
    })
    fireEvent.change(input, { target: { value: 'Glossary' } })
    await waitFor(() =>
      expect(document.querySelector('[data-jump-box] [aria-selected="true"]')?.textContent).toMatch(
        /^Glossary/
      )
    )
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(document.querySelector('[data-jump-box]')).toBeNull())
    expect(screen.getByRole('heading', { name: 'Glossary' })).toBeTruthy()
    await waitFor(() => expect(marked()).toEqual([]))
  }, 30_000)
})

describe('the career strip (T1304.3)', () => {
  it('shows nothing at all for a player with no link and no reason', async () => {
    await openDashboard()
    expect(await screen.findByText('Career by season')).toBeTruthy()
    await waitFor(() => expect(api.stats.otherCareer).toHaveBeenCalledWith('nba', '1'))
    expect(screen.queryByText('College and pro career')).toBeNull()
    // Nor a hint in the header.
    expect(screen.queryByRole('button', { name: /↓$/ })).toBeNull()
  })

  it('carries a hint at the end of the header, which opens the Overview on the strip', async () => {
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED)
    await openDashboard()
    const hint = await screen.findByRole('button', {
      name: 'NCAA Men: Duke Blue Devils, 2024-25 ↓'
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Scoring' }))
    fireEvent.click(hint)
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe('true')
    const strip = await screen.findByRole('region', { name: 'College and pro career' })
    await waitFor(() => expect(document.activeElement).toBe(strip))
    // One read of the links file serves the hint and the strip.
    expect(vi.mocked(api.stats.otherCareer).mock.calls.length).toBe(1)
  })

  it('reads one career under the career table, the source once, and one way to the rest', async () => {
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED)
    await openDashboard()
    const strip = within(await screen.findByRole('table', { name: 'College and pro career' }))
    const rows = strip.getAllByRole('row').map((r) => r.textContent)
    expect(rows[1]).toMatch(/^NCAA Men2024-25Duke Blue Devils3730\.619\.2/)
    expect(rows[2]).toBe('NBA2025Dallas MavericksDrafted: Round 1, pick 1 (1st overall)')
    expect(rows[3]).toMatch(/^NBA, this page2025-26Boston/)
    expect(screen.getByText('NCAA Men seasons from ESPN’s totals, every game.')).toBeTruthy()
    // Not downloaded: the rows open nothing, and the one offer is the league, not the player.
    expect(strip.queryAllByRole('row').filter((r) => r.tagName === 'BUTTON')).toHaveLength(0)
    expect(
      screen.getByRole('button', { name: 'Download NCAA Men for the full profile →' })
    ).toBeTruthy()
  })

  it('gives one line where the data knows why there is no link', async () => {
    vi.mocked(api.stats.otherCareer).mockResolvedValue({
      ...NO_LINK,
      draft: { ...LINKED.draft!, draftYear: 2024, organization: 'Perth Wildcats (Australia)' },
      reason: { kind: 'drafted-abroad', text: 'Drafted from a club.' }
    })
    await openDashboard()
    expect(
      await screen.findByText('Drafted in 2024 from Perth Wildcats (Australia), not a college.')
    ).toBeTruthy()
    expect(screen.queryByRole('table', { name: 'College and pro career' })).toBeNull()
  })
})

describe('the player dashboard', () => {
  it('wears the colours of a traded player’s last team in the season (D56)', async () => {
    const BOS = { primary: '007a33', alternate: 'ba9653' }
    const LAL = { primary: '552583', alternate: 'fdb927' }
    vi.mocked(api.stats.seasons).mockResolvedValue(
      SEASONS.map((x) => ({
        ...x,
        teams: x.teams.map((t) =>
          t.code === 'LAL' ? { ...t, ...LAL } : t.code === 'BOS' ? { ...t, ...BOS } : t
        )
      }))
    )
    // Two teams in the season: Boston in the first game, the Lakers in the second. The season's row
    // names the last, as the engine's does (the team of their latest game in scope).
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = answer(q)
      return Promise.resolve({
        ...a,
        rows: a.rows.map((r) => ({ ...r, team: r.group.game === 'g1' ? 'BOS' : 'LAL' }))
      })
    })
    await openDashboard()
    const root = (): string =>
      (document.querySelector('[data-team-page]') as HTMLElement).style.getPropertyValue('--team')
    const tokens = (pair: typeof BOS): string[] =>
      (['light', 'grey', 'dark'] as const).flatMap((theme) =>
        INTENSITIES.map((i) => teamTheme(pair, 'nba', theme, i).vars['--team'])
      )
    await waitFor(() => expect(tokens(LAL)).toContain(root()))
    expect(tokens(BOS)).not.toContain(root())
    // The game log reads both teams' games.
    fireEvent.click(screen.getByRole('tab', { name: 'Game log' }))
    expect(await screen.findByRole('table', { name: /game log/i })).toBeTruthy()
  })

  it('keeps the summary above another tab from the one read of the Overview', async () => {
    await openDashboard()
    expect(await screen.findByRole('region', { name: 'At a glance' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Game log' }))
    await screen.findByRole('table', { name: /game log/i })
    const glance = screen.getByRole('region', { name: 'At a glance' })
    expect(within(glance).getByText('Points')).toBeTruthy()
    // The position's pool, ungrouped and not narrowed to the player: read once for the page.
    const reads = vi
      .mocked(api.stats.query)
      .mock.calls.filter(
        ([, q]) =>
          q.entity === 'player' &&
          !q.groupBy &&
          !q.scope.players &&
          q.metrics.includes('ts_pct') &&
          q.metrics.includes('usg_pct')
      )
    expect(reads).toHaveLength(1)
  })

  it('rolls the first real headline figure, never the stand-ins drawn while the Overview is read', async () => {
    forgetMotion()
    setLastInput('pointer')
    document.documentElement.dataset.motion = 'full'
    // The Overview's read (the position's pool) held until released.
    let release = (): void => {}
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const pool = q.entity === 'player' && !q.groupBy && !q.scope.players
      if (!pool || !q.metrics.includes('usg_pct')) return Promise.resolve(answer(q))
      return new Promise((resolve) => {
        release = () => resolve(answer(q))
      })
    })
    try {
      await openDashboard()
      // The stand-ins keep the band's place; none rolls, and none claims the figures' reveal.
      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeTruthy())
      expect(document.querySelector('[aria-busy="true"]')?.textContent).toContain('00.0')
      expect(document.querySelectorAll('.m-roll')).toHaveLength(0)
      // So the first real figure is the first claim, and rolls.
      release()
      await waitFor(() => expect(document.querySelectorAll('.m-roll').length).toBeGreaterThan(0))
    } finally {
      delete document.documentElement.dataset.motion
    }
  })

  it('opens on the league’s leader, with the rail, the header and every tab', async () => {
    await openDashboard()
    for (const name of ['Overview', 'Scoring', 'Shooting', 'Playmaking', 'Rebounding', 'Defense']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    }
    expect(screen.getByRole('tab', { name: 'Game log' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Splits' })).toBeTruthy()
    expect(screen.getByText(/#77 · 6-7, 230 lb · Born Feb 28, 1999/)).toBeTruthy()
    const rail = within(screen.getByRole('complementary', { name: 'Players' }))
    // The row's button first; its pick for Compare (T1916) is named for the player too.
    expect(rail.getAllByRole('button', { name: /Jayson Tatum/ })[0]).toBeTruthy()
    expect(await screen.findByText('At a glance')).toBeTruthy()
    expect(await screen.findByText('Career by season')).toBeTruthy()
  })

  it('puts the player in the tray, which opens Compare with them first (T1916)', async () => {
    await openDashboard()
    const toggle = screen.getByRole('button', { name: 'Compare' })
    fireEvent.click(toggle)
    // The header's button is the tray's now: it toggles, and Compare opens from the tray.
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.textContent).toMatch(/In Compare/)
    const tray = within(screen.getByRole('region', { name: /Compare tray/ }))
    fireEvent.click(tray.getByRole('button', { name: 'Compare' }))
    expect(
      (await screen.findByRole('tab', { name: 'Compare' })).getAttribute('aria-selected')
    ).toBe('true')
    const first = document.querySelector('[data-slot="0"]') as HTMLElement
    await waitFor(() => expect(within(first).getByText(/Dončić/)).toBeTruthy())
    fireEvent.click(within(first).getByRole('button', { name: /^Luka Dončić$/ }))
    expect(await screen.findByRole('heading', { level: 1, name: /Dončić/ })).toBeTruthy()
  })

  it('moves to another player from the rail, and not while their answers load', async () => {
    await openDashboard()
    const rail = within(screen.getByRole('complementary', { name: 'Players' }))
    fireEvent.click(rail.getAllByRole('button', { name: /Jayson Tatum/ })[0])
    expect(await screen.findByRole('heading', { level: 1, name: /Tatum/ })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: /Dončić/ })).toBeNull()
  })

  it('says why a stat is empty in a season before it was recorded', async () => {
    await openDashboard()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    // Defense is a category tab now (D52): its Key stats open, deflections and contests among them.
    fireEvent.click(await screen.findByRole('tab', { name: 'Defense' }))
    expect(await screen.findByRole('button', { name: /Key stats/ })).toBeTruthy()
    // Its reasons said once under the section (T1917), and each line keeping its own for the pointer
    // and the screen reader.
    const R = 'Recorded from 2016-17.'
    await waitFor(() =>
      expect(document.querySelector('[data-page-section="key"] [data-shared-reason]')).toBeTruthy()
    )
    const key = document.querySelector('[data-page-section="key"]') as HTMLElement
    const said = [...key.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent ?? '')
    expect(said.filter((s) => s.endsWith(R))).toHaveLength(1)
    const own = key.querySelector(`[data-metric="deflections"] [title="${R}"]`) as HTMLElement
    expect(own.querySelector('.sr-only')?.textContent).toBe(R)
  })

  it('leaves out of the Overview a note its rankings already say, and keeps the others', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = answer(q)
      return Promise.resolve(
        a.notes.length > 0 ? { ...a, notes: [...a.notes, 'Points: from the box scores.'] } : a
      )
    })
    await openDashboard()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    // Plus-minus has no value in 1994-95 and its line says why: the note restating it goes. Points
    // has a value, so its note is the only place it is said and stays.
    expect(await screen.findByText('Points: from the box scores.')).toBeTruthy()
    expect(screen.queryByText('Plus-minus: starts in 1996-97.')).toBeNull()
  })

  it('says so when the player did not play in the scope, and keeps their career', async () => {
    await openDashboard()
    vi.mocked(api.stats.query).mockImplementation((_league, q) =>
      Promise.resolve(q.limit === 1 ? { ...answer(q), rows: [] } : answer(q))
    )
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    expect(await screen.findByText(/played no games in 1994-95/)).toBeTruthy()
    expect(await screen.findByText('Career by season')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Shooting' }))
    expect(screen.queryByText('Efficiency')).toBeNull()
  })

  it('says so when a career has no games of the type, and draws no empty table', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) =>
      Promise.resolve(q.limit === 100 ? { ...answer(q), rows: [] } : answer(q))
    )
    await openDashboard()
    expect(await screen.findByText('No games in regular season in any season.')).toBeTruthy()
    expect(screen.getByText('Career by season')).toBeTruthy()
  })

  it('reads every game of the log, with its total, and opens a game', async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('tab', { name: 'Game log' }))
    const log = within(await screen.findByRole('table', { name: 'Game log' }))
    expect(log.getByRole('row', { name: /Jan 7/ })).toBeTruthy()
    expect(log.getByRole('row', { name: /Jan 5/ })).toBeTruthy()
    expect(log.getByText('W 110–102')).toBeTruthy()
    expect(log.getByText('L 90–100 OT')).toBeTruthy()
    expect(log.getByText('Total')).toBeTruthy()
    expect(screen.queryByText(/do not add up/)).toBeNull()
    fireEvent.click(log.getByRole('row', { name: /Jan 7/ }))
    await screen.findByRole('complementary', { name: 'Games' })
  })

  it('asks the engine for each split, scoped to the player', async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('tab', { name: 'Splits' }))
    expect(await screen.findByText('Where')).toBeTruthy()
    expect(screen.getByRole('table', { name: 'By opponent' })).toBeTruthy()
    const asked = vi.mocked(api.stats.query).mock.calls.map(([, q]) => q)
    expect(asked.some((q) => q.scope.home === true && q.scope.players?.[0] === '1')).toBe(true)
  })

  it('changes the mode across the tab', async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('radio', { name: 'Totals' }))
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
  })

  it('opens the leaderboards from the dashboard, and a name opens the dashboard', async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Player leaderboards →' }))
    expect(await screen.findByRole('heading', { name: /player leaderboard/ })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Jayson Tatum' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Tatum/ })).toBeTruthy()
  })

  it("opens Trends on the dashboard's player", async () => {
    await openDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Trends →' }))
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Trends' }).getAttribute('aria-selected')).toBe('true')
    )
    expect(document.querySelector('[data-subject]')?.getAttribute('data-subject')).toMatch(
      /^player:/
    )
  })
})

describe('the same player across leagues (T1304.4)', () => {
  /** NCAA Men downloaded and built, beside the NBA. */
  const BOTH = {
    decided: true,
    freeBytes: null,
    leagues: (['nba', 'ncaam'] as const).map((league) => ({
      league,
      on: true,
      hasFile: true,
      fileBytes: 1,
      hasData: true,
      roomNeeded: 0
    }))
  }
  /** Dončić's Duke season in Metis's own lines, the NCAA Men downloaded. */
  const LINKED_HERE: StatsOtherCareer = {
    ...LINKED,
    source: { kind: 'metis', label: "Metis's own season lines" },
    seasons: LINKED.seasons.map((s) => ({ ...s, gameType: 'regular' }))
  }

  afterEach(() => {
    vi.mocked(api.stats.onChanged).mockImplementation(() => () => {})
    // A switch as before moves the whole app to the other league; the next test starts on the NBA.
    setLeague('nba')
    vi.mocked(api.leagues.downloads).mockResolvedValue({
      decided: true,
      leagues: [],
      freeBytes: null
    })
  })

  async function openWith(onOpenPage: (l: unknown) => void): Promise<void> {
    render(
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
        onOpenPage={onOpenPage}
      />
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Players' }))
    await screen.findByRole('heading', { level: 1, name: /Dončić/ })
  }

  it('opens the player’s page in the paired league from the league menu, once the link is in', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(BOTH)
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED_HERE)
    const onOpenPage = vi.fn()
    await openWith(onOpenPage)
    await screen.findByRole('button', { name: /^NCAA Men: Duke Blue Devils/ })
    fireEvent.keyDown(screen.getByRole('button', { name: 'League: NBA' }), { key: 'Enter' })
    const item = await screen.findByRole('menuitemradio', { name: /^NCAA Men/ })
    // The item says where it goes, in its second line's place.
    await waitFor(() => expect(item.textContent).toContain('Luka Dončić’s page'))
    expect(item.textContent).not.toContain('National Collegiate')
    fireEvent.click(item)
    expect(onOpenPage).toHaveBeenCalledWith({
      league: 'ncaam',
      screen: 'player',
      team: null,
      player: { id: '5041939', position: null },
      season: 2025,
      playerTab: 'overview'
    })
  })

  it('keeps the menu as it was where the paired league is not downloaded', async () => {
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED)
    const onOpenPage = vi.fn()
    await openWith(onOpenPage)
    await screen.findByRole('button', { name: /^NCAA Men: Duke Blue Devils/ })
    fireEvent.keyDown(screen.getByRole('button', { name: 'League: NBA' }), { key: 'Enter' })
    const item = await screen.findByRole('menuitemradio', { name: /^NCAA Men/ })
    expect(item.textContent).not.toContain('Dončić')
    fireEvent.click(item)
    expect(onOpenPage).not.toHaveBeenCalled()
    // The league switches as it always has.
    expect(await screen.findByRole('button', { name: 'League: NCAA Men' })).toBeTruthy()
  })

  it('lists a search’s players of the paired league below the league’s own, labelled', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(BOTH)
    vi.mocked(api.stats.otherPlayers).mockResolvedValue([
      {
        league: 'ncaam',
        playerId: '105',
        name: 'Thomas Sorber',
        lastSeason: 2025,
        team: 'Georgetown Hoyas'
      },
      { league: 'ncaam', playerId: '106', name: 'Luka Tatum', lastSeason: 2024, team: null }
    ])
    const onOpenPage = vi.fn()
    await openWith(onOpenPage)
    const rail = screen.getByRole('complementary', { name: 'Players' })
    const input = within(rail).getByRole('textbox', { name: 'Search players' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'tatum' } })
    const group = await within(rail).findByRole('group', { name: 'NCAA Men · No NBA games' })
    // The league's own Jayson Tatum first, ranked; the other league's below, never ranked.
    const buttons = within(rail)
      .getAllByRole('button')
      .map((b) => b.textContent ?? '')
      .filter((t) => t.includes('Tatum'))
    expect(buttons[0]).toMatch(/Jayson Tatum/)
    expect(buttons[1]).toBe('Luka TatumNCAA Men2023-24')
    fireEvent.click(within(group).getByRole('button', { name: /Luka Tatum/ }))
    expect(onOpenPage).toHaveBeenCalledWith(
      expect.objectContaining({ league: 'ncaam', player: { id: '106', position: null } })
    )
    // Read once, when the search was first used.
    expect(api.stats.otherPlayers).toHaveBeenCalledTimes(1)
    expect(api.stats.otherPlayers).toHaveBeenCalledWith('nba')
  })

  it('opens the draft row in the player’s Profile tab', async () => {
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED)
    const onOpenPage = vi.fn()
    await openWith(onOpenPage)
    const strip = within(await screen.findByRole('table', { name: 'College and pro career' }))
    const titled = (start: string): HTMLElement | undefined =>
      strip.getAllByRole('row').find((r) => r.getAttribute('title')?.startsWith(start))
    const draft = titled('NBA draft 2025')
    expect(draft?.tagName).toBe('BUTTON')
    expect(draft?.getAttribute('title')).toMatch(/: open Luka Dončić’s NBA profile$/)
    fireEvent.click(draft!)
    expect(onOpenPage).toHaveBeenCalledWith({
      league: 'nba',
      screen: 'player',
      team: null,
      player: { id: '1', position: null },
      playerTab: 'profile'
    })
    // The college season, with NCAA Men not downloaded, still opens nothing.
    expect(titled('NCAA Men 2024-25')?.tagName).toBe('DIV')
  })

  it('says the paired league is loading until its tables are built, then opens it (T1304.5)', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(BOTH)
    let ncaamBuilt = false
    vi.mocked(api.stats.status).mockImplementation((league) =>
      Promise.resolve(league === 'ncaam' && !ncaamBuilt ? { ...BUILT, builtAt: null } : BUILT)
    )
    const listeners: ((league: 'nba' | 'ncaam') => void)[] = []
    vi.mocked(api.stats.onChanged).mockImplementation((fn) => {
      listeners.push(fn as (league: 'nba' | 'ncaam') => void)
      return () => {}
    })
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED)
    const onOpenPage = vi.fn()
    await openWith(onOpenPage)
    const table = await screen.findByRole('table', { name: 'College and pro career' })
    // Turned on, no tables yet: the source said, the rows open nothing, and no offer to download.
    expect(await screen.findByText('NCAA Men is loading. Its own lines follow.')).toBeTruthy()
    const rowOf = (start: string): HTMLElement | undefined =>
      within(table)
        .getAllByRole('row')
        .find((r) => r.getAttribute('title')?.startsWith(start))
    expect(rowOf('NCAA Men 2024-25')?.tagName).toBe('DIV')
    expect(screen.queryByRole('button', { name: /^Download NCAA Men/ })).toBeNull()
    // The menu switches as before, and its note says why.
    fireEvent.keyDown(screen.getByRole('button', { name: 'League: NBA' }), { key: 'Enter' })
    const item = await screen.findByRole('menuitemradio', { name: /^NCAA Men/ })
    expect(item.textContent).toContain('No tables yet')
    expect(item.textContent).not.toContain('Dončić')
    fireEvent.keyDown(item, { key: 'Escape' })
    // Built: the league's lines read from Metis, and its rows open its page.
    ncaamBuilt = true
    vi.mocked(api.stats.otherCareer).mockResolvedValue(LINKED_HERE)
    listeners.forEach((fn) => fn('ncaam'))
    await waitFor(() =>
      expect(screen.queryByText('NCAA Men is loading. Its own lines follow.')).toBeNull()
    )
    await waitFor(() => expect(rowOf('Open Luka Dončić’s NCAA Men page')?.tagName).toBe('BUTTON'))
    expect(screen.getByRole('table', { name: 'College and pro career' })).toBe(table)
  })

  it('changes the menu’s second line in place when the link arrives with the menu open', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(BOTH)
    let arrive: (career: StatsOtherCareer) => void = () => {}
    vi.mocked(api.stats.otherCareer).mockReturnValue(
      new Promise<StatsOtherCareer>((resolve) => {
        arrive = resolve
      })
    )
    await openWith(vi.fn())
    fireEvent.keyDown(screen.getByRole('button', { name: 'League: NBA' }), { key: 'Enter' })
    const item = await screen.findByRole('menuitemradio', { name: /^NCAA Men/ })
    const lines = (): string[] =>
      [...item.querySelectorAll('span.flex-col > span')].map((s) => s.textContent ?? '')
    expect(lines()).toEqual(['NCAA Men', LEAGUES.ncaam.fullName])
    const classes = item.className
    arrive(LINKED_HERE)
    await waitFor(() => expect(lines()).toEqual(['NCAA Men', 'Luka Dončić’s page']))
    // The same item, not a new one, with the same box: its height is set by its class (h-12) and
    // the second line keeps its one-line truncation.
    expect(screen.getByRole('menuitemradio', { name: /^NCAA Men/ })).toBe(item)
    expect(item.className).toBe(classes)
    expect(item.className).toContain('h-12')
    expect(item.querySelector('span.flex-col > span:last-child')?.className).toContain('truncate')
  })
})

describe('the search beyond the ranked rows (T1304.5)', () => {
  const INDEX = [
    { id: '1', name: 'Luka Dončić', lastSeason: 2026, team: 'BOS' },
    { id: '2', name: 'Jayson Tatum', lastSeason: 2026, team: 'BOS' },
    { id: '8', name: 'Jay Tatum Jr', lastSeason: 2026, team: 'LAL' },
    { id: '7', name: 'Old Tatum', lastSeason: 1995, team: 'BOS' }
  ]
  const BOTH = {
    decided: true,
    freeBytes: null,
    leagues: (['nba', 'ncaam'] as const).map((league) => ({
      league,
      on: true,
      hasFile: true,
      fileBytes: 1,
      hasData: true,
      roomNeeded: 0
    }))
  }

  beforeEach(() => {
    vi.mocked(api.stats.otherPlayers).mockResolvedValue([])
    // The index's players have pages: their names are the index's.
    vi.mocked(api.stats.player).mockImplementation((_league, id) =>
      Promise.resolve({
        id,
        name: INDEX.find((p) => p.id === id)?.name ?? 'Nobody',
        position: 'G',
        team: { id: '10', code: 'BOS' },
        seasons: [2026],
        number: null,
        height: null,
        weight: null,
        birthDate: null,
        school: null
      })
    )
  })

  afterEach(() => {
    setLeague('nba')
    vi.mocked(api.leagues.downloads).mockResolvedValue({
      decided: true,
      leagues: [],
      freeBytes: null
    })
    vi.mocked(api.stats.otherPlayers).mockResolvedValue([])
  })

  async function search(text: string, onOpenPage = vi.fn()): Promise<HTMLElement> {
    vi.mocked(api.stats.playerIndex).mockResolvedValue(INDEX)
    render(
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
        onOpenPage={onOpenPage}
      />
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Players' }))
    await screen.findByRole('heading', { level: 1, name: /Dončić/ })
    const rail = screen.getByRole('complementary', { name: 'Players' })
    const input = within(rail).getByRole('textbox', { name: 'Search players' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: text } })
    return rail
  }

  it('lists every player of the league by that name, the unranked below the ranked', async () => {
    const onOpenPage = vi.fn()
    const rail = await search('tatum', onOpenPage)
    const group = await within(rail).findByRole('group', { name: 'Not ranked here' })
    const names = within(rail)
      .getAllByRole('button')
      .map((b) => b.textContent ?? '')
      .filter((t) => t.includes('Tatum'))
    expect(names[0]).toMatch(/Jayson Tatum/)
    expect(names.slice(1)).toEqual(['Jay Tatum JrLAL · 2025-26', 'Old TatumBOS · 1994-95'])
    // Another season's player opens their page in that season.
    fireEvent.click(within(group).getByRole('button', { name: 'Open Old Tatum’s page, 1994-95' }))
    expect(onOpenPage).toHaveBeenCalledWith({
      league: 'nba',
      screen: 'player',
      team: null,
      player: { id: '7', position: null },
      season: 1995
    })
    // One in the season on screen is a move within the rail.
    fireEvent.click(within(group).getByRole('button', { name: /Jay Tatum Jr/ }))
    await waitFor(() => expect(api.stats.player).toHaveBeenCalledWith('nba', '8'))
    expect(onOpenPage).toHaveBeenCalledTimes(1)
    // Read once, when the search was first used.
    expect(api.stats.playerIndex).toHaveBeenCalledTimes(1)
  })

  it('finds a player the ranked rows do not hold, and says nobody only when nobody is found', async () => {
    const rail = await search('old t')
    expect(await within(rail).findByRole('button', { name: /Old Tatum/ })).toBeTruthy()
    expect(within(rail).queryByText('No player by that name.')).toBeNull()
    fireEvent.change(within(rail).getByRole('textbox', { name: 'Search players' }), {
      target: { value: 'zzz' }
    })
    expect(await within(rail).findByText('No player by that name.')).toBeTruthy()
  })

  it('reaches the unranked and the other league’s rows with the keys, and Enter opens them', async () => {
    vi.mocked(api.leagues.downloads).mockResolvedValue(BOTH)
    vi.mocked(api.stats.otherPlayers).mockResolvedValue([
      { league: 'ncaam', playerId: '106', name: 'Luka Tatum', lastSeason: 2024, team: null }
    ])
    const onOpenPage = vi.fn()
    const rail = await search('tatum', onOpenPage)
    await within(rail).findByRole('group', { name: 'NCAA Men · No NBA games' })
    await within(rail).findByRole('group', { name: 'Not ranked here' })
    const resting = (): string | null =>
      rail.querySelector('[data-cursor="true"]')?.getAttribute('aria-label') ?? null
    // From the search box, ↓ selects the first ranked row, as a step in the rail does.
    const input = within(rail).getByRole('textbox', { name: 'Search players' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    await screen.findByRole('heading', { level: 1, name: /Tatum/ })
    expect(resting()).toBeNull()
    // J is a letter in the box, a step in the rail.
    fireEvent.keyDown(input, { key: 'j' })
    expect(resting()).toBeNull()
    fireEvent.keyDown(rail, { key: 'j' })
    expect(resting()).toBe('Open Jay Tatum Jr’s page, 2025-26')
    fireEvent.keyDown(rail, { key: 'ArrowDown' })
    expect(resting()).toBe('Open Old Tatum’s page, 1994-95')
    fireEvent.keyDown(rail, { key: 'ArrowDown' })
    expect(resting()).toBe('Open Luka Tatum’s NCAA Men page, 2023-24')
    // The last row holds.
    fireEvent.keyDown(rail, { key: 'ArrowDown' })
    expect(resting()).toBe('Open Luka Tatum’s NCAA Men page, 2023-24')
    // A step rests on a row and opens nothing; Enter opens it.
    expect(onOpenPage).not.toHaveBeenCalled()
    fireEvent.keyDown(rail, { key: 'Enter' })
    expect(onOpenPage).toHaveBeenCalledWith(
      expect.objectContaining({ league: 'ncaam', player: { id: '106', position: null } })
    )
    // Back up with K: the unranked row, then Enter from the search box opens it too.
    fireEvent.keyDown(rail, { key: 'k' })
    fireEvent.keyDown(rail, { key: 'k' })
    expect(resting()).toBe('Open Jay Tatum Jr’s page, 2025-26')
    fireEvent.keyDown(input, { key: 'Enter' })
    await screen.findByRole('heading', { level: 1, name: /Jr/ })
    // Up past the unranked rows selects the ranked row again.
    fireEvent.keyDown(rail, { key: 'k' })
    await screen.findByRole('heading', { level: 1, name: /Jayson/ })
    expect(resting()).toBeNull()
  })
})

describe('a college player outside the pool the rankings read', () => {
  /**
   * The guards' pool, cut at 1,000 by minutes: in 2025-26 it is cut (a total above the rows read)
   * without Dončić, in 1994-95 it holds him.
   */
  function cut(q: StatsQuery): StatsResult {
    const a = answer(q)
    const pool = !q.scope.players && q.scope.positions?.includes('G') && q.limit === 1000
    if (!pool || q.scope.seasons[0] !== 2026) return a
    const rows = Array.from({ length: 1000 }, (_, i) => ({ ...a.rows[1], id: `f${i}` }))
    return { ...a, rows, total: 1001 }
  }
  /** The page's read of the player alone: one row, unranked, ungrouped and unsorted (`ownQuery`). */
  const own = (q: StatsQuery): boolean =>
    q.ranks === false && q.scope.players?.[0] === '1' && q.limit === 1 && !q.groupBy && !q.sort
  const ownReads = (season: number): StatsQuery[] =>
    vi
      .mocked(api.stats.query)
      .mock.calls.map(([, q]) => q)
      .filter((q) => own(q) && q.scope.seasons[0] === season)
  const visible = (text: string): Element[] =>
    [...document.querySelectorAll('[data-glance] [data-shared-reason]')].filter(
      (e) => e.textContent === text
    )
  const dashes = (): number =>
    [...document.querySelectorAll('[data-glance] [data-metric]')].filter((e) =>
      e.textContent?.includes('—')
    ).length

  beforeEach(() => setLeague('ncaam'))
  afterEach(() => setLeague('nba'))

  it('reads their own figures, says once why they are not ranked, and never shows dashes first', async () => {
    let release = (): void => {}
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      if (own(q))
        return new Promise((resolve) => {
          release = () => resolve(cut(q))
        })
      return Promise.resolve(cut(q))
    })
    await openDashboard()
    await waitFor(() => expect(ownReads(2026).length).toBeGreaterThan(0))
    // Their own read is out: the pool's answer, without them, is not drawn as dashes meanwhile.
    expect(dashes()).toBe(0)
    expect(ownReads(2026)[0].rankAmong).toBeUndefined()
    release()
    await waitFor(() => expect(visible(OUTSIDE_POOL)).toHaveLength(1))
    expect(dashes()).toBe(0)
    // Each line keeps the reason for the pointer and the screen reader, with no bar.
    const pts = document.querySelector('[data-glance] [data-metric="pts"]') as HTMLElement
    expect(pts.querySelector('.sr-only')?.textContent).toBe(OUTSIDE_POOL)
    // No bar and no rank: no caption saying what they are among.
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
    expect(screen.queryByText(/^Among .* qualified/)).toBeNull()

    // 1994-95: inside the pool, ranked, and nothing more is read for them.
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    await waitFor(() =>
      expect(document.querySelector('[data-glance] [data-shared-reason]')).toBeNull()
    )
    await waitFor(() =>
      expect(document.querySelectorAll('[data-glance] [data-metric]').length).toBeGreaterThan(0)
    )
    expect(ownReads(1995)).toHaveLength(0)
    expect(screen.getByText(/^Bar: percentile among/)).toBeTruthy()
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()

    // Back to 2025-26: outside again, their own read kept, so straight to their figures.
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '2026' }
    })
    await waitFor(() => expect(visible(OUTSIDE_POOL)).toHaveLength(1))
    expect(dashes()).toBe(0)
  })

  const outsideOnce = async (): Promise<void> =>
    waitFor(() => expect(visible(OUTSIDE_POOL)).toHaveLength(1))

  it('heads their own figures "Key figures", and keeps a note on a figure with a value', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = cut(q)
      const pool = !q.scope.players && q.scope.positions?.includes('G') && q.limit === 1000
      return Promise.resolve(pool ? { ...a, notes: ['Points: as of the last game in scope.'] } : a)
    })
    await openDashboard()
    await outsideOnce()
    expect(await screen.findByText('Key figures')).toBeTruthy()
    expect(screen.queryByText('Percentile rankings')).toBeNull()
    // Their Points line has a value and says "Not ranked here", not its coverage: the note stays.
    expect(screen.getByText('Points: as of the last game in scope.')).toBeTruthy()
  })

  it('says a failed own read as an error, never the pool’s dashes with no reason', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) =>
      own(q) ? Promise.reject(new Error('The read failed.')) : Promise.resolve(cut(q))
    )
    await openDashboard()
    expect(await screen.findByText(/The read failed\./)).toBeTruthy()
    expect(dashes()).toBe(0)
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
  })

  it('says they played no games where their own read has no row for them', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) =>
      Promise.resolve(own(q) ? { ...cut(q), rows: [], total: 0 } : cut(q))
    )
    await openDashboard()
    expect(await screen.findByText(/played no games in/)).toBeTruthy()
    expect(dashes()).toBe(0)
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()
  })

  it('says nothing of a cut where the pool holds exactly 1,000 and was not cut', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = cut(q)
      return Promise.resolve(a.rows.length === 1000 ? { ...a, total: 1000 } : a)
    })
    await openDashboard()
    await waitFor(() =>
      expect(document.querySelectorAll('[data-glance] [data-metric]').length).toBeGreaterThan(0)
    )
    // Their own read has a position and the pool was not cut: nothing establishes a reason. Their
    // figures are shown all the same (D2), unranked, with no caption, no reason and no empty track
    // on a line that qualifies.
    await waitFor(() => expect(ownReads(2026).length).toBeGreaterThan(0))
    await waitFor(() => expect(dashes()).toBe(0))
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()
    expect(screen.queryByText(NO_POSITION)).toBeNull()
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
    expect(document.querySelectorAll('[data-glance] [data-below-sample]')).toHaveLength(0)
    expect(document.querySelector('[data-glance] [data-shared-reason]')).toBeNull()
  })

  it('says a player of a team outside Division I is read by no ranking, never the cut (D1)', async () => {
    // Their team is not among the season's teams, which list Division I alone: no pool holds them.
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = cut(q)
      return Promise.resolve(
        own(q) ? { ...a, rows: a.rows.map((r) => ({ ...r, team: 'BLM' })) } : a
      )
    })
    await openDashboard()
    await waitFor(() => expect(visible(NOT_DIVISION_I)).toHaveLength(1))
    expect(dashes()).toBe(0)
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
  })

  it('reads them again in another mode, still outside, with no dashes between', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(cut(q)))
    await openDashboard()
    await outsideOnce()
    fireEvent.click(screen.getByRole('radio', { name: 'Totals' }))
    await waitFor(() => expect(ownReads(2026).some((q) => q.transform === 'raw')).toBe(true))
    await outsideOnce()
    expect(dashes()).toBe(0)
  })

  it('drops an own read that lands after the season changed', async () => {
    let release = (): void => {}
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      if (own(q) && q.scope.seasons[0] === 2026)
        return new Promise((resolve) => {
          release = () => resolve(cut(q))
        })
      return Promise.resolve(cut(q))
    })
    await openDashboard()
    await waitFor(() => expect(ownReads(2026).length).toBeGreaterThan(0))
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    await waitFor(() => expect(screen.getByText(/^Bar: percentile among/)).toBeTruthy())
    release()
    // 1994-95 stays as it is: in the pool, ranked, with nothing said of a cut.
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()
    expect(screen.getByText(/^Bar: percentile among/)).toBeTruthy()
  })

  it('reads a player with no position on record alone, and says so once', async () => {
    // Their season row has no position, so the guards' pool (their position from their profile) never
    // holds them, cut or not.
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = answer(q)
      const rows = a.rows.map((r) => (r.id === '1' ? { ...r, position: null } : r))
      const pool = !q.scope.players && q.scope.positions?.includes('G')
      // Pinned not cut: the reason is the position the pool was read by, not the cut.
      const read = pool ? rows.filter((r) => r.id !== '1') : rows
      return Promise.resolve({ ...a, rows: read, total: read.length })
    })
    await openDashboard()
    await waitFor(() => expect(visible(NO_POSITION)).toHaveLength(1))
    expect(ownReads(2026).length).toBeGreaterThan(0)
    expect(dashes()).toBe(0)
    expect(screen.queryByText(OUTSIDE_POOL)).toBeNull()
    expect(screen.queryByText(/^Bar: percentile among/)).toBeNull()
  })

  it('reads them alone on On/off too', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(cut(q)))
    await openDashboard()
    fireEvent.click(await screen.findByRole('tab', { name: 'On/off' }))
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('main [data-shared-reason]')].some(
          (e) => e.textContent === OUTSIDE_POOL && !e.closest('[data-glance]')
        )
      ).toBe(true)
    )
    expect(screen.queryByText(/^Percentiles and ranks among/)).toBeNull()
  })

  it('reads them alone on a category tab too, the reason said once under a section', async () => {
    vi.mocked(api.stats.query).mockImplementation((_league, q) => Promise.resolve(cut(q)))
    await openDashboard()
    fireEvent.click(await screen.findByRole('tab', { name: 'Scoring' }))
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('[data-page-section] [data-shared-reason]')].some(
          (e) => e.textContent === OUTSIDE_POOL
        )
      ).toBe(true)
    )
    expect(screen.queryByText(/^Percentiles and ranks among/)).toBeNull()
  })
})
