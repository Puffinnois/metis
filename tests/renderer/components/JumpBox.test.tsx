// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { JumpBox, LIVE_REST_MS, type JumpHandle } from '@/components/stats/JumpBox'
import { usePlayerIndex, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { answerFor } from '@/lib/stats/answer'
import { defaultScope } from '@/lib/stats/scope'
import { QUESTIONS } from '@shared/stats/catalogue/questions'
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
    // The board's own query is the one read: the mock answers any query, so the query is checked.
    const expected = answerFor(
      QUESTIONS.find((q) => q.id === 'blocks')!,
      data.catalogue,
      data.byId,
      defaultScope(data.seasons, data.status),
      LEAGUES.nba
    )
    if (expected.kind !== 'board') throw new Error(expected.reason)
    const sent = vi.mocked(useStatsQuery).mock.calls.map((c) => JSON.stringify(c[0]))
    expect(sent).toContain(JSON.stringify(expected.query))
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

  const open = async (d: StatsData = data): Promise<ReturnType<typeof render>> => {
    const r = render(<JumpBox data={d} recent={[]} {...actions} />)
    act(ctrlK)
    await waitFor(() => expect(input()).not.toBeNull())
    return r
  }
  const built = {
    available: true,
    through: { season: 2026, date: '2026-04-12' },
    updatedAt: '2026-04-13T08:00:00Z',
    builtAt: '2026-04-13T08:01:00Z',
    busy: false,
    progress: null,
    paused: false,
    noRoom: null
  }

  it('builds no answer while the catalogue is read, and says it is reading or why it failed', async () => {
    const unread = { ...data, status: built, catalogue: [], byId: new Map() }
    const { unmount } = await open(unread)
    fireEvent.change(input()!, { target: { value: 'who blocks shots' } })
    expect(document.querySelector('[data-answer]')).toBeNull()
    expect(document.body.textContent).not.toContain('Not recorded')
    expect(document.querySelector('[data-reading]')?.textContent).toContain('teams and statistics')
    unmount()
    await open({ ...unread, error: 'The statistics could not be read.' })
    fireEvent.change(input()!, { target: { value: 'who blocks shots' } })
    expect(document.querySelector('[data-answer]')).toBeNull()
    expect(document.body.textContent).not.toContain('Not recorded')
    expect(document.querySelector('[data-reading]')).toBeNull()
    expect(document.querySelector('[data-data-error]')?.textContent).toBe(
      'The statistics could not be read.'
    )
  })

  it('says nothing is there only for two letters or more, and never while reading', async () => {
    await open()
    fireEvent.change(input()!, { target: { value: 'z' } })
    expect(document.querySelector('[data-nothing]')).toBeNull()
    fireEvent.change(input()!, { target: { value: 'zq' } })
    expect(document.querySelector('[data-nothing]')?.textContent).toBe(
      'Nothing in the NBA by that name.'
    )
    vi.mocked(usePlayerIndex).mockReturnValue({ value: null, loading: true, error: null })
    fireEvent.change(input()!, { target: { value: 'zqx' } })
    expect(document.querySelector('[data-nothing]')).toBeNull()
  })

  it('shows a failed players read in the players’ place, never “nothing by that name”', async () => {
    vi.mocked(usePlayerIndex).mockReturnValue({
      value: null,
      loading: false,
      error: 'Worker gone.'
    })
    await open()
    fireEvent.change(input()!, { target: { value: 'jokic' } })
    expect(document.querySelector('[data-index-error]')?.textContent).toBe(
      'Players could not be read: Worker gone.'
    )
    expect(document.querySelector('[data-nothing]')).toBeNull()
  })

  it('keeps the highlight on the option walked to when rows arrive above it', async () => {
    vi.mocked(usePlayerIndex).mockReturnValue({ value: null, loading: true, error: null })
    const { rerender } = await open()
    fireEvent.change(input()!, { target: { value: 'den' } })
    const team = document.querySelector<HTMLElement>('[data-option="team:1610612743"]')!
    fireEvent.pointerMove(team)
    expect(team.dataset.active).toBe('')
    // The index arrives: players named Den… come first in the list.
    vi.mocked(usePlayerIndex).mockReturnValue({
      value: [
        { id: 'dv', name: 'Denzel Valentine', lastSeason: 2022, team: 'CHI' },
        { id: 'dg', name: 'Dennis Smith Jr.', lastSeason: 2025, team: 'BKN' }
      ],
      loading: false,
      error: null
    })
    rerender(<JumpBox data={{ ...data }} recent={[]} {...actions} />)
    expect(document.querySelector('[data-option^="player:"]')).not.toBeNull()
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenTeam).toHaveBeenCalledWith('1610612743')
    expect(actions.onOpenPlayer).not.toHaveBeenCalled()
  })

  // B2 of the box's verifier: no hold. The highlight is the first option until the reader moves it,
  // so rows arriving first (the players once the index is read) take it; walked to, it stays.
  it('keeps the highlight on the first option until the reader moves it, then on theirs', async () => {
    vi.mocked(usePlayerIndex).mockReturnValue({ value: null, loading: true, error: null })
    const { rerender } = await open()
    fireEvent.change(input()!, { target: { value: 'den' } })
    const active = (): string | undefined =>
      document.querySelector<HTMLElement>('[data-option][data-active]')?.dataset.option
    expect(active()).toBe('team:1610612743')
    // Long after: no time makes the first option the reader's.
    await new Promise((r) => setTimeout(r, 450))
    const denzel = [{ id: 'dv', name: 'Denzel Valentine', lastSeason: 2022, team: 'CHI' }]
    vi.mocked(usePlayerIndex).mockReturnValue({ value: denzel, loading: false, error: null })
    rerender(<JumpBox data={{ ...data }} recent={[]} {...actions} />)
    expect(active()).toBe('player:dv')
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenPlayer).toHaveBeenCalledWith('dv', 2022)
  })

  it('keeps an option walked to over rows arriving above it', async () => {
    vi.mocked(usePlayerIndex).mockReturnValue({ value: null, loading: true, error: null })
    const { rerender } = await open()
    fireEvent.change(input()!, { target: { value: 'den' } })
    // Walked to (down and back up lands on it again, by the reader's own keys).
    fireEvent.keyDown(input()!, { key: 'ArrowDown' })
    fireEvent.keyDown(input()!, { key: 'ArrowUp' })
    const denzel = [{ id: 'dv', name: 'Denzel Valentine', lastSeason: 2022, team: 'CHI' }]
    vi.mocked(usePlayerIndex).mockReturnValue({ value: denzel, loading: false, error: null })
    rerender(<JumpBox data={{ ...data }} recent={[]} {...actions} />)
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenTeam).toHaveBeenCalledWith('1610612743')
  })

  // B2: an option walked to that goes is forgotten; coming back, it does not pull the highlight.
  it('forgets an option walked to once it goes, so its return moves nothing', async () => {
    const both = [
      { id: 'dv', name: 'Denzel Valentine', lastSeason: 2022, team: 'CHI' },
      { id: 'dw', name: 'Dennis Smith', lastSeason: 2024, team: 'BKN' }
    ]
    vi.mocked(usePlayerIndex).mockReturnValue({ value: both, loading: false, error: null })
    const { rerender } = await open()
    fireEvent.change(input()!, { target: { value: 'den' } })
    const active = (): string | undefined =>
      document.querySelector<HTMLElement>('[data-option][data-active]')?.dataset.option
    fireEvent.keyDown(input()!, { key: 'ArrowDown' })
    expect(active()).toBe('player:dw')
    // Read again without Dennis: the highlight is the first option.
    vi.mocked(usePlayerIndex).mockReturnValue({
      value: both.slice(0, 1),
      loading: false,
      error: null
    })
    rerender(<JumpBox data={{ ...data }} recent={[]} {...actions} />)
    expect(active()).toBe('player:dv')
    // Back again: the highlight stays on the first option.
    vi.mocked(usePlayerIndex).mockReturnValue({ value: both, loading: false, error: null })
    rerender(<JumpBox data={{ ...data, version: 'b2' }} recent={[]} {...actions} />)
    expect(active()).toBe('player:dv')
  })

  // B4: a name typed before a question the league cannot answer: no "missing" answer at all.
  it('shows no missing answer over a name, and says none', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const without = catalogue.filter((m) => m.id !== 'dist_miles')
      vi.mocked(usePlayerIndex).mockReturnValue({
        value: [{ id: 'mb', name: 'Miles Bridges', lastSeason: 2026, team: 'CHA' }],
        loading: false,
        error: null
      })
      await open({ ...data, catalogue: without, byId: new Map(without.map((m) => [m.id, m])) })
      fireEvent.change(input()!, { target: { value: 'Miles' } })
      expect(document.querySelector('[data-answer]')).toBeNull()
      act(() => vi.advanceTimersByTime(600))
      const live = document.querySelector('[data-jump-live]')!.textContent
      expect(live).not.toContain('Not recorded')
      expect(
        document.querySelector<HTMLElement>('[data-option][data-active]')?.dataset.option
      ).toBe('player:mb')
    } finally {
      vi.useRealTimers()
    }
  })

  it('names the answer for a screen reader, says its state once, and lists options alone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const rest = (): void => {
      act(() => {
        vi.advanceTimersByTime(LIVE_REST_MS + 50)
      })
    }
    await open()
    fireEvent.change(input()!, { target: { value: 'who blocks shots' } })
    const answer = document.querySelector('[data-answer="board"]')!
    expect(answer.getAttribute('role')).toBe('option')
    expect(answer.getAttribute('aria-label')).toBe(
      'Answer: Blocks. Wembanyama leads with 3.8. Enter opens the leaderboard.'
    )
    const live = (): string | null | undefined =>
      document.querySelector('[role=status][data-jump-live]')?.textContent
    rest()
    // B6: the statistic and its leader, said once the text rests.
    expect(live()).toMatch(/^Answer: Blocks\. Wembanyama leads with 3\.8\. \d+ results\.$/)
    fireEvent.change(input()!, { target: { value: 'zq' } })
    rest()
    expect(live()).toContain('Nothing in the NBA by that name.')
    fireEvent.change(input()!, { target: { value: 'who is the tallest' } })
    rest()
    expect(live()).toContain('No question in the list matches')
    vi.useRealTimers()
    // Inside the list, any text stands in an option or is hidden from the reading.
    const listbox = document.querySelector('[role=listbox]')!
    for (const p of listbox.querySelectorAll('p, section')) {
      const inOption = p.closest('[role=option]') !== null
      const hidden = p.closest('[aria-hidden="true"]') !== null
      expect(inOption || hidden, p.outerHTML.slice(0, 80)).toBe(true)
    }
  })

  // B6: the live region speaks once the text has rested, one message, never one per keystroke; its
  // timer goes with the box.
  it('speaks once the text rests, not on each keystroke, and leaves no timer behind', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false })
    // The live region's own timers, by their delay: each set is cleared by the time the box goes.
    const set = new Set<unknown>()
    const realSet = globalThis.setTimeout
    const realClear = globalThis.clearTimeout
    const spySet = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: () => void,
      ms?: number
    ) => {
      const id = realSet(fn, ms)
      if (ms === LIVE_REST_MS) set.add(id)
      return id
    }) as typeof setTimeout)
    const spyClear = vi.spyOn(globalThis, 'clearTimeout').mockImplementation(((id: unknown) => {
      set.delete(id)
      return realClear(id as Parameters<typeof clearTimeout>[0])
    }) as typeof clearTimeout)
    try {
      const { unmount } = render(<JumpBox data={data} recent={[]} {...actions} />)
      act(ctrlK)
      const live = (): string | null | undefined =>
        document.querySelector('[data-jump-live]')?.textContent
      const said: string[] = []
      for (const t of ['?', 'w', 'who', 'who b', 'who blocks']) {
        fireEvent.change(input()!, { target: { value: t } })
        act(() => vi.advanceTimersByTime(120))
        said.push(live() ?? '')
      }
      expect(said.every((x) => x === '')).toBe(true)
      act(() => vi.advanceTimersByTime(LIVE_REST_MS))
      expect(live()).toMatch(/^Answer: Blocks\./)
      fireEvent.change(input()!, { target: { value: 'who blocks s' } })
      expect(set.size).toBe(1)
      unmount()
      expect(set.size).toBe(0)
    } finally {
      spySet.mockRestore()
      spyClear.mockRestore()
      vi.useRealTimers()
    }
  })

  it('does nothing on Enter while an input method composes', async () => {
    await open()
    fireEvent.change(input()!, { target: { value: 'jokic' } })
    fireEvent.keyDown(input()!, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input()!, { key: 'Enter', keyCode: 229 })
    expect(actions.onOpenPlayer).not.toHaveBeenCalled()
    fireEvent.keyDown(input()!, { key: 'Enter' })
    expect(actions.onOpenPlayer).toHaveBeenCalledWith('203999', 2026)
  })
})
