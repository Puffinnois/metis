// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HistoryButtons, LONG_PRESS_MS } from '@/components/stats/HistoryButtons'
import { Trail } from '@/components/stats/Trail'
import { focusHistoryButton } from '@/lib/historyFocus'
import { useState } from 'react'

afterEach(cleanup)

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

describe('the list of the last pages', () => {
  const list = [
    {
      index: 1,
      league: 'nba' as const,
      leagueName: 'NBA',
      title: 'Points leaders',
      season: '2026-27'
    },
    {
      index: 0,
      league: 'nba' as const,
      leagueName: 'NBA',
      title: 'Leaderboards',
      season: '2026-27'
    }
  ]

  it('opens on a long press, and the release does not also go back', async () => {
    const onBack = vi.fn()
    render(<HistoryButtons {...controls} onBack={onBack} list={list} />)
    const back = screen.getByRole('button', { name: 'Back' })
    expect(back.getAttribute('aria-expanded')).toBe('false')
    fireEvent.pointerDown(back, { button: 0 })
    await new Promise((r) => setTimeout(r, LONG_PRESS_MS + 100))
    fireEvent.pointerUp(back)
    fireEvent.click(back)
    expect(onBack).not.toHaveBeenCalled()
    const menu = await screen.findByRole('menu', { name: 'Back to' })
    expect(back.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'NBAPoints leaders2026-27',
      'NBALeaderboards2026-27'
    ])
    expect(menu).toBeTruthy()
  })

  it('opens from the keyboard, and Escape closes it and puts the focus back on Back', async () => {
    render(<HistoryButtons {...controls} list={list} />)
    const back = screen.getByRole('button', { name: 'Back' })
    back.focus()
    fireEvent.keyDown(back, { key: 'F10', shiftKey: true })
    const menu = await screen.findByRole('menu')
    fireEvent.keyDown(menu, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(document.activeElement).toBe(back)
  })

  it('opens a page of the list', async () => {
    const onGo = vi.fn()
    render(<HistoryButtons {...controls} list={list} onGo={onGo} />)
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /Leaderboards/ }))
    expect(onGo).toHaveBeenCalledWith(0)
  })

  it('puts the focus back on the nav once a page is chosen: Back, or Forward at the first page', async () => {
    function Nav(): React.JSX.Element {
      const [first, setFirst] = useState(false)
      return (
        <nav>
          <HistoryButtons
            {...controls}
            canGoBack={!first}
            canGoForward={first}
            list={list}
            onGo={() => setFirst(true)}
          />
        </nav>
      )
    }
    render(<Nav />)
    const back = screen.getByRole('button', { name: 'Back' })
    back.focus()
    fireEvent.keyDown(back, { key: 'F10', shiftKey: true })
    fireEvent.click(await screen.findByRole('menuitem', { name: /Leaderboards/ }))
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    // The oldest page chosen: Back is greyed out, so the keyboard goes on to Forward.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Forward' }))
    )
  })

  it('finds Back in a nav built again (a page of the other league) once the old one is gone', async () => {
    const { unmount } = render(
      <nav>
        <HistoryButtons {...controls} canGoBack />
      </nav>
    )
    screen.getByRole('button', { name: 'Back' }).focus()
    focusHistoryButton()
    unmount()
    render(
      <nav>
        <HistoryButtons {...controls} canGoBack />
      </nav>
    )
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back' }))
    )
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
