// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { api } from '@/lib/api'
import { PeekProvider, type PeekActions } from '@/components/stats/Peek'
import { peekTargetOf } from '@/lib/stats/peek'
import { forgetLinkRest, linkRest, type LinkTarget } from '@/lib/linkRest'
import { NOT_DIVISION_I, OUTSIDE_POOL, OVERVIEW_SECTION } from '@/lib/stats/player'
import { currentLeague, setLeague } from '@/lib/stats/league'
import type { StatsQuery, StatsResult, StatsSeason } from '@shared/stats/types'
import type { StatsData } from '@/lib/stats/useStats'
import { catalogueFixture } from '../../fixtures/catalogue'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import { emptyFavourites } from '@shared/favourites'
import { DEFAULT_COMPARE } from '@/lib/stats/compare'
import { OVERLAYS, OVER_THE_PAGE } from '@/lib/overlays'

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
    page: 'p1',
    onOpenPlayer: vi.fn(),
    onOpenTeam: vi.fn(),
    compare: DEFAULT_COMPARE,
    toggleCompare: vi.fn(() => 'added' as const),
    openCompare: vi.fn(),
    ...over
  }
}

const JOKIC: LinkTarget = { kind: 'player', id: '203999', league: 'nba' }
const MURRAY: LinkTarget = { kind: 'player', id: '2', league: 'nba' }

