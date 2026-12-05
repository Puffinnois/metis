// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LeaderTable } from '@/components/stats/LeaderTable'
import { PLAYER_TABS, defaultBoard } from '@/lib/stats/leaderboard'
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

  it('are not drawn where no doors are given', () => {
    render(<Board />)
    expect(heads()).toEqual([])
  })
})
