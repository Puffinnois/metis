// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { moveByArrows, rovingIndex } from '@/lib/roving'

afterEach(cleanup)

/** A group of three items of `role`, the second chosen, the third disabled when asked. */
function group(role: 'tab' | 'radio', onPick: (n: number) => void, disabled = false): void {
  render(
    createElement(
      'div',
      { role: role === 'tab' ? 'tablist' : 'radiogroup', onKeyDown: moveByArrows },
      ...[0, 1, 2].map((n) =>
        createElement(
          'button',
          {
            key: n,
            role,
            'aria-selected': role === 'tab' ? n === 1 : undefined,
            'aria-checked': role === 'radio' ? n === 1 : undefined,
            tabIndex: rovingIndex(n === 1, n === 0, true),
            disabled: disabled && n === 2,
            onClick: () => onPick(n)
          },
          `Item ${n}`
        )
      )
    )
  )
}

describe('arrow keys in a group of tabs or radios', () => {
  it('is one Tab stop, on the chosen item, or the first when none is', () => {
    expect([0, 1, 2].map((n) => rovingIndex(n === 1, n === 0, true))).toEqual([-1, 0, -1])
    expect([0, 1, 2].map((n) => rovingIndex(false, n === 0, false))).toEqual([0, -1, -1])
  })

  it('moves focus between tabs without opening them; Home and End go to the ends', () => {
    const pick = vi.fn()
    group('tab', pick)
    screen.getByText('Item 1').focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement?.textContent).toBe('Item 2')
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement?.textContent).toBe('Item 0')
    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    expect(document.activeElement?.textContent).toBe('Item 2')
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement?.textContent).toBe('Item 0')
    expect(pick).not.toHaveBeenCalled()
  })

  it('chooses a radio as focus moves onto it, and passes over one disabled', () => {
    const pick = vi.fn()
    group('radio', pick, true)
    screen.getByText('Item 1').focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(document.activeElement?.textContent).toBe('Item 0')
    expect(pick).toHaveBeenLastCalledWith(0)
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(document.activeElement?.textContent).toBe('Item 1')
    expect(pick).toHaveBeenLastCalledWith(1)
  })
})