function draw(
  a: PeekActions = actions(),
  onRow = vi.fn(),
  second: LinkTarget = MURRAY,
  first: LinkTarget = JOKIC
): {
  row: HTMLElement
  name: HTMLElement
  other: HTMLElement
  onRow: typeof onRow
  redraw: (b: PeekActions) => void
} {
  // A provider above, as in the app, so the card's star shows.
  const favourites: Favourites = {
    players: new Set(),
    teams: new Set(),
    isFavourite: () => false,
    toggle: vi.fn(() => Promise.resolve('stored' as const)),
    all: emptyFavourites(),
    ready: true
  }
  const tree = (b: PeekActions): React.JSX.Element => (
    <FavouritesContext.Provider value={favourites}>
      <PeekProvider actions={b}>
        <div role="table" data-season="2025">
          <button type="button" role="row" onClick={onRow}>
            <span {...linkRest(first)}>Nikola Jokić</span>
          </button>
          <button type="button" role="row">
            <span {...linkRest(second)}>Jamal Murray</span>
          </button>
        </div>
      </PeekProvider>
    </FavouritesContext.Provider>
  )
  const drawn = render(tree(a))
  const [row, next] = screen.getAllByRole('row')
  const name = row.querySelector<HTMLElement>('[data-link]') as HTMLElement
  const other = next.querySelector<HTMLElement>('[data-link]') as HTMLElement
  return { row, name, other, onRow, redraw: (b) => drawn.rerender(tree(b)) }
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

  it('says a reason two bars share once under them, each bar keeping its own (T1917)', async () => {
    const R = 'Recorded from 2013-14.'
    const out = new Set(['trb_pct', 'blk'])
    vi.mocked(api.stats.query).mockImplementation((_league, q) => {
      const a = answer(q)
      return Promise.resolve({
        ...a,
        columns: a.columns.map((c) => (out.has(c.id) ? { ...c, reason: R } : c)),
        rows: a.rows.map((r) => ({
          ...r,
          values: Object.fromEntries(
            Object.entries(r.values).map(([m, v]) => [m, out.has(m) ? { ...v, value: null } : v])
          )
        }))
      })
    })
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    fireEvent.keyUp(row, { key: ' ' })
    await screen.findByRole('dialog', { name: 'Nikola Jokić, 2024-25' })
    await vi.waitFor(() => expect(card()!.querySelector('[data-shared-reason]')).toBeTruthy())
    expect([...card()!.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent)).toEqual(
      [R]
    )
    for (const m of out) {
      const own = card()!.querySelector(`[data-metric="${m}"] [title="${R}"]`)
      expect(own?.querySelector('.sr-only')?.textContent).toBe(R)
    }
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

  it('gives the focus back to the row when a scroll closes the card with the focus in it (T1909)', async () => {
    const { row } = draw()
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.keyDown(row, { key: 'Tab' })
    expect(card()!.contains(document.activeElement)).toBe(true)
    act(() => {
      fireEvent.scroll(document)
    })
    expect(card()).toBeNull()
    expect(document.activeElement).toBe(row)
  })

  it('brings a focused name scrolled out of view into view before its card opens (T1909)', async () => {
    const { row, name } = draw()
    // The row kept drawn by a long list, 2,000 px below the window.
    vi.spyOn(name, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 2000,
      top: 2000,
      bottom: 2020,
      left: 0,
      right: 100,
      width: 100,
      height: 20,
      toJSON: () => ({})
    })
    const into = vi.fn()
    name.scrollIntoView = into
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    expect(into).toHaveBeenCalledWith({ block: 'nearest' })
    expect(card()).toBeNull()
    expect(await screen.findByRole('dialog', { name: 'Nikola Jokić, 2024-25' })).toBeTruthy()
  })

  it('counts a name under the sticky head its scroll-margin-top names as out of view (T1909)', async () => {
    const { row, name } = draw()
    const rect = (top: number, bottom: number): DOMRect =>
      ({
        x: 0,
        y: top,
        top,
        bottom,
        left: 0,
        right: 100,
        width: 100,
        height: bottom - top
      }) as DOMRect
    // The table scrolls in a panel from 100 px down the window; its head covers the first 53 px, and
    // the name, at 120, sits under it: inside the panel and the window, but not seen.
    const panel = row.parentElement as HTMLElement
    Object.defineProperty(panel, 'scrollHeight', { value: 2000, configurable: true })
    Object.defineProperty(panel, 'clientHeight', { value: 500, configurable: true })
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(rect(100, 600))
    vi.spyOn(name, 'getBoundingClientRect').mockReturnValue(rect(120, 140))
    name.style.scrollMarginTop = '53px'
    const into = vi.fn()
    name.scrollIntoView = into
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    expect(into).toHaveBeenCalledWith({ block: 'nearest' })
    expect(await screen.findByRole('dialog', { name: 'Nikola Jokić, 2024-25' })).toBeTruthy()
  })

  it('opens the card in place for a name shown below the head', () => {
    const { row, name } = draw()
    const rect = (top: number, bottom: number): DOMRect =>
      ({
        x: 0,
        y: top,
        top,
        bottom,
        left: 0,
        right: 100,
        width: 100,
        height: bottom - top
      }) as DOMRect
    const panel = row.parentElement as HTMLElement
    Object.defineProperty(panel, 'scrollHeight', { value: 2000, configurable: true })
    Object.defineProperty(panel, 'clientHeight', { value: 500, configurable: true })
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(rect(100, 600))
    vi.spyOn(name, 'getBoundingClientRect').mockReturnValue(rect(160, 180))
    name.style.scrollMarginTop = '53px'
    const into = vi.fn()
    name.scrollIntoView = into
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    expect(into).not.toHaveBeenCalled()
    expect(card()).not.toBeNull()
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
      'Nikola Jokić. 2024-25 · per game. DEN · C. 10.0 PTS · 10.0 REB · 10.0 AST · 70 G. Total rebound percentage 1,000.0%, 100th percentile; True shooting percentage 1,000.0%, 100th percentile; Blocks 10.0, 100th percentile. Percentiles among qualified centers'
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
    expect(a.toggleCompare).toHaveBeenCalledWith(
      expect.objectContaining({ entity: 'player', id: '203999' })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open page' }))
    expect(a.onOpenPlayer).toHaveBeenCalledWith('203999')
    expect(card()).toBeNull()
  })

  it('opens Compare for a player already picked', async () => {
    const a = actions({ compare: { ...DEFAULT_COMPARE, slots: ['203999', null, null] } })
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: /In Compare/ }))
    expect(a.openCompare).toHaveBeenCalledWith({ entity: 'player', id: '203999' })
    expect(a.toggleCompare).not.toHaveBeenCalled()
  })
})

describe('C picks for Compare (T1916)', () => {
  it('toggles the subject Space would peek, with its name', () => {
    const a = actions()
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: 'c' })
    // With the name on the row it was made on, for the first pick to keep in view.
    expect(a.toggleCompare).toHaveBeenCalledWith({
      entity: 'player',
      id: '203999',
      name: 'Nikola Jokić',
      on: row.querySelector('[data-link]')
    })
    expect(card()).toBeNull()
  })

  it('toggles the open card’s subject when the focus is in the card', async () => {
    const a = actions()
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: ' ' })
    await screen.findByRole('dialog')
    fireEvent.keyDown(row, { key: 'Tab' })
    fireEvent.keyDown(document.activeElement as Element, { key: 'C' })
    expect(a.toggleCompare).toHaveBeenCalledWith(
      expect.objectContaining({ entity: 'player', id: '203999' })
    )
  })

  it('leaves a text field, Ctrl+C and a held key alone', () => {
    const a = actions()
    const { row } = draw(a)
    row.focus()
    fireEvent.keyDown(row, { key: 'c', ctrlKey: true })
    fireEvent.keyDown(row, { key: 'c', repeat: true })
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    fireEvent.keyDown(input, { key: 'c' })
    input.remove()
    expect(a.toggleCompare).not.toHaveBeenCalled()
  })
})

