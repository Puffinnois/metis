// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LeaderTable } from '@/components/stats/LeaderTable'
import { PLAYER_TABS, bestFirst, defaultBoard } from '@/lib/stats/leaderboard'
import { DoorProvider } from '@/lib/stats/doorway'
import type { StatsRow } from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'

const CATALOGUE = catalogueFixture()
const BY_ID = new Map(CATALOGUE.map((m) => [m.id, m]))
const BOARD = defaultBoard('player', PLAYER_TABS[0].id, BY_ID)
const ROWS: StatsRow[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `p${i}`,
  name: `Player ${i}`,
  team: 'DEN',
  position: 'G',
  group: {},
  games: 70,
  values: {}
}))

/** The board's table in a scroller 300 px high, as the screen draws it. */
function Board(): React.JSX.Element {
  const scroller = useRef<HTMLDivElement | null>(null)
  return (
    <div ref={scroller} data-testid="scroller" style={{ overflow: 'auto' }}>
      <LeaderTable
        rows={ROWS}
        board={BOARD}
        tab={PLAYER_TABS[0]}
        columns={[]}
        byId={BY_ID}
        selected={null}
        onSelect={() => {}}
        onOpen={() => {}}
        onSort={() => {}}
        scroller={scroller}
      />
    </div>
  )
}

/** A laid-out page: the scroller 300 px high, the head 53 px, each row 31 px. */
function layOut(): void {
  const scroller = (el: Element): HTMLElement | null => el.closest('[data-testid=scroller]')
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.dataset.testid === 'scroller' ? 300 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.dataset.testid === 'scroller' ? 53 + 31 * 1000 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    if (this.tagName === 'THEAD') return 53
    return this.hasAttribute('data-index') ? 31 : 0
  })
  // The body starts below the head and moves up as the scroller scrolls.
  const box = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    if (this.tagName !== 'TBODY') return box.call(this)
    const top = 53 - (scroller(this)?.scrollTop ?? 0)
    return { ...box.call(this), top, y: top }
  })
}

