// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MetricDoor } from '@/components/stats/Doorway'
import { MetricHover } from '@/components/stats/MetricCard'
import { DoorProvider, type DoorActions } from '@/lib/stats/doorway'
import type { MetricInfo } from '@shared/stats/types'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const AST = {
  id: 'ast',
  short: 'AST',
  label: 'Assists',
  description: 'Passes credited as leading to a made field goal.',
  entity: 'player',
  family: 'traditional',
  kind: 'recorded',
  sources: [],
  categories: [],
  sampleLabel: 'games',
  qualifyLabel: 'games',
  stability: null,
  firstSeason: 1994
} as unknown as MetricInfo
const jokic = { entity: 'player' as const, id: '203999', name: 'Nikola Jokić' }

function setup(): DoorActions {
  const actions: DoorActions = {
    onBoard: vi.fn(),
    onChart: vi.fn(),
    onTrend: vi.fn(),
    onGlossary: vi.fn()
  }
  render(
    <DoorProvider value={actions}>
      <MetricHover info={AST}>
        <MetricDoor info={AST} subject={jokic}>
          Assists
        </MetricDoor>
      </MetricHover>
    </DoorProvider>
  )
  return actions
}

const name = (): HTMLElement => screen.getByRole('button', { name: 'Assists' })
const card = (): HTMLElement | null => document.querySelector('[data-door-card]')

describe('a statistic’s doorway (T1910)', () => {
  it('opens its card on a click, the focus in it, and a key opens a door', () => {
    const actions = setup()
    fireEvent.click(name())
    expect(card()).not.toBeNull()
    expect(document.activeElement?.getAttribute('data-door')).toBe('L')
    fireEvent.keyDown(document.activeElement!, { key: 't' })
    expect(actions.onTrend).toHaveBeenCalledWith(jokic, 'ast')
    expect(card()).toBeNull()
  })

  it('closes on Escape and gives the focus back to the name', async () => {
    setup()
    // A real press focuses the button before its click; fireEvent's click alone does not.
    act(() => name().focus())
    fireEvent.click(name())
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(card()).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(name()))
  })

  it('keeps the analyst’s hover card, and never shows both cards together', () => {
    vi.useFakeTimers()
    setup()
    // Focus opens the hover card after its delay, as resting the pointer does.
    act(() => name().focus())
    act(() => vi.advanceTimersByTime(500))
    expect(screen.getByText('Passes credited as leading to a made field goal.')).toBeTruthy()
    // Enter is a press by key: the hover card closes as the doorway opens.
    fireEvent.keyDown(name(), { key: 'Enter' })
    fireEvent.click(name())
    act(() => vi.advanceTimersByTime(500))
    expect(card()).not.toBeNull()
    expect(document.querySelectorAll('[data-radix-popper-content-wrapper]')).toHaveLength(1)
  })

  it('is the name alone outside the shell, where no doors are given', () => {
    render(
      <MetricDoor info={AST} subject={null}>
        Assists
      </MetricDoor>
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Assists')).toBeTruthy()
  })
})
