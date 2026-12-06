// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPortal } from 'react-dom'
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

const down = (el: Element, init: Record<string, unknown> = {}): void => {
  fireEvent.pointerDown(el, { button: 0, pointerType: 'mouse', ...init })
}

/** A hand's click as Chromium sends it: the press, the release, the click. */
const handClick = (el: Element): void => {
  down(el)
  fireEvent.pointerUp(el, { button: 0, pointerType: 'mouse' })
  fireEvent.click(el, { detail: 1 })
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

describe('a press portalled out of the control (T1910)', () => {
  it('is not the control’s: a door in a head’s card does not sort the board', () => {
    const sort = vi.fn()
    const door = vi.fn()
    render(
      <table>
        <thead>
          <tr>
            <th data-testid="head" {...onPress(sort)}>
              PTS
              {createPortal(
                <button type="button" onClick={door}>
                  In the Glossary
                </button>,
                document.body
              )}
            </th>
          </tr>
        </thead>
      </table>
    )
    const glossary = screen.getByRole('button', { name: 'In the Glossary' })
    handClick(glossary)
    fireEvent.click(glossary, { detail: 0 })
    expect(door).toHaveBeenCalledTimes(2)
    expect(sort).not.toHaveBeenCalled()
    // The head's own press still sorts.
    down(screen.getByTestId('head'))
    expect(sort).toHaveBeenCalledTimes(1)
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

describe('acting on the press: what does not act, and what acts once (review of PR 191)', () => {
  it('acts once on a whole hand’s click, and on a click with no press before it', async () => {
    const select = vi.fn()
    render(<Row select={select} open={vi.fn()} />)
    const row = screen.getByTestId('row')
    handClick(row)
    expect(select).toHaveBeenCalledTimes(1)
    // The gesture is over once its click has been handled.
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    // Assistive technology or the platform: a click with a detail and no pointer event first.
    fireEvent.click(row, { detail: 1 })
    expect(select).toHaveBeenCalledTimes(2)
  })

  it('leaves the right and middle buttons and modifier keys to the click', () => {
    const select = vi.fn()
    render(<Row select={select} open={vi.fn()} />)
    const row = screen.getByTestId('row')
    down(row, { button: 2 })
    down(row, { button: 1 })
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) down(row, { [key]: true })
    expect(select).not.toHaveBeenCalled()
    // A Ctrl press on a Mac opens the context menu and sends no click; elsewhere the click acts.
    fireEvent.click(row, { detail: 1, ctrlKey: true })
    expect(select).toHaveBeenCalledTimes(1)
  })

  it('does nothing on a disabled control, by attribute or by ARIA', () => {
    const act = vi.fn()
    render(
      <>
        <button type="button" disabled {...onPress(act)}>
          Off
        </button>
        <button type="button" aria-disabled="true" {...onPress(act)}>
          Greyed
        </button>
      </>
    )
    for (const name of ['Off', 'Greyed']) {
      const b = screen.getByRole('button', { name })
      down(b)
      fireEvent.click(b, { detail: 0 })
    }
    expect(act).not.toHaveBeenCalled()
  })

  it('swallows the click of a press that acted when it lands on another control', () => {
    const first = vi.fn()
    const other = vi.fn()
    render(
      <>
        <button type="button" {...onPress(first)}>
          Players
        </button>
        <button type="button" onClick={other}>
          Drawn under the pointer
        </button>
      </>
    )
    down(screen.getByRole('button', { name: 'Players' }))
    expect(first).toHaveBeenCalledTimes(1)
    // The screen changed under the pointer: the release and its click land elsewhere.
    fireEvent.click(screen.getByRole('button', { name: 'Drawn under the pointer' }), { detail: 1 })
    expect(other).not.toHaveBeenCalled()
    // The next gesture is its own.
    fireEvent.pointerDown(document.body, { button: 0, pointerType: 'mouse' })
    fireEvent.click(screen.getByRole('button', { name: 'Drawn under the pointer' }), { detail: 1 })
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('forgets a name’s press once its click is handled, though the name stops the click', async () => {
    const open = vi.fn()
    render(<Row select={vi.fn()} open={open} />)
    const name = screen.getByRole('button', { name: 'Luka Dončić' })
    handClick(name)
    expect(open).toHaveBeenCalledTimes(1)
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    // Assistive technology's click, no pointer event before it: it acts.
    fireEvent.click(name, { detail: 1 })
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('lets a name’s press reach the document, where a popover hears it as outside', () => {
    const outside = vi.fn()
    document.addEventListener('pointerdown', outside)
    const select = vi.fn()
    const open = vi.fn()
    render(<Row select={select} open={open} />)
    down(screen.getByRole('button', { name: 'Luka Dončić' }))
    document.removeEventListener('pointerdown', outside)
    expect(open).toHaveBeenCalledTimes(1)
    expect(select).not.toHaveBeenCalled()
    expect(outside).toHaveBeenCalledTimes(1)
  })
})
