// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { PeekProvider, type PeekActions } from '@/components/stats/Peek'
import { peekTargetOf } from '@/lib/stats/peek'
import { forgetLinkRest, linkRest, type LinkTarget } from '@/lib/linkRest'
import { OVERVIEW_SECTION } from '@/lib/stats/player'
import type { StatsQuery, StatsResult, StatsSeason } from '@shared/stats/types'
import type { StatsData } from '@/lib/stats/useStats'
import { catalogueFixture } from '../../fixtures/catalogue'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import { emptyFavourites } from '@shared/favourites'

vi.mock('@/lib/api', () => ({
  api: { stats: { query: vi.fn(), games: vi.fn(), player: vi.fn() } }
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

const JOKIC: LinkTarget = { kind: 'player', id: '203999', league: 'nba' }
const MURRAY: LinkTarget = { kind: 'player', id: '2', league: 'nba' }

function draw(
  a: PeekActions = actions(),
  onRow = vi.fn(),
  second: LinkTarget = MURRAY
): { row: HTMLElement; name: HTMLElement; other: HTMLElement; onRow: typeof onRow } {
  // A provider above, as in the app, so the card's star shows.
  const favourites: Favourites = {
    players: new Set(),
    teams: new Set(),
    isFavourite: () => false,
    toggle: vi.fn(),
    all: emptyFavourites(),
    ready: true
  }
  render(
    <FavouritesContext.Provider value={favourites}>
      <PeekProvider actions={a}>
        <div role="table" data-season="2025">
          <button type="button" role="row" onClick={onRow}>
            <span {...linkRest(JOKIC)}>Nikola Jokić</span>
          </button>
          <button type="button" role="row">
            <span {...linkRest(second)}>Jamal Murray</span>
          </button>
        </div>
      </PeekProvider>
    </FavouritesContext.Provider>
  )
  const [row, next] = screen.getAllByRole('row')
  const name = row.querySelector<HTMLElement>('[data-link]') as HTMLElement
  const other = next.querySelector<HTMLElement>('[data-link]') as HTMLElement
  return { row, name, other, onRow }
}

const card = (): HTMLElement | null => document.querySelector('[data-peek-card]')

/** The reader's own move onto a link. */
function moveOver(el: HTMLElement): void {
  fireEvent.pointerMove(el, { clientX: 10, clientY: 10, movementX: 2, pointerType: 'mouse' })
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
  // The player's name as the league writes it, as the player page reads it.
  vi.mocked(api.stats.player).mockImplementation(
    async (_l, id) => ({ id, name: id === '2' ? 'Jamal Murray' : 'Nikola Jokić' }) as never
  )
})

afterEach(() => {
  cleanup()
  forgetLinkRest()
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

  it('Tab walks the star, Compare and Open page, and Shift+Tab leaves for the row', async () => {
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByText('10.0 PTS · 10.0 REB · 10.0 AST · 70 G')
    fireEvent.keyDown(row, { key: 'Tab' })
    const inside = [...card()!.querySelectorAll<HTMLElement>('button')]
    expect(inside.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'Add Nikola Jokić to favourites',
      'Compare',
      'Open page'
    ])
    expect(document.activeElement).toBe(inside[0])
    fireEvent.keyDown(inside[0], { key: 'Tab', shiftKey: true })
    // Leaving the card by the keyboard closes it, as Tab past its last control does.
    expect(document.activeElement).toBe(row)
    expect(card()).toBeNull()
  })

  it('gives a screen reader its name and the same facts', async () => {
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    const dialog = await screen.findByRole('dialog', { name: 'Nikola Jokić, 2024-25' })
    await screen.findByText('10.0 PTS · 10.0 REB · 10.0 AST · 70 G')
    expect(within(dialog).getByRole('status').textContent).toBe(
      'Nikola Jokić. 2024-25. DEN · C. 10.0 PTS · 10.0 REB · 10.0 AST · 70 G. Total rebound percentage 1,000.0%, 100th percentile; True shooting percentage 1,000.0%, 100th percentile; Blocks 10.0, 100th percentile. Percentiles among qualified centers'
    )
  })

  it('closes on a press on its name, and lets the press through', async () => {
    const { row, name, onRow } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.pointerDown(name, { pointerType: 'mouse', button: 0 })
    fireEvent.pointerUp(name, { pointerType: 'mouse', button: 0 })
    fireEvent.click(name)
    expect(card()).toBeNull()
    expect(onRow).toHaveBeenCalledTimes(1)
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
  it('opens 300 ms after the pointer settles on the name: the link’s rest, then the card’s own', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(299))
    expect(card()).toBeNull()
    act(() => vi.advanceTimersByTime(2))
    expect(card()).not.toBeNull()
  })

  it('opens nothing when the pointer passes over the name', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(120))
    fireEvent.pointerLeave(name)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('opens nothing from J, K or the arrows, even under a resting pointer', () => {
    vi.useFakeTimers()
    const { name, row } = draw()
    moveOver(name)
    fireEvent.keyDown(row, { key: 'j' })
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
    fireEvent.keyDown(row, { key: 'ArrowDown' })
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('lets a second name replace the card, never two', () => {
    vi.useFakeTimers()
    const { name, other } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()?.getAttribute('aria-label')).toBe('Nikola Jokić, 2024-25')
    fireEvent.pointerLeave(name)
    moveOver(other)
    act(() => vi.advanceTimersByTime(300))
    expect(document.querySelectorAll('[data-peek-card]')).toHaveLength(1)
    expect(card()?.getAttribute('aria-label')).toBe('Jamal Murray, 2024-25')
  })

  it('closes, without an error, when its name leaves the page', async () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()).not.toBeNull()
    // The observer hears the removal in a microtask.
    await act(async () => {
      name.closest('[role=row]')?.remove()
      await Promise.resolve()
    })
    expect(card()).toBeNull()
  })

  it('closes when a re-sort draws its row for someone else', async () => {
    const { row, name } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    // A held row re-used by the re-sort: same element, another player.
    await act(async () => {
      name.setAttribute('data-link', 'player:2:nba')
      await Promise.resolve()
    })
    expect(card()).toBeNull()
  })

  it('opens no card for a game, nor for a link into another league', () => {
    vi.useFakeTimers()
    const { other } = draw(actions(), vi.fn(), { kind: 'game', id: 'g1', league: 'nba' })
    moveOver(other)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
    cleanup()
    const drawn = draw(actions(), vi.fn(), { kind: 'player', id: '9', league: 'wnba' })
    moveOver(drawn.other)
    act(() => vi.advanceTimersByTime(600))
    expect(card()).toBeNull()
  })

  it('closes on leaving, unless the pointer goes into the card', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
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

describe('peekTargetOf', () => {
  it('takes the season from the nearest data-season and the name from the link', () => {
    const box = document.createElement('section')
    box.dataset.season = '2019'
    const link = document.createElement('span')
    link.textContent = ' Nikola Jokić '
    box.append(link)
    expect(peekTargetOf(JOKIC, link, 'nba')).toEqual({
      entity: 'player',
      id: '203999',
      name: 'Nikola Jokić',
      season: 2019
    })
    expect(peekTargetOf(JOKIC, document.createElement('span'), 'nba')?.season).toBeUndefined()
    expect(peekTargetOf({ ...JOKIC, kind: 'game' }, link, 'nba')).toBeNull()
    expect(peekTargetOf(JOKIC, link, 'wnba')).toBeNull()
  })
})
