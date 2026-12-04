// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { onPress } from '@/lib/press'
import { SLOW_MS, useSlowMark } from '@/lib/stats/useStats'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function Row({ select, open }: { select: () => void; open: () => void }): React.JSX.Element {
  return (
    <table>
      <tbody>
        <tr data-testid="row" {...onPress(select)}>
          <td>
            <button type="button" {...onPress(open, { stop: true })}>
              Luka Dončić
            </button>
            <button type="button" aria-label="Star">
              ★
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

const down = (el: Element, init: { button?: number; pointerType?: string } = {}): void => {
  fireEvent.pointerDown(el, { button: 0, pointerType: 'mouse', ...init })
}

describe('acting on the press (D58, T1909)', () => {
  it('acts when the mouse button goes down, and not again on the click that follows', () => {
    const select = vi.fn()
    render(<Row select={select} open={vi.fn()} />)
    const row = screen.getByTestId('row')
    down(row)
    expect(select).toHaveBeenCalledTimes(1)
    fireEvent.click(row, { detail: 1 })
    expect(select).toHaveBeenCalledTimes(1)
    // Not the right button.
    down(row, { button: 2 })
    expect(select).toHaveBeenCalledTimes(1)
  })

  it('acts on the click for the keyboard and for touch', () => {
    const select = vi.fn()
    render(<Row select={select} open={vi.fn()} />)
    const row = screen.getByTestId('row')
    // Enter or Space on a focused control: a click with no pointer.
    fireEvent.click(row, { detail: 0 })
    expect(select).toHaveBeenCalledTimes(1)
    // A finger put down may start a scroll: nothing until its tap ends in a click.
    down(row, { pointerType: 'touch' })
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }))
    expect(select).toHaveBeenCalledTimes(1)
    fireEvent.click(row, { detail: 1 })
    expect(select).toHaveBeenCalledTimes(2)
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }))
  })

  it('leaves a press on a control inside to that control: the name opens, the row is not selected', () => {
    const select = vi.fn()
    const open = vi.fn()
    render(<Row select={select} open={open} />)
    down(screen.getByRole('button', { name: 'Luka Dončić' }))
    expect(open).toHaveBeenCalledTimes(1)
    down(screen.getByRole('button', { name: 'Star' }))
    expect(select).not.toHaveBeenCalled()
    // Enter on the name opens it without selecting the row under it.
    fireEvent.click(screen.getByRole('button', { name: 'Luka Dončić' }), { detail: 0 })
    expect(open).toHaveBeenCalledTimes(2)
    expect(select).not.toHaveBeenCalled()
  })
})

describe('a slow read (D58, T1909)', () => {
  it('is marked only past SLOW_MS, on the element, and the mark goes with the answer', () => {
    vi.useFakeTimers()
    const el = document.createElement('div')
    const ref = { current: el }
    const { rerender } = renderHook(({ loading }) => useSlowMark(ref, loading), {
      initialProps: { loading: true }
    })
    act(() => vi.advanceTimersByTime(SLOW_MS - 1))
    expect(el.hasAttribute('data-slow')).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(el.hasAttribute('data-slow')).toBe(true)
    rerender({ loading: false })
    expect(el.hasAttribute('data-slow')).toBe(false)
    // A quick read is never marked.
    rerender({ loading: true })
    act(() => vi.advanceTimersByTime(SLOW_MS / 2))
    rerender({ loading: false })
    act(() => vi.advanceTimersByTime(SLOW_MS))
    expect(el.hasAttribute('data-slow')).toBe(false)
  })
})
