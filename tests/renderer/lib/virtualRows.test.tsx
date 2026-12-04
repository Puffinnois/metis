// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useVirtualRows } from '@/lib/virtualRows'

/** A list of `count` rows of 30 px, in a scroller; `keep` rows drawn wherever they are. */
function List({
  count,
  keep = [],
  ids,
  head = 0
}: {
  count: number
  keep?: number[]
  ids?: string[]
  /** Pixels above the rows inside the scroller, as a table's head. */
  head?: number
}): React.JSX.Element {
  const scroller = useRef<HTMLDivElement | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const v = useVirtualRows({ count, scroller, list, size: 30, keep, keys: ids, overscan: 2 })
  return (
    <div ref={scroller} data-testid="scroller" style={{ overflow: 'auto' }}>
      {head > 0 && <div style={{ height: head }} />}
      <div ref={list} data-testid="list" data-head={head} {...v.focusProps}>
        {v.rows.map(({ index, gap }) => (
          <div key={ids?.[index] ?? index} data-index={index} ref={v.measure} data-gap={gap}>
            <button type="button">Row {ids?.[index] ?? index}</button>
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
    const top = Number(this.dataset.head ?? 0) - scroller.scrollTop
    return { ...box.call(this), top, y: top }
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
    // Once the focus leaves the list, the row is let go: where it went is read after the blur.
    await act(async () => {
      row.blur()
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(drawn()).not.toContain(3)
  })

  /** Row 3 focused, the list scrolled to row 600: the row is drawn only for its focus. */
  const focusAndScroll = async (): Promise<HTMLElement> => {
    layOut()
    render(<List count={1000} />)
    const row = screen.getByRole('button', { name: 'Row 3' })
    act(() => row.focus())
    const scroller = screen.getByTestId('scroller')
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 600 * 30, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    return row
  }

  it('keeps the focused row and its neighbours drawn, and keeps them over a window switch', async () => {
    const row = await focusAndScroll()
    // Tab and Shift+Tab from row 3 land on rows 4 and 2.
    expect(drawn()).toEqual(expect.arrayContaining([2, 3, 4, 600]))
    // Another window takes the focus: the document has none, and the row really loses it (the page
    // reads the body as focused), as a browser shows it while the window is in the background.
    const away = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    await act(async () => {
      row.blur()
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(document.activeElement).toBe(document.body)
    expect(drawn()).toContain(3)
    away.mockRestore()
  })

  it('lets the row go when the focus leaves it inside the window', async () => {
    const row = await focusAndScroll()
    // The same loss of focus with the window still focused: a press on a spot that takes none.
    const here = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    await act(async () => {
      row.blur()
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(document.activeElement).toBe(document.body)
    expect(drawn()).not.toContain(3)
    here.mockRestore()
  })

  it('lets a row go when a search takes it away with the focus on it', async () => {
    layOut()
    const ids = Array.from({ length: 1000 }, (_, i) => `p${i}`)
    const { rerender } = render(<List count={1000} ids={ids} />)
    act(() => screen.getByRole('button', { name: 'Row p3' }).focus())
    // The search leaves every row but p3, which takes the focus with it.
    rerender(<List count={999} ids={ids.filter((id) => id !== 'p3')} />)
    rerender(<List count={1000} ids={ids} />)
    const scroller = screen.getByTestId('scroller')
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 600 * 30, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(drawn()).not.toContain(3)
  })

  it('places the rows below a head inside the scroller', async () => {
    layOut()
    render(<List count={1000} head={53} />)
    const scroller = screen.getByTestId('scroller')
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 53 + 600 * 30, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    const rows = drawn()
    expect(rows).toContain(600)
    expect(rows[0]).toBeGreaterThanOrEqual(596)
    // The spacer before the first row drawn is the rows above it, not the head too.
    const first = document.querySelector(`[data-index="${rows[0]}"]`) as HTMLElement
    expect(Number(first.dataset.gap)).toBe(rows[0] * 30)
    expect(Number(screen.getByTestId('after').dataset.px)).toBe((999 - rows.at(-1)!) * 30)
  })

  it('keeps a row drawn while its focus is in its peek card, scrolled away or not', async () => {
    layOut()
    render(<List count={1000} />)
    const row = screen.getByRole('button', { name: 'Row 3' })
    act(() => row.focus())
    const peek = document.createElement('div')
    peek.setAttribute('data-peek-card', 'player')
    const inCard = document.createElement('button')
    peek.append(inCard)
    document.body.append(peek)
    act(() => inCard.focus())
    const scroller = screen.getByTestId('scroller')
    await act(async () => {
      Object.defineProperty(scroller, 'scrollTop', { value: 600 * 30, configurable: true })
      fireEvent.scroll(scroller)
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(drawn()).toContain(3)
    peek.remove()
  })

  it('follows the focused row by its id when a re-sort moves it far down', async () => {
    layOut()
    const ids = Array.from({ length: 1000 }, (_, i) => `p${i}`)
    const { rerender } = render(<List count={1000} ids={ids} />)
    act(() => screen.getByRole('button', { name: 'Row p3' }).focus())
    // An undo puts the rows the other way round: p3 is now 997th.
    rerender(<List count={1000} ids={[...ids].reverse()} />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(drawn()).toContain(996)
    expect(screen.getByRole('button', { name: 'Row p3' })).toBeTruthy()
  })
})