const drawn = (): HTMLTableRowElement[] => [
  ...document.querySelectorAll<HTMLTableRowElement>('tbody tr[data-index]')
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('LeaderTable, laid out (T1909)', () => {
  it('draws the rows in view between spacer rows, each counted in its place', async () => {
    layOut()
    render(<Board />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    const rows = drawn()
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.length).toBeLessThan(40)
    for (const r of rows) {
      expect(r.getAttribute('aria-rowindex')).toBe(String(Number(r.dataset.index) + 3))
    }
    // One spacer after the drawn rows, with no cells: a step counting rows with cells counts drawn ones.
    const spacers = document.querySelectorAll('tbody tr[data-spacer]')
    expect(spacers.length).toBe(1)
    expect(spacers[0].querySelector('td')).toBeNull()
    expect(document.querySelector('table')?.getAttribute('aria-rowcount')).toBe('1002')
    expect(
      [...document.querySelectorAll('thead tr')].map((r) => r.getAttribute('aria-rowindex'))
    ).toEqual(['1', '2'])
  })

  it('keeps a focused row and the rows either side drawn when it is scrolled away', async () => {
    layOut()
    const { getByTestId } = render(<Board />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    const name = drawn()
      .find((r) => r.dataset.index === '5')!
      .querySelector<HTMLButtonElement>('button[data-link]')!
    act(() => name.focus())
    const scroller = getByTestId('scroller')
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 53 + 600 * 31, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    const at = drawn().map((r) => Number(r.dataset.index))
    expect(at).toEqual(expect.arrayContaining([4, 5, 6, 600]))
    expect(document.activeElement).toBe(name)
    // Spacers stand between the kept rows and the rows in view.
    expect(document.querySelectorAll('tbody tr[data-spacer]').length).toBeGreaterThanOrEqual(2)
  })
})

describe('a statistic’s doorway on the heads (T1910)', () => {
  const shell = {
    onBoard: vi.fn(),
    onChart: vi.fn(),
    onTrend: vi.fn(),
    onGlossary: vi.fn()
  }
  function Doors({
    onSort,
    board = BOARD
  }: {
    onSort: (by: string) => void
    board?: typeof BOARD
  }): React.JSX.Element {
    return (
      <DoorProvider value={shell}>
        <LeaderTable
          rows={ROWS.slice(0, 5)}
          board={board}
          tab={PLAYER_TABS[0]}
          columns={[]}
          byId={BY_ID}
          selected={null}
          onSelect={() => {}}
          onSort={onSort}
        />
      </DoorProvider>
    )
  }
  const heads = (): HTMLButtonElement[] => [
    ...document.querySelectorAll<HTMLButtonElement>('[data-head-door]')
  ]
  const sorted = BOARD.sort.by

  it('are one Tab stop for the whole row, the sorted column’s, walked by the arrows, Home and End', () => {
    Element.prototype.scrollIntoView = vi.fn()
    render(<Doors onSort={() => {}} />)
    const all = heads()
    expect(all.length).toBe(BOARD.columns.length)
    expect(all.filter((d) => d.tabIndex === 0).map((d) => d.dataset.headDoor)).toEqual([sorted])
    act(() => all[0].focus())
    fireEvent.keyDown(all[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(heads()[1])
    fireEvent.keyDown(heads()[1], { key: 'End' })
    expect(document.activeElement).toBe(heads()[all.length - 1])
    fireEvent.keyDown(heads()[all.length - 1], { key: 'Home' })
    expect(document.activeElement).toBe(heads()[0])
    // The stop follows the focus: still one.
    expect(heads().filter((d) => d.tabIndex === 0)).toEqual([heads()[0]])
    // Left, the row forgets the walk: the next Tab in lands on the sorted column again.
    act(() => heads()[0].blur())
    expect(
      heads()
        .filter((d) => d.tabIndex === 0)
        .map((d) => d.dataset.headDoor)
    ).toEqual([sorted])
  })

  it('never sort on a press of the door; a press beside it, on the head, does', () => {
    const onSort = vi.fn()
    render(<Doors onSort={onSort} />)
    const id = BOARD.columns.find((c) => c !== sorted)!
    const door = document.querySelector<HTMLElement>(`[data-head-door="${id}"]`)!
    fireEvent.pointerDown(door, { button: 0, pointerType: 'mouse' })
    fireEvent.click(door)
    expect(onSort).not.toHaveBeenCalled()
    expect(document.querySelector('[data-door-card]')).not.toBeNull()
    const head = document.querySelector<HTMLElement>(`th[data-metric-head="${id}"]`)!
    fireEvent.pointerDown(head, { button: 0, pointerType: 'mouse' })
    expect(onSort).toHaveBeenCalledWith(id)
  })

  it('sort this board by the column from the card’s L door, and close on a sort', async () => {
    const onSort = vi.fn()
    const { rerender } = render(<Doors onSort={onSort} />)
    const id = BOARD.columns.find((c) => c !== sorted)!
    const door = document.querySelector<HTMLElement>(`[data-head-door="${id}"]`)!
    act(() => door.focus())
    fireEvent.click(door)
    const l = document.querySelector<HTMLElement>('[data-door="L"]')!
    expect(l.textContent).toContain('Sort this board by')
    fireEvent.keyDown(l, { key: 'l' })
    await waitFor(() => expect(onSort).toHaveBeenCalledWith(id))
    expect(shell.onBoard).not.toHaveBeenCalled()
    // Opened again, then the board is sorted another way: the card closes.
    fireEvent.click(door)
    expect(document.querySelector('[data-door-card]')).not.toBeNull()
    rerender(<Doors onSort={onSort} board={{ ...BOARD, sort: { by: id, dir: 'desc' } }} />)
    expect(document.querySelector('[data-door-card]')).toBeNull()
  })

  // D1 of the review: L means best first by this statistic. A press on the head reverses a sort; the
  // door never does: on the column already sorted best first it changes nothing, and the card closes.
  it('leave a board already sorted best first by the column as it is, from the L door', async () => {
    const onSort = vi.fn()
    const best = { ...BOARD, sort: { by: sorted, dir: bestFirst(BY_ID.get(sorted)) } }
    const { rerender } = render(<Doors onSort={onSort} board={best} />)
    const door = document.querySelector<HTMLElement>(`[data-head-door="${sorted}"]`)!
    fireEvent.click(door)
    fireEvent.keyDown(document.querySelector<HTMLElement>('[data-door="L"]')!, { key: 'l' })
    expect(document.querySelector('[data-door-card]')).toBeNull()
    await new Promise((r) => setTimeout(r, 20))
    expect(onSort).not.toHaveBeenCalled()
    // Sorted worst first, L turns it round to best first: the head's press does that from here.
    const worst = { ...best, sort: { ...best.sort, dir: best.sort.dir === 'asc' ? 'desc' : 'asc' } }
    rerender(<Doors onSort={onSort} board={worst as typeof BOARD} />)
    fireEvent.click(door)
    fireEvent.keyDown(document.querySelector<HTMLElement>('[data-door="L"]')!, { key: 'l' })
    await waitFor(() => expect(onSort).toHaveBeenCalledWith(sorted))
    expect(onSort).toHaveBeenCalledTimes(1)
  })

  // D7 of the review: a cell's column header is read by the head's name, which is the column's
  // alone; the doorway inside the head keeps a name of its own.
  it('leave each head the column’s own name, the door its own', () => {
    render(<Doors onSort={() => {}} />)
    for (const id of BOARD.columns) {
      const info = BY_ID.get(id)!
      expect(screen.getByRole('columnheader', { name: info.short })).toBe(
        document.querySelector(`th[data-metric-head="${id}"]`)
      )
      expect(screen.getByRole('button', { name: `${info.label}: ways onward` })).toBe(
        document.querySelector(`[data-head-door="${id}"]`)
      )
    }
  })

  // The card is portalled out of the head, but React bubbles its events up to the head, whose press
  // sorts. Chromium turns Enter and Space on a focused button into a click with no pointer (detail 0).
  const openCard = (): { id: string; door: (key: string) => HTMLElement } => {
    const id = BOARD.columns.find((c) => c !== sorted)!
    // Opened unless it is open: a press on its door while open closes it.
    if (!document.querySelector('[data-door-card]'))
      fireEvent.click(document.querySelector<HTMLElement>(`[data-head-door="${id}"]`)!)
    return {
      id,
      door: (key) => document.querySelector<HTMLElement>(`[data-door-card] [data-door="${key}"]`)!
    }
  }

  it('take Enter and Space on a door in the card as the door’s, never as the head’s press', () => {
    const onSort = vi.fn()
    render(<Doors onSort={onSort} />)
    let card = openCard()
    const g = card.door('G')
    act(() => g.focus())
    fireEvent.keyDown(g, { key: 'Enter' })
    fireEvent.click(g, { detail: 0 })
    expect(shell.onGlossary).toHaveBeenCalledWith(card.id)
    card = openCard()
    const c = card.door('C')
    act(() => c.focus())
    fireEvent.keyDown(c, { key: ' ' })
    fireEvent.keyUp(c, { key: ' ' })
    fireEvent.click(c, { detail: 0 })
    expect(shell.onChart).toHaveBeenCalledWith(card.id)
    expect(onSort).not.toHaveBeenCalled()
  })

  it('do nothing surprising with a press begun on the head and ended on the card, or the reverse', () => {
    const onSort = vi.fn()
    render(<Doors onSort={onSort} />)
    const card = openCard()
    const head = document.querySelector<HTMLElement>(`th[data-metric-head="${card.id}"]`)!
    vi.clearAllMocks()
    // Begun on the head: the head's press acts once, on the button going down, as any press of it.
    // Released on the card: the click goes to the two targets' common ancestor, the page, which acts on
    // nothing.
    fireEvent.pointerDown(head, { button: 0, pointerType: 'mouse' })
    fireEvent.pointerUp(card.door('L'), { button: 0, pointerType: 'mouse' })
    fireEvent.click(document.body, { detail: 1 })
    expect(onSort).toHaveBeenCalledTimes(1)
    expect(shell.onBoard).not.toHaveBeenCalled()
    // Begun on a door, released on the head: the head does not sort, and the door does not open.
    const again = openCard()
    onSort.mockClear()
    fireEvent.pointerDown(again.door('L'), { button: 0, pointerType: 'mouse' })
    fireEvent.pointerUp(head, { button: 0, pointerType: 'mouse' })
    fireEvent.click(document.body, { detail: 1 })
    expect(onSort).not.toHaveBeenCalled()
    expect(shell.onBoard).not.toHaveBeenCalled()
  })

  // V1 and C3 of the reviews: React passes a key pressed in a card up its component tree, through the
  // head and the table, to whatever listens above: none gets there, whether the focus is on a door or
  // on the card itself (after a click on its words). A key with Ctrl, Cmd or Alt held goes on (C4).
  it('keep a plain key pressed in a card from everything above it, on a door or the card itself', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const above = vi.fn()
    render(
      <div onKeyDown={(e) => above(e.key, e.ctrlKey)}>
        <Doors onSort={() => {}} />
      </div>
    )
    const id = BOARD.columns[1]
    const door = document.querySelector<HTMLElement>(`[data-head-door="${id}"]`)!
    act(() => door.focus())
    fireEvent.click(door)
    const stops = (): (string | undefined)[] =>
      heads()
        .filter((d) => d.tabIndex === 0)
        .map((d) => d.dataset.headDoor)
    const before = stops()
    expect(before).toEqual([id])
    const card = document.querySelector<HTMLElement>('[data-door-content]')!
    expect(document.activeElement?.closest('[data-door-content]')).toBe(card)
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'x'])
      fireEvent.keyDown(document.activeElement!, { key })
    // The focus on the card itself, as a click on its description leaves it.
    act(() => card.focus())
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ', 'x'])
      fireEvent.keyDown(card, { key })
    expect(above).not.toHaveBeenCalled()
    expect(stops()).toEqual(before)
    fireEvent.keyDown(card, { key: 'z', ctrlKey: true })
    expect(above).toHaveBeenCalledWith('z', true)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(document.querySelector('[data-door-card]')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(door))
  })

  // E1 of the fourth review: a key with Ctrl, Alt or Cmd held goes on out of the card, and the head
  // row it bubbles through (React passes a portal's keys up the components) is not where it was
  // pressed: the heads do not walk under the card.
  it('do not walk the heads on a modified key pressed in a card', () => {
    Element.prototype.scrollIntoView = vi.fn()
    render(<Doors onSort={() => {}} />)
    const id = BOARD.columns[1]
    const door = document.querySelector<HTMLElement>(`[data-head-door="${id}"]`)!
    act(() => door.focus())
    fireEvent.click(door)
    const card = document.querySelector<HTMLElement>('[data-door-content]')!
    const stops = (): (string | undefined)[] =>
      heads()
        .filter((d) => d.tabIndex === 0)
        .map((d) => d.dataset.headDoor)
    const inCard = document.activeElement
    for (const [key, mod] of [
      ['ArrowRight', 'ctrlKey'],
      ['ArrowLeft', 'altKey'],
      ['End', 'metaKey'],
      ['Home', 'ctrlKey']
    ])
      fireEvent.keyDown(document.activeElement!, { key, [mod]: true })
    expect(stops()).toEqual([id])
    expect(document.activeElement).toBe(inCard)
    expect(document.activeElement?.closest('[data-door-content]')).toBe(card)
  })

  it('are not drawn where no doors are given', () => {
    render(<Board />)
    expect(heads()).toEqual([])
  })
})
