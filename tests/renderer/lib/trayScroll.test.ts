// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { keepPickInView } from '@/lib/stats/trayScroll'

/** A list 400 px tall ending at y 400, scrolled; one row whose box is given, with its pick button. */
function draw(rowTop: number, rowHeight = 31): { list: HTMLElement; row: HTMLElement } {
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
  return { list, row }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the first pick keeps its row in view (T1916, ruling 13)', () => {
  it('scrolls a row the tray’s room hid, just enough', () => {
    const { list } = draw(380)
    expect(keepPickInView('p9', 52)).toBe(11)
    expect(list.scrollTop).toBe(1011)
  })

  it('moves nothing for a row still in view', () => {
    const { list } = draw(300)
    expect(keepPickInView('p9', 52)).toBe(0)
    expect(list.scrollTop).toBe(1000)
  })

  it('moves nothing for a row that was out of view before the tray came', () => {
    const { list } = draw(900)
    expect(keepPickInView('p9', 52)).toBe(0)
    expect(list.scrollTop).toBe(1000)
  })

  it('never moves more than the tray’s height', () => {
    const { list } = draw(420, 60)
    expect(keepPickInView('p9', 52)).toBe(52)
    expect(list.scrollTop).toBe(1052)
  })
})
