// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PlayerRail } from '@/components/stats/PlayerRail'
import { DoorProvider, type DoorActions } from '@/lib/stats/doorway'
import { catalogueFixture } from '../../fixtures/catalogue'

afterEach(cleanup)

const BY_ID = new Map(catalogueFixture().map((m) => [m.id, m]))

const DOORS: DoorActions = {
  onBoard: () => {},
  onChart: () => {},
  onTrend: () => {},
  onGlossary: () => {}
}

function Rail({ metric }: { metric: string }): React.JSX.Element {
  return (
    <DoorProvider value={DOORS}>
      <PlayerRail
        position="ALL"
        onPosition={() => {}}
        metric={metric}
        onMetric={() => {}}
        rows={() => []}
        teams={[]}
        team={null}
        onTeam={() => {}}
        loading={false}
        error={null}
        range="Whole season"
        byId={BY_ID}
        selected={null}
        onSelect={() => {}}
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
})