/** A few lines of page around the rows: a list, a star, another league's row, a panel that scrolls. */
function drawPage(a: PeekActions = actions()): void {
  render(
    <PeekProvider actions={a}>
      <div data-season="2025">
        <div data-testid="panel" style={{ overflow: 'auto' }}>
          <div role="row" data-testid="star-row">
            <span {...linkRest(JOKIC)}>Nikola Jokić</span>
            <button type="button" aria-label="Star">
              ★
            </button>
          </div>
          <button type="button" role="row" data-testid="other-league">
            <span {...linkRest({ kind: 'player', id: '9', league: 'wnba' })}>A’ja Wilson</span>
          </button>
        </div>
        <div tabIndex={0} aria-label="Players" data-testid="rail">
          <button type="button" {...linkRest(JOKIC)}>
            Nikola Jokić
          </button>
          <button type="button" aria-current="true" {...linkRest(MURRAY)}>
            Jamal Murray
          </button>
        </div>
        <button type="button" data-testid="elsewhere">
          Elsewhere
        </button>
      </div>
    </PeekProvider>
  )
}

/** Space as the browser sends it; false when something prevented its default. */
const space = (el: Element): boolean => fireEvent.keyDown(el, { key: ' ' })

describe('Space opens a card only from a name, a row or a list with a row on', () => {
  it('leaves Space to the page with the focus on the body', () => {
    drawPage()
    expect(space(document.body)).toBe(true)
    expect(card()).toBeNull()
  })

  it('opens the rail’s player on show, not its first row', async () => {
    drawPage()
    const rail = screen.getByTestId('rail')
    rail.focus()
    expect(space(rail)).toBe(false)
    expect(await screen.findByRole('dialog', { name: /^Jamal Murray/ })).toBeTruthy()
  })

  it('leaves a star’s Space to the star, in a row with a name', () => {
    drawPage()
    const star = screen.getByRole('button', { name: 'Star' })
    star.focus()
    expect(space(star)).toBe(true)
    expect(card()).toBeNull()
  })

  it('takes nothing from another league’s row, on the press or the release', () => {
    drawPage()
    const row = screen.getByTestId('other-league')
    row.focus()
    expect(space(row)).toBe(true)
    expect(fireEvent.keyUp(row, { key: ' ' })).toBe(true)
    expect(card()).toBeNull()
  })

  it('opens the player’s card from a focused row holding their team’s name too', async () => {
    render(
      <PeekProvider actions={actions()}>
        <div data-season="2025">
          <div role="row" tabIndex={0} data-testid="two">
            <span {...linkRest({ kind: 'team', id: '1610612743', league: 'nba' })}>DEN</span>
            <span {...linkRest(JOKIC)}>Nikola Jokić</span>
          </div>
        </div>
      </PeekProvider>
    )
    const row = screen.getByTestId('two')
    row.focus()
    expect(space(row)).toBe(false)
    expect(await screen.findByRole('dialog', { name: /^Nikola Jokić/ })).toBeTruthy()
  })

  it('keeps the card as it is while Space is held down', async () => {
    const { row } = draw()
    row.focus()
    space(row)
    await screen.findByRole('dialog')
    for (let i = 0; i < 4; i++) {
      expect(fireEvent.keyDown(row, { key: ' ', repeat: true })).toBe(false)
    }
    expect(card()).not.toBeNull()
  })

  it('closes a card Space opened when a panel holding its name scrolls', async () => {
    drawPage()
    const rail = screen.getByTestId('rail')
    rail.focus()
    space(rail)
    await screen.findByRole('dialog')
    fireEvent.scroll(rail)
    expect(card()).toBeNull()
  })
})

