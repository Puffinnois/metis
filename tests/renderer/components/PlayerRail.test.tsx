// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PlayerRail } from '@/components/stats/PlayerRail'
import { DoorProvider, type DoorActions } from '@/lib/stats/doorway'
import type { RailRow } from '@/lib/stats/player'
import { catalogueFixture } from '../../fixtures/catalogue'

afterEach(cleanup)

const BY_ID = new Map(catalogueFixture().map((m) => [m.id, m]))

const DOORS: DoorActions = {
  onBoard: () => {},
  onChart: () => {},
  onTrend: () => {},
  onGlossary: () => {}
}

const ROWS: RailRow[] = ['a', 'b', 'c'].map((id, i) => ({
  id,
  name: 'Player ' + id,
  team: null,
  position: null,
  rank: i + 1,
  value: String(30 - i),
  heat: 'n',
  title: ''
}))

function Rail({
  metric,
  onSelect = () => {}
}: {
  metric: string
  onSelect?: (id: string) => void
}): React.JSX.Element {
  return (
    <DoorProvider value={DOORS}>
      <PlayerRail
        position="ALL"
        onPosition={() => {}}
        metric={metric}
        onMetric={() => {}}
        rows={() => ROWS}
        teams={[]}
        team={null}
        onTeam={() => {}}
        loading={false}
        error={null}
        range="Whole season"
        byId={BY_ID}
        selected="b"
        onSelect={onSelect}
      />
    </DoorProvider>
  )
}

describe('the rail’s sorted statistic (T1910)', () => {
  it('shows its abbreviation with the statistic’s card, and follows the sort', async () => {
    const { rerender } = render(<Rail metric="pts" />)
    const abbr = (): HTMLElement => document.querySelector<HTMLElement>('[data-rail-metric]')!
    expect(abbr().textContent).toBe(BY_ID.get('pts')!.short)
    fireEvent.focus(abbr())
    expect(await screen.findByText(BY_ID.get('pts')!.label)).not.toBeNull()
    rerender(<Rail metric="reb" />)
    expect(abbr().dataset.railMetric).toBe('reb')
    expect(abbr().textContent).toBe(BY_ID.get('reb')!.short)
  })

  // D8 of the review: as every statistic's name that carries the card, a button with a name of its
  // own that opens the doorway, not a focusable span read as "PTS".
  it('is a button named by the statistic, the doorway', () => {
    render(<Rail metric="pts" />)
    const pts = BY_ID.get('pts')!
    const button = screen.getByRole('button', { name: `${pts.short}, ${pts.label}` })
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    expect(button.dataset.railMetric).toBe('pts')
    fireEvent.click(button)
    expect(document.querySelector('[data-door-card="pts"]')).not.toBeNull()
  })

  // V1 of the review: React passes a portal's keys up its component tree, and the rail's own keys
  // (the arrows, J and K) change the player. A key in the doorway card is the card's.
  it('keeps the keys pressed in its card from the rail: the player stays', async () => {
    const onSelect = vi.fn()
    render(<Rail metric="pts" onSelect={onSelect} />)
    const aside = screen.getByRole('complementary', { name: 'Players' })
    // The rail's keys work, outside the card.
    fireEvent.keyDown(aside, { key: 'ArrowDown' })
    expect(onSelect).toHaveBeenLastCalledWith('c')
    onSelect.mockClear()
    const button = document.querySelector<HTMLElement>('[data-rail-metric]')!
    act(() => button.focus())
    fireEvent.click(button)
    const first = document.activeElement as HTMLElement
    expect(first.dataset.door).toBe('L')
    for (const key of ['ArrowDown', 'ArrowUp', 'j', 'k'])
      fireEvent.keyDown(document.activeElement!, { key })
    expect(onSelect).not.toHaveBeenCalled()
    // The arrows walked the doors instead, and the card is open.
    expect(document.activeElement).toBe(first)
    expect(document.querySelector('[data-door-card="pts"]')).not.toBeNull()
    // Escape still closes it, the focus back on the abbreviation.
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(document.querySelector('[data-door-card]')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(button))
    expect(onSelect).not.toHaveBeenCalled()
  })

  // C3: a click on the card's words puts the focus on the card itself, above the doors: its keys
  // still stay in the card.
  it('keeps the keys from the rail with the focus on the card itself', () => {
    const onSelect = vi.fn()
    render(<Rail metric="pts" onSelect={onSelect} />)
    const button = document.querySelector<HTMLElement>('[data-rail-metric]')!
    act(() => button.focus())
    fireEvent.click(button)
    const card = document.querySelector<HTMLElement>('[data-door-content]')!
    act(() => card.focus())
    for (const key of ['j', 'k', ' ']) fireEvent.keyDown(card, { key })
    fireEvent.keyDown(card, { key: 'ArrowDown' })
    expect(onSelect).not.toHaveBeenCalled()
    // ArrowDown from the card goes to its first door.
    expect((document.activeElement as HTMLElement).dataset.door).toBe('L')
  })

  // E1 of the fourth review: the card lets a key with Ctrl, Alt or Cmd held go on, and React bubbles
  // it up to the rail; the rail takes only the keys pressed in it on the page, so the player stays.
  it('keeps the player under its card on a modified key pressed there', () => {
    const onSelect = vi.fn()
    render(<Rail metric="pts" onSelect={onSelect} />)
    const button = document.querySelector<HTMLElement>('[data-rail-metric]')!
    act(() => button.focus())
    fireEvent.click(button)
    for (const [key, mod] of [
      ['ArrowDown', 'ctrlKey'],
      ['ArrowDown', 'altKey'],
      ['ArrowUp', 'metaKey'],
      ['j', 'ctrlKey'],
      ['k', 'altKey']
    ])
      fireEvent.keyDown(document.activeElement!, { key, [mod]: true })
    const card = document.querySelector<HTMLElement>('[data-door-content]')!
    act(() => card.focus())
    fireEvent.keyDown(card, { key: 'ArrowDown', ctrlKey: true })
    expect(onSelect).not.toHaveBeenCalled()
    // The rail's own keys still work where they are pressed.
    const aside = screen.getByRole('complementary', { name: 'Players' })
    fireEvent.keyDown(aside, { key: 'ArrowDown', ctrlKey: true })
    expect(onSelect).toHaveBeenCalled()
  })

  // C5: Tab and Shift+Tab go round the doors, never out of the card.
  it('goes round its doors with Tab and Shift+Tab', () => {
    render(<Rail metric="pts" onSelect={() => {}} />)
    const button = document.querySelector<HTMLElement>('[data-rail-metric]')!
    act(() => button.focus())
    fireEvent.click(button)
    const doors = [...document.querySelectorAll<HTMLElement>('[data-door]')]
    expect(doors.length).toBeGreaterThan(1)
    const at = (): string | undefined => (document.activeElement as HTMLElement).dataset.door
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true })
    expect(at()).toBe(doors[doors.length - 1].dataset.door)
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' })
    expect(at()).toBe(doors[0].dataset.door)
    expect(document.querySelector('[data-door-card="pts"]')).not.toBeNull()
  })
})
