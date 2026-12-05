// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { JumpBox, type JumpHandle } from '@/components/stats/JumpBox'
import { useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { LEAGUES } from '@shared/leagues'
import { CATALOGUE, metricIn } from '@shared/stats/catalogue'
import { sampleLabel } from '@shared/stats/samples'
import type { MetricInfo, StatsResult, StatsSeason } from '@shared/stats/types'

// The box's reads, given here: the league's player index and the answer's board.
vi.mock('@/lib/stats/useStats', () => ({
  usePlayerIndex: () => ({
    value: [{ id: '203999', name: 'Nikola Jokić', lastSeason: 2026, team: 'DEN' }],
    loading: false,
    error: null
  }),
  useStatsQuery: vi.fn()
}))
vi.mock('@/lib/stats/answer', async (actual) => ({
  ...(await actual<typeof import('@/lib/stats/answer')>()),
  readAnswerAhead: vi.fn(() => false)
}))

const catalogue = CATALOGUE.map((d) => {
  const def = metricIn(d, LEAGUES.nba)
  return {
    ...def,
    grains: def.published ? ['season'] : ['game', 'season'],
    sampleLabel: sampleLabel(def.sample),
    qualifyLabel: sampleLabel(def.qualifyBy ?? def.sample),
    stability: null
  } as unknown as MetricInfo
})
const season = {
  season: 2026,
  firstDate: '2025-10-21',
  lastDate: '2026-04-12',
  types: [{ type: 'regular', games: 1230 }],
  teams: [{ id: '1610612743', code: 'DEN', name: 'Denver Nuggets', conference: 'west' }]
} as unknown as StatsSeason
const data: StatsData = {
  status: null,
  catalogue,
  byId: new Map(catalogue.map((m) => [m.id, m])),
  seasons: [season],
  version: 'b1',
  error: null
}
const blocks = {
  columns: [{ id: 'blk', unit: 'number', decimals: 1, aggregation: 'sum' }, { id: 'min' }],
  total: 2,
  rows: ['Wembanyama', 'Kessler'].map((id, i) => ({
    id,
    name: id,
    team: 'SAS',
    position: 'C',
    group: {},
    games: 50,
    values: {
      blk: { value: 3.8 - i, qualified: true, sample: 1 },
      min: { value: 1500, qualified: true, sample: 1 }
    }
  }))
} as unknown as StatsResult

const actions = {
  onOpenPlayer: vi.fn(),
  onOpenTeam: vi.fn(),
  onOpenScreen: vi.fn(),
  onOpenMetric: vi.fn(),
  onOpenAnswer: vi.fn(),
  onSearchGlossary: vi.fn(),
  onGo: vi.fn()
}

beforeEach(() => {
  // jsdom lays nothing out: the box's walk keeps its option in view with a call jsdom lacks.
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(useStatsQuery).mockImplementation((q) => ({
    result: q ? blocks : null,
    loading: false,
    error: null
  }))
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const input = (): HTMLInputElement | null => document.querySelector('[data-jump-box] input')
const ctrlK = (): void => {
  fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true })
}

describe('the jump box (T1910)', () => {
  // The focus given back on Escape is the dialog's own (Radix's focus scope), which jsdom does not
  // reproduce: it is checked on the built app by the drive instead.
  it('opens on Ctrl+K with the focus in it, and Escape closes it', async () => {
    render(
      <>
        <button type="button">before</button>
        <JumpBox data={data} recent={[]} {...actions} />
      </>
    )
    const before = screen.getByRole('button', { name: 'before' })
    act(() => before.focus())
    act(ctrlK)
    await waitFor(() => expect(document.activeElement).toBe(input()))
    fireEvent.keyDown(input()!, { key: 'Escape' })
    await waitFor(() => expect(input()).toBeNull())
  })

  it('answers a question in place with the board’s five, and Enter opens that board', async () => {
    render(<JumpBox data={data} recent={[]} {...actions} />)
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.change(input()!, { target: { value: 'who blocks shots' } })
    const rows = [...document.querySelectorAll('[data-answer-rows] li')].map((li) => li.textContent)
    expect(rows[0]).toContain('Wembanyama')
    expect(rows[0]).toContain('3.8')
    expect(document.querySelector('[data-answer]')?.textContent).toContain(
      '2025-26 · Regular season'
    )
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenAnswer).toHaveBeenCalledTimes(1)
    expect(vi.mocked(actions.onOpenAnswer).mock.calls[0][0]).toMatchObject({
      sort: { by: 'blk' },
      qualifiedOnly: true
    })
  })

  it('finds a player by name and opens their page in their last season', async () => {
    render(<JumpBox data={data} recent={[]} {...actions} />)
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.change(input()!, { target: { value: 'jokic' } })
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenPlayer).toHaveBeenCalledWith('203999', 2026)
  })

  it('says it is still reading the teams after a league switch, never that nothing is there', async () => {
    const { rerender } = render(
      <JumpBox data={{ ...data, seasons: [] }} recent={[]} {...actions} />
    )
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.change(input()!, { target: { value: 'denver' } })
    expect(document.querySelector('[data-nothing]')).toBeNull()
    expect(document.querySelector('[data-reading]')?.textContent).toContain('teams and statistics')
    // The seasons read: the teams are searched, and a name with no match is nothing.
    rerender(<JumpBox data={data} recent={[]} {...actions} />)
    fireEvent.change(input()!, { target: { value: 'zzqx' } })
    expect(document.querySelector('[data-reading]')).toBeNull()
    expect(document.querySelector('[data-nothing]')).not.toBeNull()
  })

  it('says a league with no stats yet has none, never that it is reading or that a stat is not recorded', async () => {
    const off = {
      available: false,
      through: null,
      updatedAt: null,
      builtAt: null,
      busy: false,
      progress: null,
      paused: false,
      noRoom: null,
      noData: 'No NBA stats yet: turn the NBA on in the Data panel to download it.'
    }
    render(
      <JumpBox
        data={{ ...data, status: off, catalogue: [], byId: new Map(), seasons: [] }}
        recent={[]}
        {...actions}
      />
    )
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    expect(document.querySelector('[data-no-stats]')?.textContent).toBe(off.noData)
    expect(document.querySelector('[role=group][aria-label=Ask]')).toBeNull()
    fireEvent.change(input()!, { target: { value: 'who blocks shots' } })
    expect(document.querySelector('[data-no-stats]')?.textContent).toBe(off.noData)
    expect(document.querySelector('[data-reading]')).toBeNull()
    expect(document.querySelector('[data-answer]')).toBeNull()
    expect(document.body.textContent).not.toContain('Not recorded')
    fireEvent.change(input()!, { target: { value: 'wilson' } })
    expect(document.querySelector('[data-reading]')).toBeNull()
    expect(document.querySelector('[data-nothing]')).toBeNull()
  })

  it('says a question it does not hold is not in the list, and offers the Glossary search', async () => {
    render(<JumpBox data={data} recent={[]} {...actions} />)
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.change(input()!, { target: { value: 'who is the tallest?' } })
    expect(document.querySelector('[data-no-match]')?.textContent).toContain(
      'No question in the list matches'
    )
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onSearchGlossary).toHaveBeenCalledWith('who is the tallest?')
  })

  it('opens with a question already asked, as a home chip does', async () => {
    const ref = createRef<JumpHandle>()
    render(<JumpBox ref={ref} data={data} recent={[]} {...actions} />)
    act(() => ref.current?.ask('Who blocks the most shots?'))
    await waitFor(() => expect(input()?.value).toBe('Who blocks the most shots?'))
    expect(document.querySelector('[data-answer-rows]')).not.toBeNull()
  })
})
