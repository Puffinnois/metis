// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { keepPickInView, useKeepFirstPickInView } from '@/lib/stats/trayScroll'

/** A list 400 px tall ending at y 400, scrolled; one row whose box is given, with its pick button. */
function draw(
  rowTop: number,
  rowHeight = 31
): { list: HTMLElement; row: HTMLElement; pick: HTMLElement } {
  const list = document.createElement('div')
  list.style.overflowY = 'auto'
  Object.defineProperty(list, 'scrollHeight', { value: 31_000 })
  Object.defineProperty(list, 'clientHeight', { value: 400 })
  list.getBoundingClientRect = () => ({ top: 0, bottom: 400 }) as DOMRect
  const row = document.createElement('div')
  row.dataset.index = '999'
  row.getBoundingClientRect = () => ({ top: rowTop, bottom: rowTop + rowHeight }) as DOMRect
  const pick = document.createElement('button')
  pick.dataset.pickId = 'p9'
  row.append(pick)
  list.append(row)
  document.body.append(list)
  list.scrollTop = 1000
  return { list, row, pick }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the first pick keeps its row in view (T1916, ruling 13)', () => {
  it('scrolls a row the tray’s room hid, just enough', () => {
    const { list, pick } = draw(380)
    expect(keepPickInView(pick, 52)).toBe(11)
    expect(list.scrollTop).toBe(1011)
  })

  it('moves nothing for a row still in view', () => {
    const { list, pick } = draw(300)
    expect(keepPickInView(pick, 52)).toBe(0)
    expect(list.scrollTop).toBe(1000)
  })

  it('moves nothing for a row that was out of view before the tray came', () => {
    const { list, pick } = draw(900)
    expect(keepPickInView(pick, 52)).toBe(0)
    expect(list.scrollTop).toBe(1000)
  })

  it('never moves more than the tray’s height', () => {
    const { list, pick } = draw(420, 60)
    expect(keepPickInView(pick, 52)).toBe(52)
    expect(list.scrollTop).toBe(1052)
  })

  it('measures the row the pick was made on, never a focused list around it', () => {
    const { list, pick } = draw(380)
    // The rail's list takes the focus (tabIndex 0) and is tall: it is not what is measured.
    list.tabIndex = 0
    list.focus()
    expect(keepPickInView(pick, 52)).toBe(11)
    expect(list.scrollTop).toBe(1011)
  })

  it('moves nothing for a row no longer on the page', () => {
    const { list, pick } = draw(380)
    pick.closest('[data-index]')!.remove()
    expect(keepPickInView(pick, 52)).toBe(0)
    expect(list.scrollTop).toBe(1000)
  })
})

describe('a mini table’s pick (T1916)', () => {
  it('measures the row beside it, not the 20 px button', () => {
    const { list } = draw(380)
    // A box score's row: the pick sits beside the row's button, both in a wrapper.
    const wrap = document.createElement('div')
    wrap.dataset.pickRow = ''
    const row = document.createElement('button')
    row.setAttribute('role', 'row')
    row.getBoundingClientRect = () => ({ top: 386, bottom: 420 }) as DOMRect
    const pick = document.createElement('button')
    pick.getBoundingClientRect = () => ({ top: 393, bottom: 413 }) as DOMRect
    wrap.append(row, pick)
    list.append(wrap)
    // The row ends 20 px under the foot, the button 13: the row's 20 are scrolled back.
    expect(keepPickInView(pick, 52)).toBe(20)
  })
})

describe('what brings it (T1916)', () => {
  interface Props {
    picks: number
    shown: boolean
  }
  const start: Props = { picks: 0, shown: false }
  const hook = (row: HTMLElement | null): ReturnType<typeof renderHook<void, Props>> =>
    renderHook(({ picks, shown }: Props) => useKeepFirstPickInView(picks, shown, () => row, 52), {
      initialProps: start
    })

  it('runs on the tray coming in with the first pick made on a row', () => {
    const { list, pick } = draw(380)
    const { rerender } = hook(pick)
    rerender({ picks: 1, shown: true })
    expect(list.scrollTop).toBe(1011)
    // A second pick moves nothing: the tray was already there.
    rerender({ picks: 2, shown: true })
    expect(list.scrollTop).toBe(1011)
  })

  it('moves nothing for a first pick with no row (undo, the chart, a header)', () => {
    const { list } = draw(380)
    const { rerender } = hook(null)
    rerender({ picks: 1, shown: true })
    expect(list.scrollTop).toBe(1000)
  })

  it('moves nothing while the tray is not shown (Compare)', () => {
    const { list, pick } = draw(380)
    const { rerender } = hook(pick)
    rerender({ picks: 1, shown: false })
    expect(list.scrollTop).toBe(1000)
  })
})
