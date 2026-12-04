// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { HistoryButtons } from '@/components/stats/HistoryButtons'
import { Trail } from '@/components/stats/Trail'

const controls = {
  canGoBack: true,
  canGoForward: false,
  onBack: () => undefined,
  onForward: () => undefined,
  list: [],
  onGo: () => undefined
}

describe('Back and Forward (T1914)', () => {
  it('name where each goes, with its shortcut, and grey out the one with nowhere to go', () => {
    render(<HistoryButtons {...controls} backTo="Points leaders" forwardTo={null} />)
    const back = screen.getByRole('button', { name: 'Back' })
    expect(back.title).toMatch(/^Back to Points leaders \(Alt\+Left\)/)
    const forward = screen.getByRole('button', { name: 'Forward' })
    expect((forward as HTMLButtonElement).disabled).toBe(true)
    expect(forward.title).toBe('Forward (Alt+Right)')
  })
})

describe('the trail', () => {
  it('is a link back, named by where it goes', () => {
    const onGo = vi.fn()
    render(<Trail from={{ words: 'Points leaders, 2026-27', onGo }} />)
    const link = screen.getByRole('button', { name: 'Back to Points leaders, 2026-27' })
    expect(link.textContent).toBe('Points leaders, 2026-27')
    fireEvent.click(link)
    expect(onGo).toHaveBeenCalledOnce()
  })
})
