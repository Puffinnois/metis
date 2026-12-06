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
})