describe('a card the pointer opened steals nothing', () => {
  it('opens no card when the name is pressed during the wait', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(200))
    fireEvent.pointerDown(name, { pointerType: 'mouse', button: 0 })
    act(() => vi.advanceTimersByTime(400))
    expect(card()).toBeNull()
  })

  it('opens no card when the page changes during the wait', () => {
    vi.useFakeTimers()
    const a = actions()
    const { name, redraw } = draw(a)
    moveOver(name)
    act(() => vi.advanceTimersByTime(200))
    redraw({ ...a, page: 'p2' })
    act(() => vi.advanceTimersByTime(400))
    expect(card()).toBeNull()
  })

  it('opens no card when the window loses focus during the wait', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(200))
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    act(() => vi.advanceTimersByTime(400))
    expect(card()).toBeNull()
  })

  it('leaves nothing behind when it goes with a card still waiting', () => {
    vi.useFakeTimers()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(200))
    cleanup()
    act(() => vi.advanceTimersByTime(400))
    expect(card()).toBeNull()
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })

  it('does not bring an old card back when the page comes back (Back, then Forward)', () => {
    vi.useFakeTimers()
    const a = actions()
    const { name, redraw } = draw(a)
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()).not.toBeNull()
    redraw({ ...a, page: 'p2' })
    redraw({ ...a, page: 'p1' })
    expect(card()).toBeNull()
  })

  it('closes on a change of page', () => {
    vi.useFakeTimers()
    const a = actions()
    const { name, redraw } = draw(a)
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()).not.toBeNull()
    redraw({ ...a, page: 'p2' })
    expect(card()).toBeNull()
  })

  it('leaves Ctrl+Z and Alt+Left to the page: neither guard counts it', () => {
    vi.useFakeTimers()
    const { name } = draw()
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()?.getAttribute('data-peek-via')).toBe('pointer')
    expect(document.querySelector(OVER_THE_PAGE)).toBeNull()
    expect(document.querySelector(OVERLAYS)).toBeNull()
  })

  it('changes nothing about Tab', () => {
    vi.useFakeTimers()
    drawPage()
    const elsewhere = screen.getByTestId('elsewhere')
    elsewhere.focus()
    const name = screen.getByTestId('star-row').querySelector('[data-link]') as HTMLElement
    moveOver(name)
    act(() => vi.advanceTimersByTime(300))
    expect(card()).not.toBeNull()
    expect(fireEvent.keyDown(elsewhere, { key: 'Tab' })).toBe(true)
    expect(card()!.contains(document.activeElement)).toBe(false)
  })
})

describe('the card’s Compare never drops a pick', () => {
  it('is refused, and says why, while Compare holds the other kind or is full', async () => {
    const teams = actions({
      compare: { ...DEFAULT_COMPARE, entity: 'team', slots: ['1', null, null] }
    })
    const { row } = draw(teams)
    row.focus()
    space(row)
    await screen.findByRole('dialog')
    const button = screen.getByRole('button', { name: /^Compare/ }) as HTMLButtonElement
    // Refused but in the Tab order, so its reason is heard, once and in the tray's words; a press
    // does nothing, so the tray does not say it again (T1916).
    const why = 'Compare holds teams. Clear the tray to compare players'
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(teams.toggleCompare).not.toHaveBeenCalled()
    expect(teams.openCompare).not.toHaveBeenCalled()
    expect(screen.getByText(why)).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain(why)
    cleanup()
    const full = actions({ compare: { ...DEFAULT_COMPARE, slots: ['7', '8', '9'] } })
    const again = draw(full)
    again.row.focus()
    space(again.row)
    await screen.findByRole('dialog')
    expect(screen.getByText('Compare is full, 3 of 3. Remove one to add Nikola Jokić')).toBeTruthy()
    expect(full.toggleCompare).not.toHaveBeenCalled()
  })
})

