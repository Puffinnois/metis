// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useVirtualRows } from '@/lib/virtualRows'

/** A list of `count` rows of 30 px, in a scroller; `keep` rows drawn wherever they are. */
function List({ count, keep = [] }: { count: number; keep?: number[] }): React.JSX.Element {
  const scroller = useRef<HTMLDivElement | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const v = useVirtualRows({ count, scroller, list, size: 30, keep, overscan: 2 })
  return (
    <div ref={scroller} data-testid="scroller" style={{ overflow: 'auto' }}>
      <div ref={list} data-testid="list" {...v.focusProps}>
        {v.rows.map(({ index, gap }) => (
          <div key={index} data-index={index} ref={v.measure} data-gap={gap}>
            <button type="button">Row {index}</button>
          </div>
        ))}
        <div data-testid="after" data-px={v.after} />
      </div>
    </div>
  )
}

const drawn = (): number[] =>
  [...document.querySelectorAll('[data-index]')].map((e) => Number(e.getAttribute('data-index')))

/** Gives the document a layout: the scroller 300 px high over 30,000 px, each row 30 px. */
function layOut(): void {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.dataset.testid === 'scroller' ? 300 : 0
  })
  // The list moves up as the scroller scrolls, as a laid-out page's does.
  const box = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    if (this.dataset.testid !== 'list') return box.call(this)
    const scroller = this.parentElement as HTMLElement
    return { ...box.call(this), top: -scroller.scrollTop, y: -scroller.scrollTop }
  })
  // A thousand rows' worth to scroll through.
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.dataset.testid === 'scroller' ? 30000 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.hasAttribute('data-index') ? 30 : 0
  })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useVirtualRows (T1909)', () => {
  it('draws every row where nothing is laid out, as in a pane not shown', () => {
    render(<List count={1000} />)
    expect(drawn()).toHaveLength(1000)
    expect(screen.getByTestId('after').dataset.px).toBe('0')
  })

  it('draws only the rows in view and a few more, and stands in for the rest', () => {
    layOut()
    render(<List count={1000} />)
    const rows = drawn()
    // 300 px of 30 px rows, and two more past them.
    expect(rows[0]).toBe(0)
    expect(rows.length).toBeGreaterThanOrEqual(10)
    expect(rows.length).toBeLessThanOrEqual(14)
    expect(Number(screen.getByTestId('after').dataset.px)).toBe((1000 - rows.length) * 30)
  })

  it('draws a kept row far down in its place, the rows between stood in for', () => {
    layOut()
    render(<List count={1000} keep={[900]} />)
    const rows = drawn()
    expect(rows).toContain(900)
    const kept = document.querySelector('[data-index="900"]') as HTMLElement
    const before = rows[rows.indexOf(900) - 1]
    expect(Number(kept.dataset.gap)).toBe((900 - before - 1) * 30)
    expect(Number(screen.getByTestId('after').dataset.px)).toBe(99 * 30)
  })

  it('draws a row both kept and focused once', async () => {
    layOut()
    render(<List count={1000} keep={[900]} />)
    act(() => screen.getByRole('button', { name: 'Row 900' }).focus())
    // The focus is taken up after its render; the list drawn again holds row 900 once.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(drawn().filter((i) => i === 900)).toHaveLength(1)
    expect(new Set(drawn()).size).toBe(drawn().length)
  })

  it('keeps the focused row drawn when it is scrolled away, so the focus stays on it', async () => {
    layOut()
    render(<List count={1000} />)
    const row = screen.getByRole('button', { name: 'Row 3' })
    act(() => row.focus())
    const scroller = screen.getByTestId('scroller')
    // The scroll is read in the next frame; the document keeps no scroll of its own, so it is given one.
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 600 * 30, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    const rows = drawn()
    expect(rows).toContain(3)
    expect(rows).toContain(600)
    expect(document.activeElement).toBe(row)
    // Once the focus leaves the list, the row is let go.
    act(() => row.blur())
    expect(drawn()).not.toContain(3)
  })
})
