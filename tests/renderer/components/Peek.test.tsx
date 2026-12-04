// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { api } from '@/lib/api'
import { PeekKeys, PeekName, PeekProvider, type PeekActions } from '@/components/stats/Peek'
import { OVERVIEW_SECTION } from '@/lib/stats/player'
import type { StatsQuery, StatsResult, StatsSeason } from '@shared/stats/types'
import type { StatsData } from '@/lib/stats/useStats'
import { catalogueFixture } from '../../fixtures/catalogue'

vi.mock('@/lib/api', () => ({
  api: { stats: { query: vi.fn(), games: vi.fn() } }
}))

const CATALOGUE = catalogueFixture()
const SEASONS = [
  {
    season: 2025,
    firstDate: '2024-10-22',
    lastDate: '2025-04-13',
    types: [{ type: 'regular', games: 1230 }],
    teams: [
      {
        id: '1610612743',
        code: 'DEN',
        name: 'Denver Nuggets',
        conference: 'west',
        division: 'northwest',
        primary: '0e2240',
        alternate: 'fec524'
      }
    ]
  }
] as unknown as StatsSeason[]

const DATA: StatsData = {
  status: null,
  catalogue: CATALOGUE,
  byId: new Map(CATALOGUE.map((m) => [m.id, m])),
  seasons: SEASONS,
  version: 'v1',
  error: null
}

function answer(q: StatsQuery): StatsResult {
  const rows = (q.scope.players ?? ['203999', '2']).map((id, i) => ({
    id,
    name: id,
    team: 'DEN',
    position: 'C',
    group: {},
    games: 70,
    values: Object.fromEntries(
      [...OVERVIEW_SECTION.metrics, 'min'].map((m) => [
        m,
        { value: 10 - i, raw: 10, sample: 100, qualified: true, percentile: null, rank: null }
      ])
    )
  }))
  return {
    grain: 'season',
    columns: q.metrics.map(
      (id) => ({ id, label: id, direction: 'higher' }) as StatsResult['columns'][number]
    ),
    rows,
    total: rows.length,
    notes: [],
    ms: 1
  }
}

function actions(over: Partial<PeekActions> = {}): PeekActions {
  return {
    data: DATA,
    scope: { season: 2025, seasonType: 'regular', range: { kind: 'season' } },
    onOpenPlayer: vi.fn(),
    onOpenTeam: vi.fn(),
    inCompare: () => false,
    addCompare: vi.fn(),
    openCompare: vi.fn(),
    ...over
  }
}

const TARGET = { entity: 'player' as const, id: '203999', name: 'Nikola Jokić' }

function draw(
  a: PeekActions = actions(),
  onRow = vi.fn()
): { row: HTMLElement; name: HTMLElement; onRow: typeof onRow } {
  render(
    <PeekProvider actions={a}>
      <PeekKeys>
        <div role="table">
          <button type="button" role="row" onClick={onRow}>
            <PeekName target={TARGET}>Nikola Jokić</PeekName>
          </button>
          <button type="button" role="row">
            Next row
          </button>
        </div>
      </PeekKeys>
    </PeekProvider>
  )
  const row = screen.getAllByRole('row')[0]
  const name = row.querySelector<HTMLElement>('[data-peek]') as HTMLElement
  return { row, name, onRow }
}

const card = (): HTMLElement | null => document.querySelector('[data-peek-card]')

/** A real move of the pointer over an element: the window hears it first, as in the app. */
function moveOver(el: HTMLElement, x: number, y: number): void {
  fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerType: 'mouse' })
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    }
  )
  vi.mocked(api.stats.query).mockImplementation(async (_l, q) => answer(q))
  vi.mocked(api.stats.games).mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('the peek opens on Space and never steals the focus', () => {
  it('opens on Space on a focused row, keeps the focus there, and does not open the page', async () => {
    const { row, onRow } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    fireEvent.keyUp(row, { key: ' ' })
    expect(await screen.findByRole('dialog', { name: 'Nikola Jokić, 2024-25' })).toBeTruthy()
    expect(document.activeElement).toBe(row)
    expect(onRow).not.toHaveBeenCalled()
    expect(await screen.findByText('10.0 PTS · 10.0 REB · 10.0 AST · 70 G')).toBeTruthy()
    // A centre's bars: rebounds, shooting, blocks.
    expect(
      [...card()!.querySelectorAll('[data-metric]')].map((e) => e.getAttribute('data-metric'))
    ).toEqual(['trb_pct', 'ts_pct', 'blk'])
  })

  it('closes on Escape and gives the focus back to the row', async () => {
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    // Tab from the row goes into the card.
    fireEvent.keyDown(row, { key: 'Tab' })
    expect(card()!.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' })
    expect(card()).toBeNull()
    expect(document.activeElement).toBe(row)
  })

  it('Space again closes it', async () => {
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.keyDown(row, { key: ' ' })
    expect(card()).toBeNull()
  })
})

describe('the peek opens on a rest, not a pass', () => {
  it('opens once the pointer rests on the name', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name, 10, 10)
    act(() => vi.advanceTimersByTime(299))
    expect(card()).toBeNull()
    act(() => vi.advanceTimersByTime(2))
    expect(card()).not.toBeNull()
  })

  it('opens nothing when the pointer passes over the name', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name, 10, 10)
    act(() => vi.advanceTimersByTime(120))
    fireEvent.pointerLeave(name)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('opens nothing from J, K or the arrows, even under a resting pointer', () => {
    vi.useFakeTimers()
    const { name, row } = draw()
    moveOver(name, 10, 10)
    fireEvent.keyDown(row, { key: 'j' })
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
    fireEvent.keyDown(row, { key: 'ArrowDown' })
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('opens nothing for a list moved under a still pointer', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name, 10, 10)
    fireEvent.pointerLeave(name)
    act(() => vi.advanceTimersByTime(600))
    // The row arrives under the pointer by a scroll: the event comes with no move.
    moveOver(name, 10, 10)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('closes on leaving, unless the pointer goes into the card', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name, 10, 10)
    act(() => vi.advanceTimersByTime(300))
    fireEvent.pointerLeave(name)
    fireEvent.pointerEnter(card()!)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).not.toBeNull()
    fireEvent.pointerLeave(card()!)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })
})

describe('the card’s actions', () => {
  it('adds to Compare, and opens the page through the app', async () => {
    const a = actions()
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: /Compare/ }))
    expect(a.addCompare).toHaveBeenCalledWith({ entity: 'player', id: '203999' })
    fireEvent.click(screen.getByRole('button', { name: 'Open page' }))
    expect(a.onOpenPlayer).toHaveBeenCalledWith('203999')
    expect(card()).toBeNull()
  })

  it('opens Compare for a player already picked', async () => {
    const a = actions({ inCompare: () => true })
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: /In Compare/ }))
    expect(a.openCompare).toHaveBeenCalledWith({ entity: 'player', id: '203999' })
    expect(a.addCompare).not.toHaveBeenCalled()
  })
})
