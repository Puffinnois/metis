// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { StatsApp } from '@/screens/stats/StatsApp'
import type {
  LeaderboardBoard,
  StatsQuery,
  StatsResult,
  StatsSeason,
  StatsView
} from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'
import { slow } from '../../fixtures/timeouts'
import { createSessionStore, SessionContext } from '@/lib/stats/session'
import { sessionFromPlace } from '@/lib/places'
import { resetUndo, TOAST_MS } from '@/lib/undo'
import { resetViewLinks } from '@/lib/stats/viewLinks'
import { forgetKept, keepNothing } from '@/lib/stats/kept'
import { setLeague, useLeague } from '@/lib/stats/league'
import { UndoToast } from '@/components/UndoToast'
import { pushUndo, undoLast, useUndoHandler } from '@/lib/undo'
import { FiltersControl } from '@/components/stats/FiltersControl'
import type { StatsFocus } from '@/screens/stats/StatsApp'
import type { NavLocation } from '@/lib/navHistory'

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
      player: vi.fn(),
      games: vi.fn(),
      standings: vi.fn(),
      // The player page on the way to its leaderboard asks for it once its own reads are in.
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
      views: vi.fn(),
      saveView: vi.fn(),
      deleteView: vi.fn(),
      exportCsv: vi.fn()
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
    types: [
      { type: 'regular', games: 1230 },
      { type: 'playoffs', games: 85 }
    ],
    teams: [
      { id: '1610612738', code: 'BOS', name: 'Boston', conference: 'east', division: 'atlantic' }
    ]
  },
  {
    season: 1995,
    firstDate: '1994-11-04',
    lastDate: '1995-06-14',
    types: [{ type: 'regular', games: 1107 }],
    teams: []
  }
]

/** Every metric asked for, reading 12, for two players and a reason for what the season lacks. */
function answer(q: StatsQuery): StatsResult {
  const season = q.scope.seasons[0]
  const metrics = catalogueFixture().filter((m) => q.metrics.includes(m.id))
  const rows = ['Luka Dončić', 'Jayson Tatum'].map((name, i) => ({
    id: String(i + 1),
    name,
    team: 'BOS',
    position: 'G',
    group: {},
    games: 70,
    values: Object.fromEntries(
      metrics.map((m) => [
        m.id,
        {
          value: season < m.firstSeason ? null : 12 - i,
          raw: 12,
          sample: 100,
          qualified: true,
          percentile: 90 - i * 50,
          rank: i + 1
        }
      ])
    )
  }))
  return {
    grain: 'season',
    columns: metrics.map((m) => ({
      id: m.id,
      label: m.label,
      short: m.short,
      unit: m.unit,
      decimals: m.decimals,
      direction: m.direction,
      seasons: season < m.firstSeason ? [] : [season],
      reason: season < m.firstSeason ? 'Recorded from 1996-97.' : null
    })),
    rows,
    total: rows.length,
    notes: [],
    ms: 3
  }
}

function renderApp(): void {
  render(
    <StatsApp
      update={{ status: 'idle' }}
      version="0.1.0"
      onOpenUpdate={() => {}}
      onToggleTheme={() => {}}
    />
  )
}

/**
 * A part of the board's line (T1915), opened if it is not: its controls are the board's as before.
 */
