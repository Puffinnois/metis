// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LeaderTable } from '@/components/stats/LeaderTable'
import { PLAYER_TABS, defaultBoard } from '@/lib/stats/leaderboard'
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
