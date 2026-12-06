// @vitest-environment jsdom
// The focus after the box closes. Radix's dialog gives it to its trigger, and the box has none, so on
// every close it fell to the page, Escape included: the box now gives it back when dismissed, and
// leaves it after opening a page (the manager's ruling). Checked on the built app by a drive too.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { JumpBox } from '@/components/stats/JumpBox'
import { usePlayerIndex, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { LEAGUES } from '@shared/leagues'
import { CATALOGUE, metricIn } from '@shared/stats/catalogue'
import { sampleLabel } from '@shared/stats/samples'
import type { MetricInfo, StatsResult, StatsSeason } from '@shared/stats/types'

// The box's reads, given here: the league's player index and the answer's board.
vi.mock('@/lib/stats/useStats', () => ({
  usePlayerIndex: vi.fn(),
  useStatsQuery: vi.fn()
}))
const JOKIC = [{ id: '203999', name: 'Nikola Jokić', lastSeason: 2026, team: 'DEN' }]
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
  vi.mocked(usePlayerIndex).mockReturnValue({ value: JOKIC, loading: false, error: null })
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

describe('the focus after the jump box closes', () => {
  function withNav(): HTMLElement {
    render(
      <>
        <button type="button">Leaderboards</button>
        <button type="button">Glossary</button>
        <JumpBox data={data} recent={[]} {...actions} />
      </>
    )
    return screen.getByRole('button', { name: 'Leaderboards' })
  }

  it('goes back where it was when the box is dismissed', async () => {
    const nav = withNav()
    act(() => nav.focus())
    act(ctrlK)
    await waitFor(() => expect(document.activeElement).toBe(input()))
    fireEvent.keyDown(input()!, { key: 'Escape' })
    await waitFor(() => expect(input()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(nav))
  })

  it('is not given back to the control the box came from after it opens a page', async () => {
    const nav = withNav()
    act(() => nav.focus())
    act(ctrlK)
    await waitFor(() => expect(document.activeElement).toBe(input()))
    fireEvent.change(input()!, { target: { value: 'jokic' } })
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenPlayer).toHaveBeenCalledWith('203999', 2026)
    await waitFor(() => expect(input()).toBeNull())
    // Radix's close runs from a timer: past it, the focus is still not on the nav button.
    await new Promise((r) => setTimeout(r, 50))
    expect(document.activeElement).not.toBe(nav)
  })

  it('goes back to the control of the latest opening, after a page was opened the time before', async () => {
    const nav = withNav()
    const glossary = screen.getByRole('button', { name: 'Glossary' })
    act(() => nav.focus())
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.change(input()!, { target: { value: 'jokic' } })
    fireEvent.keyDown(input()!, { key: 'Enter' })
    await waitFor(() => expect(input()).toBeNull())
    act(() => glossary.focus())
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    fireEvent.keyDown(input()!, { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(glossary))
  })
})