describe('the card ranks among the page’s pool', () => {
  it('waits for a player’s own position when their row has none: one pool, not two', async () => {
    vi.mocked(api.stats.query).mockImplementation(async (_l, q) => {
      const r = answer(q)
      return { ...r, rows: r.rows.map((x) => ({ ...x, position: null })) }
    })
    let give: (v: unknown) => void = () => {}
    vi.mocked(api.stats.player).mockImplementation(
      () => new Promise((resolve) => (give = resolve)) as never
    )
    const { row } = draw()
    row.focus()
    space(row)
    await screen.findByRole('dialog')
    // The season row is in; the player's own position is not yet: no pool is asked for.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    const pools = (): StatsQuery[] =>
      vi
        .mocked(api.stats.query)
        .mock.calls.map(([, q]) => q)
        .filter((q) => q.limit === 1000)
    expect(pools()).toEqual([])
    await act(async () => {
      give({ id: '203999', name: 'Nikola Jokić', position: 'G' })
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(pools().map((q) => q.scope.positions)).toEqual([['G']])
  })
})

describe('a player outside the pool the card ranks among', () => {
  // A college league, where the page reads a missing player alone (`manyRows`); DEN is among the
  // season's teams, so Division I.
  beforeEach(() => setLeague('ncaam'))
  afterEach(() => setLeague('nba'))
  /** The pool cut at 1,000 of 2,000 without the player; their own line read answers alone. */
  function outside(underOn: string[] = []): void {
    vi.mocked(api.stats.query).mockImplementation(async (_l, q) => {
      const r = answer(q)
      if (q.limit === 1000) {
        const rows = Array.from({ length: 1000 }, (_, i) => ({ ...r.rows[1], id: `x${i}` }))
        return { ...r, rows, total: 2000 }
      }
      return {
        ...r,
        rows: r.rows.map((x) => ({
          ...x,
          values: Object.fromEntries(
            Object.entries(x.values).map(([m, v]) => [
              m,
              underOn.includes(m) ? { ...v, qualified: false } : v
            ])
          )
        }))
      }
    })
  }
  const open = async (): Promise<void> => {
    const league = currentLeague().id
    const { row } = draw(actions(), vi.fn(), { ...MURRAY, league }, { ...JOKIC, league })
    row.focus()
    space(row)
    await screen.findByRole('dialog')
    await vi.waitFor(() => expect(card()!.querySelectorAll('[data-metric]').length).toBe(3))
  }

  it('gives a bar the pool would rank the reason, never an empty track, said once under the bars', async () => {
    outside()
    await open()
    await vi.waitFor(() => expect(card()!.querySelector('[data-shared-reason]')).toBeTruthy())
    expect(card()!.querySelectorAll('[data-below-sample]')).toHaveLength(0)
    expect([...card()!.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent)).toEqual(
      [OUTSIDE_POOL]
    )
    for (const bar of card()!.querySelectorAll('[data-metric]')) {
      expect(bar.querySelector(`[title="${OUTSIDE_POOL}"] .sr-only`)?.textContent).toBe(
        OUTSIDE_POOL
      )
    }
  })

  it('says the Division I reason for a team the season does not list, never the cut', async () => {
    outside()
    const base = vi.mocked(api.stats.query).getMockImplementation()!
    vi.mocked(api.stats.query).mockImplementation(async (l, q) => {
      const r = await base(l, q)
      return q.limit === 1000 ? r : { ...r, rows: r.rows.map((x) => ({ ...x, team: 'BLM' })) }
    })
    await open()
    await vi.waitFor(() => expect(card()!.querySelector('[data-shared-reason]')).toBeTruthy())
    expect([...card()!.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent)).toEqual(
      [NOT_DIVISION_I]
    )
    expect(card()!.textContent).not.toContain(OUTSIDE_POOL)
  })

  it('keeps the NBA’s card as it was: empty tracks and its own words, no reason on a bar', async () => {
    setLeague('nba')
    outside()
    await open()
    await vi.waitFor(() => expect(card()!.querySelectorAll('[data-below-sample]').length).toBe(3))
    expect(card()!.querySelector('[data-shared-reason]')).toBeNull()
  })

  it('keeps the empty track on a bar under its sample, beside the bars that carry the reason', async () => {
    outside(['ts_pct'])
    await open()
    await vi.waitFor(() => expect(card()!.querySelector('[data-below-sample]')).toBeTruthy())
    const under = card()!.querySelector('[data-metric="ts_pct"]')!
    expect(under.querySelector('[data-below-sample]')).toBeTruthy()
    expect(under.textContent).not.toContain(OUTSIDE_POOL)
    for (const m of ['trb_pct', 'blk']) {
      const bar = card()!.querySelector(`[data-metric="${m}"]`)!
      expect(bar.querySelector('[data-below-sample]')).toBeNull()
      expect(bar.querySelector(`[title="${OUTSIDE_POOL}"]`)).toBeTruthy()
    }
  })
})

describe('peekTargetOf', () => {
  it('takes a linked row’s name from data-name, not its figures (T1916)', () => {
    const row = document.createElement('button')
    row.dataset.name = 'Nikola Jokić'
    row.textContent = '3Nikola JokićCDEN29.6'
    expect(peekTargetOf(JOKIC, row, 'nba')?.name).toBe('Nikola Jokić')
  })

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
    // A box score's section carries its game's type too.
    box.dataset.seasonType = 'playoffs'
    expect(peekTargetOf(JOKIC, link, 'nba')?.seasonType).toBe('playoffs')
    expect(peekTargetOf({ ...JOKIC, kind: 'game' }, link, 'nba')).toBeNull()
    expect(peekTargetOf(JOKIC, link, 'wnba')).toBeNull()
  })
})