async function inPart(label: string): Promise<void> {
  if (document.querySelector(`[role="dialog"][aria-label="${label}"]`)) return
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${label}: `) }))
  await screen.findByRole('dialog', { name: label })
}

const lastQuery = (): StatsQuery => vi.mocked(api.stats.query).mock.lastCall![1]

/** The home's boards end on a team's: this is the last one a player board asked. */
const lastPlayerQuery = (): StatsQuery =>
  vi
    .mocked(api.stats.query)
    .mock.calls.map(([, q]) => q)
    .filter((q) => q.entity === 'player')
    .at(-1)!

beforeEach(() => {
  // These tests follow each query the board asks; a step back would be answered from what the
  // renderer keeps (T1909) and ask nothing. kept.test.ts and the re-reading test cover the keeping.
  keepNothing()
  vi.mocked(api.stats.status).mockResolvedValue(BUILT)
  vi.mocked(api.stats.catalogue).mockResolvedValue(catalogueFixture())
  vi.mocked(api.stats.seasons).mockResolvedValue(SEASONS)
  vi.mocked(api.stats.views).mockResolvedValue([])
  vi.mocked(api.stats.query).mockReset()
  vi.mocked(api.stats.query).mockImplementation(async (_league, q) => answer(q))
  vi.mocked(api.stats.games).mockResolvedValue([])
  vi.mocked(api.stats.standings).mockResolvedValue([])
  vi.mocked(api.stats.player).mockImplementation(async (_league, id) => ({
    id,
    name: 'Luka Dončić',
    position: 'G',
    team: null,
    seasons: [2026],
    number: null,
    height: null,
    weight: null,
    birthDate: null,
    school: null
  }))
})

afterEach(() => {
  cleanup()
  resetUndo()
  resetViewLinks()
  setLeague('nba')
})

/**
 * The league's saved views as metis.db keeps them: a save of a name replaces it (its id and creation
 * kept, its time new), a deletion takes it out, and a new view takes the highest id plus one, as
 * SQLite gives it, so a deleted view's id is given again. Returns the list as it stands.
 */
function viewStore(initial: StatsView[]): () => StatsView[] {
  let saved = [...initial]
  let tick = 0
  vi.mocked(api.stats.views).mockImplementation(async () => saved)
  vi.mocked(api.stats.deleteView).mockImplementation(async (_l, id) => {
    saved = saved.filter((v) => v.id !== id)
  })
  vi.mocked(api.stats.saveView).mockImplementation(async (_l, name, b) => {
    const was = saved.find((x) => x.name.toLowerCase() === name.toLowerCase())
    const at = `t${++tick}`
    const id = was?.id ?? Math.max(49, ...saved.map((x) => x.id)) + 1
    const v = { id, name, board: b, createdAt: was?.createdAt ?? at, updatedAt: at }
    saved = [...saved.filter((x) => x !== was), v]
    return v
  })
  return () => saved
}

describe('the home', () => {
  it('shows eight boards, per game, and a leader', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Leaderboards' })).toBeTruthy()
    for (const title of ['Points', 'Rebounds', 'Assists', 'Net rating']) {
      expect(await screen.findByText(title)).toBeTruthy()
    }
    await waitFor(() => expect(screen.getAllByText('Luka Dončić').length).toBe(8))
    expect(lastQuery().transform).toBe('perGame')
    expect(screen.getByText(/2025-26 · Regular season · Whole season/)).toBeTruthy()
  })

  it('switches to totals and to another season', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    fireEvent.click(screen.getByRole('radio', { name: 'Totals' }))
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    await waitFor(() => expect(lastQuery().scope.seasons).toEqual([1995]))
    expect(screen.getByText(/1994-95 · Regular season/)).toBeTruthy()
  })

  it('opens the full board, sorted by that metric, in the same mode', async () => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Open the full Assists board' }))
    // On the metric's primary category (D52): assists are Playmaking's.
    expect(
      await screen.findByRole('heading', { name: /player playmaking leaderboard/ })
    ).toBeTruthy()
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        sort: { metric: 'ast', dir: 'desc' },
        transform: 'perGame'
      })
    )
  })

  it('opens a team board on the team leaderboard', async () => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Open the full Net rating board' }))
    expect(
      await screen.findByRole('heading', { name: /team results and strength leaderboard/ })
    ).toBeTruthy()
  })
})

describe('the scope bar', () => {
  it('offers only the types a season has box scores for', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    const type = screen.getByRole('combobox', { name: 'Season type' })
    expect(within(type).queryByRole('option', { name: 'Preseason' })).toBeNull()
    expect(within(type).getByRole('option', { name: 'Playoffs' })).toBeTruthy()
    expect(within(type).getByRole('option', { name: 'Regular season and after' })).toBeTruthy()
  })

  it('names the league once in the league menu with pictures off (T1905)', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    const button = screen.getByRole('button', { name: 'League: NBA' })
    // No picture: the mark draws nothing beside the name, so the name is not written twice.
    expect(button.textContent).toBe('NBA')
    fireEvent.keyDown(button, { key: 'Enter' })
    const item = await screen.findByRole('menuitemradio', { name: /^WNBA/ })
    // In the menu's tile a monogram stands in, never the name again.
    expect(item.querySelector('[data-picture-fallback="monogram"]')?.textContent).toBe('W')
    expect(item.textContent?.match(/WNBA/g)).toHaveLength(1)
  })

  it('reads a date range, inside the season', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    // The range is a switch of three (T1905): one click to any.
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Range' })).getByRole('radio', {
        name: 'Dates'
      })
    )
    await waitFor(() => expect(lastQuery().scope.dates).toEqual(['2025-10-21', '2026-06-13']))
    const from = screen.getByLabelText('From date') as HTMLInputElement
    expect(from.min).toBe('2025-10-21')
    fireEvent.change(from, { target: { value: '2026-01-01' } })
    await waitFor(() => expect(lastQuery().scope.dates).toEqual(['2026-01-01', '2026-06-13']))
  })

  it('reads the last N games, a player’s or their team’s', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    // The range is a switch of three (T1905): one click to any.
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Range' })).getByRole('radio', {
        name: 'Last games'
      })
    )
    await waitFor(() =>
      expect(lastPlayerQuery().scope).toMatchObject({ lastN: 10, lastNOf: 'appearances' })
    )
    fireEvent.change(screen.getByRole('combobox', { name: 'How many games' }), {
      target: { value: '5' }
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Whose games' }), {
      target: { value: 'team' }
    })
    await waitFor(() =>
      expect(lastPlayerQuery().scope).toMatchObject({ lastN: 5, lastNOf: 'team' })
    )
    // A team's board reads its own last games.
    const team = vi
      .mocked(api.stats.query)
      .mock.calls.map(([, q]) => q)
      .filter((q) => q.entity === 'team')
      .at(-1)!
    expect(team.scope).toMatchObject({ lastN: 5 })
    expect(team.scope).not.toHaveProperty('lastNOf')
  })
})

describe('the leaderboard', () => {
  /** Players opens the dashboard; its leaderboards are a click on. */
  const toLeaderboard = async (): Promise<void> => {
    fireEvent.click(await screen.findByRole('button', { name: 'Player leaderboards →' }))
  }

  async function openPlayers(): Promise<void> {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Players' }))
    await toLeaderboard()
    await screen.findByText('Luka Dončić')
  }

  it('shows the rows, their position group, and the column heads', async () => {
    await openPlayers()
    expect(screen.getByRole('heading', { name: /2025-26 player leaderboard/ })).toBeTruthy()
    // The sorted column's head carries its arrow.
    expect(screen.getByRole('columnheader', { name: /^PTS/ })).toBeTruthy()
    for (const head of ['TS%', 'AST', 'REB', '+/-']) {
      expect(screen.getByRole('columnheader', { name: head })).toBeTruthy()
    }
  })

  it('lists every row with no Show more, counted in the footer and on the table (T1909)', async () => {
    await openPlayers()
    const table = screen.getByRole('table')
    const rows = table.querySelectorAll('tbody tr[aria-rowindex]')
    expect(rows.length).toBeGreaterThan(0)
    // Two head rows, then the board's.
    expect(table.getAttribute('aria-rowcount')).toBe(String(rows.length + 2))
    expect(rows[0].getAttribute('aria-rowindex')).toBe('3')
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull()
    const count = [...document.querySelectorAll('footer span')].find((e) =>
      e.textContent?.includes('sorted by')
    )
    expect(count?.textContent).toMatch(new RegExp(`^${rows.length} players · sorted by`))
  })

  it('moves to a position, keeping the mode', async () => {
    await openPlayers()
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'per36' }
    })
    await waitFor(() => expect(lastQuery().transform).toBe('per36'))
    await inPart('Who')
    fireEvent.click(screen.getByRole('radio', { name: 'Centers' }))
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ transform: 'per36', scope: { positions: ['C'] } })
    )
    expect(screen.getByRole('heading', { name: /center leaderboard/ })).toBeTruthy()
  })

  it('sorts by a column, best first, then the other way', async () => {
    await openPlayers()
    fireEvent.click(screen.getByRole('columnheader', { name: 'AST' }))
    await waitFor(() => expect(lastQuery().sort).toEqual({ metric: 'ast', dir: 'desc' }))
    fireEvent.click(screen.getByRole('columnheader', { name: /AST/ }))
    await waitFor(() => expect(lastQuery().sort).toEqual({ metric: 'ast', dir: 'asc' }))
  })

  it('acts once on a hand’s press of the nav, a tab, a sort head and a row (T1909)', async () => {
    /** As Chromium sends it: the press, the release, the click. */
    const hand = (el: Element): void => {
      fireEvent.pointerDown(el, { button: 0, pointerType: 'mouse' })
      fireEvent.pointerUp(el, { button: 0, pointerType: 'mouse' })
      fireEvent.click(el, { detail: 1 })
    }
    renderApp()
    hand(await screen.findByRole('button', { name: 'Players' }))
    await toLeaderboard()
    await screen.findByText('Luka Dončić')
    // Pressed once, sorted once: best first, not turned back by the click that follows.
    hand(screen.getByRole('columnheader', { name: 'AST' }))
    await waitFor(() => expect(lastQuery().sort).toEqual({ metric: 'ast', dir: 'desc' }))
    await act(async () => new Promise((r) => setTimeout(r, 20)))
    expect(lastQuery().sort).toEqual({ metric: 'ast', dir: 'desc' })
    await inPart('What')
    hand(screen.getByRole('tab', { name: 'Impact' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('gmsc'))
    const row = screen.getAllByRole('row').find((r) => r.getAttribute('aria-selected') === 'false')!
    hand(row)
    expect(row.getAttribute('aria-selected')).toBe('true')
  })

  it('opens a player page read ahead without asking again for what was read ahead (T1909)', async () => {
    // This file keeps nothing, to follow each query a screen asks; here what is read is kept.
    forgetKept()
    await openPlayers()
    // Not the leading scorer: the dashboard opened on them, so their page is kept already.
    const name = [...document.querySelectorAll<HTMLElement>('main [data-link^="player:"]')].find(
      (el) => el.textContent !== 'Luka Dončić'
    )!
    const who = name.textContent!
    const before = vi.mocked(api.stats.query).mock.calls.length
    // The pointer moved onto the name and held there: the page is read ahead.
    fireEvent.pointerMove(name, { movementX: 3, movementY: 0, pointerType: 'mouse' })
    await waitFor(() => expect(api.stats.player).toHaveBeenCalled(), { timeout: slow(2_000) })
    await act(async () => new Promise((r) => setTimeout(r, 200)))
    const ahead = vi
      .mocked(api.stats.query)
      .mock.calls.slice(before)
      .map(([, q]) => JSON.stringify(q))
    expect(ahead.length).toBeGreaterThan(0)
    const asked = vi.mocked(api.stats.query).mock.calls.length
    const players = vi.mocked(api.stats.player).mock.calls.length
    fireEvent.pointerDown(name, { button: 0, pointerType: 'mouse' })
    // This file's player mock names everyone Luka Dončić: the page's heading is theirs.
    expect(await screen.findByRole('heading', { level: 1, name: /Dončić/ })).toBeTruthy()
    expect(who).not.toBe('Luka Dončić')
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    const after = vi
      .mocked(api.stats.query)
      .mock.calls.slice(asked)
      .map(([, q]) => JSON.stringify(q))
    for (const q of ahead) expect(after).not.toContain(q)
    expect(api.stats.player).toHaveBeenCalledTimes(players)
  })

  it('filters by team and finds a name without its accents', async () => {
    await openPlayers()
    fireEvent.click(screen.getByRole('button', { name: 'Team: All teams' }))
    fireEvent.click(await screen.findByRole('option', { name: /Boston/ }))
    await waitFor(() => expect(lastQuery().scope.teams).toEqual(['1610612738']))
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'doncic' } })
    expect(screen.getByText('Luka Dončić')).toBeTruthy()
    expect(screen.queryByText('Jayson Tatum')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'nobody' } })
    expect(await screen.findByText('No players match.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(await screen.findByText('Jayson Tatum')).toBeTruthy()
  })

  it('shows a category by its presets, a position keeping them (D52)', async () => {
    await openPlayers()
    await inPart('What')
    fireEvent.click(screen.getByRole('tab', { name: 'Impact' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('gmsc'))
    fireEvent.click(screen.getByRole('button', { name: 'Box-score composites' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('eff'))
    expect(screen.getByRole('columnheader', { name: 'GmSc' })).toBeTruthy()
    // The line names the category and its preset.
    expect(screen.getByRole('button', { name: 'What: Impact › Box-score composites' })).toBeTruthy()
    await inPart('Who')
    fireEvent.click(screen.getByRole('radio', { name: 'Guards' }))
    await waitFor(() => expect(lastQuery().scope.positions).toEqual(['G']))
    expect(lastQuery().metrics).toContain('eff')
    // Overview is the tab's own columns again.
    await inPart('What')
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('plus_minus'))
  })

  it('opens an umbrella heading over 40 metrics on its specific sub-groups', async () => {
    await openPlayers()
    await inPart('What')
    fireEvent.click(screen.getByRole('tab', { name: 'Offense' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Shooting' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Threes' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('fg3_pct'))
    expect(lastQuery().metrics.length).toBeLessThanOrEqual(41)
  })

  it('reads a gap as a dash with its reason, not an error', async () => {
    await openPlayers()
    fireEvent.change(screen.getByRole('combobox', { name: 'Season' }), {
      target: { value: '1995' }
    })
    const cell = await screen.findAllByTitle('Recorded from 1996-97.')
    expect(cell[0].textContent).toBe('—')
    expect(screen.getByRole('heading', { name: /1994-95 player leaderboard/ })).toBeTruthy()
  })

  it('exports what is shown, and says where it went', async () => {
    vi.mocked(api.stats.exportCsv).mockResolvedValue('/home/x/stats.csv')
    await openPlayers()
    fireEvent.click(screen.getByRole('button', { name: 'CSV' }))
    await waitFor(() => expect(api.stats.exportCsv).toHaveBeenCalled())
    const [name, csv] = vi.mocked(api.stats.exportCsv).mock.lastCall!
    expect(name).toBe('stats-2025-26-all-players-whole-season.csv')
    expect(csv).toContain('Luka Dončić')
    expect(await screen.findByText('Saved 2 rows to /home/x/stats.csv')).toBeTruthy()
  })

  it('reads a team table with no qualifier and no player columns', async () => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Teams' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Team leaderboards →' }))
    await screen.findByRole('heading', { name: /team offense leaderboard/ })
    await screen.findByText('Luka Dončić')
    await inPart('How counted')
    expect(screen.queryByRole('button', { name: /Qualified only/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Team: / })).toBeNull()
    expect(lastQuery().entity).toBe('team')
    // Overview keeps the two ends it always had.
    await inPart('Who')
    fireEvent.click(screen.getByRole('radio', { name: 'Defense' }))
    await waitFor(() => expect(lastQuery().sort).toEqual({ metric: 'team_drtg', dir: 'asc' }))
    // A specific category reads the team's own or its opponents'; Defense holds both together.
    await inPart('What')
    fireEvent.click(screen.getByRole('tab', { name: 'Shooting' }))
    await inPart('Who')
    fireEvent.click(await screen.findByRole('radio', { name: 'Team' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('team_fg_pct'))
    expect(screen.getByRole('heading', { name: /team shooting leaderboard$/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Opponents' }))
    await waitFor(() => expect(lastQuery().metrics.every((m) => m.startsWith('opp_'))).toBe(true))
    expect(lastQuery().metrics).not.toContain('opp_blk')
    expect(
      screen.getByRole('heading', { name: /team shooting leaderboard · opponents/ })
    ).toBeTruthy()
    await inPart('What')
    fireEvent.click(screen.getByRole('tab', { name: 'Defense' }))
    await waitFor(() => expect(lastQuery().metrics).toContain('team_stl'))
  })

  it('shows the engine’s error, and its notes', async () => {
    vi.mocked(api.stats.query).mockRejectedValue(new Error('the query took longer than 5 s'))
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Players' }))
    expect(await screen.findByText('the query took longer than 5 s')).toBeTruthy()
  })
})

describe('saved views', () => {
  it('lists them on the home and opens one', async () => {
    const board = {
      entity: 'player' as const,
      tab: 'C',
      columns: ['reb', 'blk'],
      sort: { by: 'blk', dir: 'desc' as const },
      mode: 'per36' as const,
      qualifiedOnly: true,
      team: null
    }
    vi.mocked(api.stats.views).mockResolvedValue([
      { id: 1, name: 'Rim protectors', board, createdAt: 'c', updatedAt: 't' }
    ])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    expect(await screen.findByRole('heading', { name: /center leaderboard/ })).toBeTruthy()
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        metrics: ['reb', 'blk', 'min'],
        transform: 'per36',
        sort: { metric: 'blk', dir: 'desc' }
      })
    )
  })
})

describe('a view changed since it was opened (T1915)', () => {
  const board = {
    entity: 'player' as const,
    tab: 'C',
    columns: ['reb', 'blk'],
    sort: { by: 'blk', dir: 'desc' as const },
    mode: 'per36' as const,
    qualifiedOnly: true,
    team: null
  }
  const view = { id: 1, name: 'Rim protectors', board, createdAt: 'c', updatedAt: 't' }

  it('says so, reverts, and Ctrl+Z puts the change back', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    // Opened as saved by 1.4 (no z-scores, no category): not changed.
    expect(screen.queryByText('Edited')).toBeNull()
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'perGame' }
    })
    expect(await screen.findByText('Edited')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revert' }))
    await waitFor(() => expect(screen.queryByText('Edited')).toBeNull())
    await waitFor(() => expect(lastQuery().transform).toBe('per36'))
    expect((await screen.findByRole('status')).textContent).toMatch(/Reverted to “Rim protectors”/)
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(lastQuery().transform).toBe('perGame'))
    expect(await screen.findByText('Edited')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toMatch(/^Undone: reverting to “Rim protectors”/)
  })

  it('saves over it, a deletion offers Undo, and the next Ctrl+Z takes back the save (review A)', async () => {
    const saved = viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'perGame' }
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.stats.saveView).toHaveBeenLastCalledWith(
        'nba',
        'Rim protectors',
        expect.objectContaining({ mode: 'perGame' })
      )
    )
    await waitFor(() => expect(screen.queryByText('Edited')).toBeNull())
    expect(screen.getByRole('status').textContent).toMatch(/Saved over “Rim protectors”/)
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Rim protectors' }))
    await waitFor(() => expect(api.stats.deleteView).toHaveBeenCalledWith('nba', 1))
    expect(screen.getByRole('status').textContent).toMatch(/Deleted “Rim protectors”/)
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /Undo/ }))
    await waitFor(() =>
      expect(api.stats.saveView).toHaveBeenLastCalledWith(
        'nba',
        'Rim protectors',
        expect.objectContaining({ mode: 'perGame' })
      )
    )
    expect(await screen.findByText(/Undone: deleting “Rim protectors”/)).toBeTruthy()
    // Undo's own restore is not a save made since: the save over it is taken back too.
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(await screen.findByText(/Undone: saving over “Rim protectors”/)).toBeTruthy()
    expect(saved().map((v) => [v.name, v.board.mode])).toEqual([['Rim protectors', 'per36']])
  })

  it('undoing Save as new makes the board the view it came from, Edited; a view saved next with the same id is its own (review B)', async () => {
    const saved = viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'perGame' }
    })
    const saveAsNew = async (name: string): Promise<void> => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save as new' }))
      const field = await screen.findByRole('textbox', { name: 'New view name' })
      fireEvent.change(field, { target: { value: name } })
      fireEvent.submit(field.closest('form')!)
      await waitFor(() => expect(screen.getByTitle(`The view “${name}”`)).toBeTruthy())
    }
    await saveAsNew('Big men')
    const first = saved().find((v) => v.name === 'Big men')!
    expect(screen.queryByText('Edited')).toBeNull()
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(saved().map((v) => v.name)).toEqual(['Rim protectors']))
    // The board stands for the view it came from again, and is changed from it.
    expect(await screen.findByTitle('The view “Rim protectors”')).toBeTruthy()
    expect(screen.getByText('Edited')).toBeTruthy()
    await saveAsNew('Bigs')
    expect(saved().find((v) => v.name === 'Bigs')!.id).toBe(first.id)
    expect(screen.queryByTitle('The view “Rim protectors”')).toBeNull()
    expect(screen.queryByText('Edited')).toBeNull()
  })

  it('deleting the view on screen leaves the board as it is, unsaved; Undo makes it the view again', async () => {
    viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    expect(document.querySelector('[data-view-state]')?.getAttribute('data-view-state')).toBe(
      'saved'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Rim protectors' }))
    // No view named, no "Edited" against nothing; the board stays as it was.
    await waitFor(() => expect(document.querySelector('[data-view-state]')).toBeNull())
    expect(screen.queryByText('Edited')).toBeNull()
    expect(screen.getByRole('heading', { name: /center leaderboard/ })).toBeTruthy()
    expect(lastQuery().transform).toBe('per36')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    // Undo in the toast is a button, in the Tab order (Ctrl+Z takes the same step).
    const undo = within(screen.getByRole('status')).getByRole('button', { name: /Undo/ })
    expect(undo.tabIndex).toBe(0)
    fireEvent.click(undo)
    await waitFor(() =>
      expect(document.querySelector('[data-view-state]')?.getAttribute('data-view-state')).toBe(
        'saved'
      )
    )
    expect(screen.getByTitle('The view “Rim protectors”')).toBeTruthy()
  })

  it('reverts what the saved view leaves out: z-scores, shrunk rates, a moment, conditions', async () => {
    viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    await inPart('How counted')
    fireEvent.click(screen.getByRole('button', { name: 'Z-scores' }))
    fireEvent.click(screen.getByRole('button', { name: 'Shrunk rates' }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'How counted' }), { key: 'Escape' })
    await inPart('When')
    fireEvent.change(screen.getByRole('combobox', { name: 'Moments of the game' }), {
      target: { value: 'clutch' }
    })
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'When' }), { key: 'Escape' })
    await waitFor(() => expect(lastQuery().scope.split).toBe('clutch'))
    expect(await screen.findByText('Edited')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revert' }))
    await waitFor(() => expect(screen.queryByText('Edited')).toBeNull())
    await waitFor(() => expect(lastQuery().scope.split).toBeUndefined())
    expect(lastQuery().shrunk).toBeUndefined()
    expect(screen.getByRole('button', { name: /^How counted: / }).textContent).toBe('qualified')
  })

  it('will not undo a deletion over a view saved again since under the name', async () => {
    const saved = viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Rim protectors' }))
    await waitFor(() => expect(saved()).toHaveLength(0))
    // Another board saved under the name since (as from the Teams board: views are the league's).
    await api.stats.saveView('nba', 'Rim protectors', { ...board, tab: 'G' })
    vi.mocked(api.stats.saveView).mockClear()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(
      await within(document.querySelector('[data-undo-live]') as HTMLElement).findByText(
        /Not undone: “Rim protectors” was saved again since/
      )
    ).toBeTruthy()
    expect(api.stats.saveView).not.toHaveBeenCalled()
    expect(saved()[0].board.tab).toBe('G')
  })

  it('the toast’s Undo of a deletion works from another screen', async () => {
    const saved = viewStore([view])
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Rim protectors' }))
    await waitFor(() => expect(saved()).toHaveLength(0))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Glossary' }))
    await screen.findByRole('heading', { name: 'Glossary' })
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /Undo/ }))
    await waitFor(() => expect(saved().map((v) => v.name)).toEqual(['Rim protectors']))
  })

  it('Back returns to the board with its view, still Edited, and says the view in the history', async () => {
    viewStore([view])
    const onLocation = vi.fn()
    const app = (focus: StatsFocus | null): React.JSX.Element => (
      <StatsApp
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
        focus={focus}
        onLocation={onLocation}
      />
    )
    const { rerender } = render(app(null))
    fireEvent.click(await screen.findByRole('button', { name: 'Rim protectors' }))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    await waitFor(() =>
      expect(onLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ screen: 'players', view: '1@c' })
      )
    )
    // Back to that page of the history, edited: the view is named and says Edited.
    const location = {
      league: 'nba',
      screen: 'players',
      board: { ...board, mode: 'perGame' },
      view: '1@c'
    } as unknown as NavLocation
    rerender(app({ nonce: 1, location }))
    await waitFor(() => expect(lastQuery().transform).toBe('perGame'))
    expect(await screen.findByText('Edited')).toBeTruthy()
    expect(screen.getByTitle('The view “Rim protectors”')).toBeTruthy()
  })

  it('a condition removed by its cross gives focus to the next; the panel closes back to a condition', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([])
    const store = createSessionStore()
    store.screen = 'players'
    const filters = [
      { attribute: 'age', op: 'atLeast', value: 20 },
      { attribute: 'age', op: 'atMost', value: 35 }
    ] as LeaderboardBoard['filters']
    store.sessions.set(
      'nba',
      sessionFromPlace({
        screen: 'players',
        scope: null,
        player: null,
        team: null,
        game: null,
        playerTab: 'overview',
        teamTab: 'overview',
        exploreTab: 'chart',
        board: { ...board, filters },
        view: null
      })
    )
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
    await screen.findByRole('heading', { name: /center leaderboard/ })
    const chips = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-chip]')]
    await waitFor(() => expect(chips()).toHaveLength(2))
    // The chip carries the condition's id again.
    expect(chips()[0].getAttribute('data-chip')).toBe('age')
    const second = within(chips()[1]).getAllByRole('button')[0]
    second.focus()
    fireEvent.click(second)
    const panel = await screen.findByRole('dialog', { name: 'Filters' })
    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull())
    await waitFor(() =>
      expect(document.activeElement).toBe(within(chips()[1]).getAllByRole('button')[0])
    )
    fireEvent.click(within(chips()[0]).getByRole('button', { name: /^Remove / }))
    await waitFor(() => expect(chips()).toHaveLength(1))
    await waitFor(() =>
      expect(document.activeElement).toBe(within(chips()[0]).getAllByRole('button')[0])
    )
    fireEvent.click(within(chips()[0]).getByRole('button', { name: /^Remove / }))
    await waitFor(() => expect(chips()).toHaveLength(0))
    await waitFor(() =>
      expect((document.activeElement as HTMLElement).dataset.part).toBe('filters')
    )
  })

  it('a kept place whose view is gone reopens the board as kept, unsaved, with no error', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([])
    const store = createSessionStore()
    store.screen = 'players'
    store.sessions.set(
      'nba',
      sessionFromPlace({
        screen: 'players',
        scope: null,
        player: null,
        team: null,
        game: null,
        playerTab: 'overview',
        teamTab: 'overview',
        exploreTab: 'chart',
        board,
        view: '99@c'
      })
    )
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
    await screen.findByRole('heading', { name: /center leaderboard/ })
    await waitFor(() => expect(lastQuery().transform).toBe('per36'))
    expect(document.querySelector('[data-view-state]')).toBeNull()
    expect(screen.queryByText('Edited')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Ctrl+Z and the toast (T1915)', () => {
  const openBoard = async (): Promise<void> => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Open the full Assists board' }))
    await screen.findByRole('heading', { name: /player playmaking leaderboard/ })
  }
  const live = (): HTMLElement => document.querySelector('[data-undo-live]') as HTMLElement

  it('with nothing to undo does nothing and shows nothing', async () => {
    await openBoard()
    const calls = vi.mocked(api.stats.query).mock.calls.length
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(live().textContent).toBe('')
    expect(vi.mocked(api.stats.query).mock.calls.length).toBe(calls)
  })

  it('undoes the board from inside its own panels, and not under Settings', async () => {
    await openBoard()
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'raw' }
    })
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
    // A part's panel is the board's: Ctrl+Z there undoes the board.
    await inPart('How counted')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Z-scores' }), { key: 'z', ctrlKey: true })
    await waitFor(() => expect(lastQuery().transform).toBe('perGame'))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'How counted' }), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'raw' }
    })
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
    // A dialog that is not the board's (a stand-in for Settings): the board underneath is left alone.
    const other = document.createElement('div')
    other.setAttribute('role', 'dialog')
    document.body.append(other)
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(lastQuery().transform).toBe('raw')
    other.remove()
  })

  it('held down, takes back one step, not the whole stack', async () => {
    await openBoard()
    for (const mode of ['raw', 'per36']) {
      fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
        target: { value: mode }
      })
      await waitFor(() => expect(lastQuery().transform).toBe(mode))
      await new Promise((r) => setTimeout(r, 1100))
    }
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true, repeat: true })
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true, repeat: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(lastQuery().transform).toBe('raw')
  })

  it('is announced in a live region always there, and stays while the pointer holds it', async () => {
    await openBoard()
    expect(live().getAttribute('aria-live')).toBe('polite')
    fireEvent.click(await screen.findByRole('button', { name: /^Who: / }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Centers' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(await within(live()).findByText(/Undone: the position Centers/)).toBeTruthy()
    // Gone after TOAST_MS, unless the pointer or focus holds it.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      fireEvent.mouseEnter(live().querySelector('[data-undo-toast]')!)
      vi.advanceTimersByTime(TOAST_MS + 100)
      expect(live().textContent).toMatch(/Undone/)
      fireEvent.mouseLeave(live().querySelector('[data-undo-toast]')!)
      vi.advanceTimersByTime(TOAST_MS + 100)
      await waitFor(() => expect(live().textContent).toBe(''))
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('undo, further (T1915 review)', () => {
  const board = {
    entity: 'player' as const,
    tab: 'C',
    columns: ['reb', 'blk'],
    sort: { by: 'blk', dir: 'desc' as const },
    mode: 'per36' as const,
    qualifiedOnly: true,
    team: null
  }
  const view = { id: 1, name: 'Rim protectors', board, createdAt: 'c', updatedAt: 't' }
  const age = { attribute: 'age', op: 'atLeast', value: 20 } as NonNullable<
    LeaderboardBoard['filters']
  >[number]
  const live = (): HTMLElement => document.querySelector('[data-undo-live]') as HTMLElement

  /** The app reopened on the Players board as kept, standing for `view`. */
  function renderKept(kept: LeaderboardBoard, viewRef: string | null): void {
    const store = createSessionStore()
    store.screen = 'players'
    store.sessions.set(
      'nba',
      sessionFromPlace({
        screen: 'players',
        scope: null,
        player: null,
        team: null,
        game: null,
        playerTab: 'overview',
        teamTab: 'overview',
        exploreTab: 'chart',
        board: kept,
        view: viewRef
      })
    )
    render(
      <SessionContext.Provider value={store}>
        <Keyed />
      </SessionContext.Provider>
    )
  }
  /** As the shell renders it: a new StatsApp for each league (App.tsx keys it by the league). */
  function Keyed(): React.JSX.Element {
    const league = useLeague()
    return (
      <StatsApp
        key={league.id}
        update={{ status: 'idle' }}
        version="0.1.0"
        onOpenUpdate={() => {}}
        onToggleTheme={() => {}}
      />
    )
  }

  it('Revert takes away a condition the saved view has not', async () => {
    viewStore([view])
    renderKept({ ...board, filters: [age] }, '1@c')
    await screen.findByRole('heading', { name: /center leaderboard/ })
    await waitFor(() => expect(lastQuery().filters).toHaveLength(1))
    expect(await screen.findByText('Edited')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Revert' }))
    // No condition left, so the board asks only its unfiltered query.
    await waitFor(() => expect(document.querySelectorAll('[data-chip]')).toHaveLength(0))
    expect(screen.queryByText('Edited')).toBeNull()
    expect(document.querySelector('[data-view-state]')?.getAttribute('data-view-state')).toBe(
      'saved'
    )
  })

  it('a value typed into a condition, 1 then 12 then 125, is one step', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([])
    renderKept({ ...board, filters: [age] }, null)
    await screen.findByRole('heading', { name: /center leaderboard/ })
    const chip = await waitFor(() => document.querySelector<HTMLElement>('[data-chip]')!)
    fireEvent.click(within(chip).getAllByRole('button')[0])
    const panel = await screen.findByRole('dialog', { name: 'Filters' })
    const field = within(panel).getByRole('textbox', { name: 'Age' })
    for (const text of ['1', '12', '125']) fireEvent.change(field, { target: { value: text } })
    await waitFor(() => expect(lastQuery().filters?.[0]).toMatchObject({ value: 125 }))
    fireEvent.keyDown(panel, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(lastQuery().filters?.[0]).toMatchObject({ value: 20 }))
    expect(live().textContent).toMatch(/Undone: the filter/)
  })

  it('the Views menu is the board’s: Ctrl+Z there undoes the board, and its name field keeps its own', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([view])
    renderKept(board, null)
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'raw' }
    })
    await waitFor(() => expect(lastQuery().transform).toBe('raw'))
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    const name = await screen.findByRole('textbox', { name: 'View name' })
    fireEvent.keyDown(name, { key: 'z', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(lastQuery().transform).toBe('raw')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Delete Rim protectors' }), {
      key: 'z',
      ctrlKey: true
    })
    await waitFor(() => expect(lastQuery().transform).toBe('per36'))
  })

  it('a league’s steps are undone only there: the toast goes with the league, the step stays', async () => {
    const saved = viewStore([view])
    renderKept(board, '1@c')
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.click(screen.getByRole('button', { name: 'Views' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Rim protectors' }))
    await waitFor(() => expect(saved()).toHaveLength(0))
    expect(live().textContent).toMatch(/Deleted “Rim protectors”/)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    act(() => setLeague('wnba'))
    await waitFor(() => expect(live().textContent).toBe(''))
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await new Promise((r) => setTimeout(r, 50))
    expect(saved()).toHaveLength(0)
    act(() => setLeague('nba'))
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    await waitFor(() => expect(saved().map((v) => v.name)).toEqual(['Rim protectors']))
    expect(await within(live()).findByText(/Undone: deleting “Rim protectors”/)).toBeTruthy()
  })

  it('an undo that finishes after the league is switched shows no toast there', async () => {
    let finish = (): void => {}
    function Page({ league }: { league: string }): React.JSX.Element {
      useUndoHandler('views|nba', () => new Promise<void>((r) => (finish = r)))
      return <UndoToast places={[`players|${league}`, `views|${league}`]} />
    }
    const { rerender } = render(<Page league="nba" />)
    pushUndo('views|nba', 'deleting “A”', 'a', { kind: 'lasting' })
    const running = undoLast('views|nba')
    rerender(<Page league="wnba" />)
    finish()
    await running
    await new Promise((r) => setTimeout(r, 50))
    expect(live().textContent).toBe('')
  })

  it('the Columns picker is the board’s: Ctrl+Z there undoes the board, with the picker open', async () => {
    vi.mocked(api.stats.views).mockResolvedValue([])
    renderKept(board, null)
    await screen.findByRole('heading', { name: /center leaderboard/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Totals or rates' }), {
      target: { value: 'raw' }
    })
    await waitFor(() => expect(lastQuery().transform).toBe('raw'), { timeout: 4000 })
    fireEvent.click(screen.getByTitle('Choose the columns'))
    const picker = await screen.findByRole('dialog', {}, { timeout: 4000 })
    expect(picker.hasAttribute('data-board-panel')).toBe(true)
    fireEvent.keyDown(within(picker).getAllByRole('button')[0], { key: 'z', ctrlKey: true })
    await waitFor(() => expect(lastQuery().transform).toBe('per36'), { timeout: 4000 })
    expect(screen.getByRole('dialog')).toBe(picker)
  })

  it('a Filters panel outside the full board is not the board’s', async () => {
    render(
      <FiltersControl
        open
        items={[]}
        filters={[]}
        byId={new Map()}
        mode="perGame"
        seasons={[]}
        onChange={() => {}}
      />
    )
    const panel = await screen.findByRole('dialog', { name: 'Filters' })
    expect(panel.hasAttribute('data-board-panel')).toBe(false)
  })
})

describe('re-reading', () => {
  it('asks again when a refresh has rebuilt the tables, and not before', async () => {
    renderApp()
    await screen.findAllByText('Luka Dončić')
    // Every listener hears it: the shell's status read and the read-ahead's refresh gate (T1909).
    const changed = (league: 'nba'): void =>
      vi.mocked(api.stats.onChanged).mock.calls.forEach(([listen]) => listen(league))
    await waitFor(() => expect(api.stats.query).toHaveBeenCalledTimes(8))
    vi.mocked(api.stats.status).mockResolvedValue({ ...BUILT, busy: true })
    changed('nba')
    await screen.findByText(/updating/)
    expect(api.stats.query).toHaveBeenCalledTimes(8)
    vi.mocked(api.stats.status).mockResolvedValue({
      ...BUILT,
      builtAt: '2026-11-06T13:00:00Z'
    })
    changed('nba')
    await waitFor(() => expect(api.stats.query).toHaveBeenCalledTimes(16))
  })
})

// These two render a card for every metric in the catalogue, several times, and jsdom lays out
// every card: it ignores the content-visibility that spares the real window the off-screen ones.
// On GitHub's Windows runner the first took 3.4 to 6.8 s (4.3 s at v0.8.0), past the 5 s default.
describe('the glossary', { timeout: slow(20_000) }, () => {
  it('lists the metrics, by entity, category, source and search', async () => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Glossary' }))
    expect(await screen.findByRole('heading', { name: 'Glossary' })).toBeTruthy()
    expect(screen.getByText('True shooting percentage')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Search metrics'), { target: { value: 'usage' } })
    expect(screen.getByText('Usage percentage')).toBeTruthy()
    expect(screen.queryByText('True shooting percentage')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search metrics'), { target: { value: 'zzz' } })
    expect(screen.getByText('No metric matches.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Search metrics'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Teams' }))
    expect(screen.getByText('Net rating')).toBeTruthy()
    expect(screen.getAllByText('Estimated').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByRole('combobox', { name: 'Source' }), {
      target: { value: 'composite' }
    })
    expect(screen.queryByText('Net rating')).toBeNull()
    expect(screen.getByText('Team Impact Estimate')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Source' }), { target: { value: '' } })
    // A category describes its own metrics and links those described under another (D52).
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), {
      target: { value: 'defense' }
    })
    expect(screen.queryByText('Net rating')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Defense › Turnovers forced' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Defensive rating' }))
    expect(screen.getByRole('heading', { name: 'Results and strength › Ratings' })).toBeTruthy()
    expect(screen.getByLabelText('Search metrics')).toHaveProperty('value', 'Defensive rating')
  })

  it('says when a metric starts and what the source skips', async () => {
    renderApp()
    fireEvent.click(await screen.findByRole('button', { name: 'Glossary' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Teams' }))
    fireEvent.change(screen.getByLabelText('Search metrics'), {
      target: { value: 'field-goal points from inside' }
    })
    expect(screen.getAllByText('2008-09, except 2017-18').length).toBe(2)
  })
})
