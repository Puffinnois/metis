// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CompareToggle, PickButton, TrayBar } from '@/components/stats/Tray'
import { DEFAULT_COMPARE, type CompareState } from '@/lib/stats/compare'
import { trayPlace } from '@/lib/stats/tray'
import { TrayProvider, useTrayState } from '@/lib/stats/useTray'
import type { StatsData } from '@/lib/stats/useStats'
import { resetUndo, undoLast, undoSteps, useUndoToast } from '@/lib/undo'
import type { StatsSeason } from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'

vi.mock('@/lib/api', () => ({
  api: {
    stats: {
      query: vi.fn(),
      player: vi.fn(async (_league: unknown, id: string) => ({ id, name: `Player ${id}` }))
    }
  }
}))

const team = (id: string, code: string, name: string): StatsSeason['teams'][number] => ({
  id,
  code,
  name,
  conference: null,
  division: null
})

const catalogue = catalogueFixture()
const DATA: StatsData = {
  status: null,
  catalogue,
  byId: new Map(catalogue.map((m) => [m.id, m])),
  seasons: [
    {
      season: 2026,
      firstDate: '2025-10-21',
      lastDate: '2026-04-12',
      types: [{ type: 'regular', games: 1230 }],
      teams: [
        team('BOS', 'BOS', 'Boston Celtics'),
        team('LAL', 'LAL', 'Los Angeles Lakers'),
        team('NYK', 'NYK', 'New York Knicks'),
        team('MIA', 'MIA', 'Miami Heat')
      ]
    }
  ],
  version: 'v1',
  error: null
}

const TEAMS: [string, string][] = [
  ['BOS', 'Boston Celtics'],
  ['LAL', 'Los Angeles Lakers'],
  ['NYK', 'New York Knicks'],
  ['MIA', 'Miami Heat']
]

/** The toast's words, as the app's toast would show them. */
function Toast(): React.JSX.Element {
  const t = useUndoToast()
  return <output data-toast="">{t?.text ?? ''}</output>
}
const toast = (): string => document.querySelector('[data-toast]')?.textContent ?? ''

/** The shell's part: Compare's state, the tray over it, rows with their picks and a header toggle. */
function Harness({
  initial = DEFAULT_COMPARE,
  shown = true,
  onOpen = () => {}
}: {
  initial?: CompareState
  shown?: boolean
  onOpen?: () => void
}): React.JSX.Element {
  const [compare, setCompare] = useState(initial)
  const tray = useTrayState({
    league: 'nba',
    compare,
    setCompare: (f) => setCompare(f),
    data: DATA,
    scope: { season: 2026, seasonType: 'regular', range: { kind: 'season' } },
    onOpen
  })
  return (
    <TrayProvider value={tray}>
      <ul>
        {TEAMS.map(([id, name]) => (
          <li key={id} className="group/fav">
            {name} <PickButton entity="team" id={id} name={name} />
          </li>
        ))}
      </ul>
      <CompareToggle entity="team" id="BOS" name="Boston Celtics" />
      <TrayBar tray={tray} data={DATA} shown={shown} />
      <Toast />
    </TrayProvider>
  )
}

const add = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name: `Add ${name} to Compare` }))
}
const region = (): HTMLElement | null => document.querySelector('[data-tray]')
const live = (): string => document.querySelector('[data-tray-live]')?.textContent ?? ''

beforeEach(() => resetUndo())
afterEach(() => {
  cleanup()
  resetUndo()
})

describe('the Compare tray (T1916)', () => {
  it('is absent while empty, its live line mounted so the first pick is heard', () => {
    render(<Harness />)
    expect(region()).toBeNull()
    expect(document.querySelector('[data-tray-live]')?.getAttribute('aria-live')).toBe('polite')
  })

  it('shows each pick from a row, says it once, and keeps the row button out of the Tab order', () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Miami Heat')
    expect(screen.getByRole('region', { name: 'Compare tray, 2 teams' })).toBeTruthy()
    expect(
      [...document.querySelectorAll('[data-tray-pick]')].map((e) =>
        e.getAttribute('data-tray-pick')
      )
    ).toEqual(['BOS', 'MIA'])
    expect(live()).toBe('Added Miami Heat to Compare, 2 of 3')
    const row = screen.getAllByRole('button', { name: 'Remove Boston Celtics from Compare' })[0]
    expect(row.getAttribute('aria-pressed')).toBe('true')
    expect(row.getAttribute('tabindex')).toBe('-1')
    // A pick's name is a name like any other: it opens a peek.
    expect(region()?.querySelector('[data-link]')?.getAttribute('data-link')).toMatch(/team/)
  })

  it('refuses a fourth pick with its reason, replacing nobody', () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    add('New York Knicks')
    add('Miami Heat')
    expect(live()).toBe('Compare is full, 3 of 3. Remove one to add Miami Heat')
    expect(document.querySelectorAll('[data-tray-pick]')).toHaveLength(3)
    expect(document.querySelector('[data-tray-pick="MIA"]')).toBeNull()
  })

  it('refuses the other kind, with the way round it', () => {
    render(<Harness initial={{ ...DEFAULT_COMPARE, slots: ['1', null, null], autofill: false }} />)
    add('Boston Celtics')
    expect(live()).toBe('Compare holds players. Clear the tray to compare teams')
    expect(document.querySelector('[data-compare-toggle]')?.getAttribute('aria-disabled')).toBe(
      'true'
    )
  })

  it('toggles from a page header: Compare, then In Compare', () => {
    render(<Harness />)
    const toggle = (): HTMLElement => document.querySelector('[data-compare-toggle]') as HTMLElement
    expect(toggle().textContent).toBe('Compare')
    fireEvent.click(toggle())
    expect(toggle().textContent).toBe('In Compare')
    expect(toggle().getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(toggle())
    expect(region()).toBeNull()
  })

  it('undoes an addition with no toast, a removal and a Clear with one', async () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Miami Heat')
    expect(undoSteps().at(-1)?.label).toBe('adding Miami Heat to Compare')
    expect(toast()).toBe('')
    fireEvent.click(
      region()!.querySelector('[aria-label="Remove Miami Heat from Compare"]') as HTMLElement
    )
    expect(undoSteps().at(-1)?.place).toBe(trayPlace('nba'))
    expect(toast()).toBe('Removed Miami Heat from Compare')
    await act(() => undoLast(trayPlace('nba')))
    expect(document.querySelector('[data-tray-pick="MIA"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(region()).toBeNull()
    expect(toast()).toBe('Cleared Compare')
    await act(() => undoLast(trayPlace('nba')))
    expect(document.querySelectorAll('[data-tray-pick]')).toHaveLength(2)
  })

  it('opens Compare only on its own button, and is not shown on Compare itself', () => {
    const onOpen = vi.fn()
    const { unmount } = render(<Harness onOpen={onOpen} />)
    add('Boston Celtics')
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    unmount()
    render(
      <Harness
        shown={false}
        initial={{
          ...DEFAULT_COMPARE,
          entity: 'team',
          slots: ['BOS', null, null],
          autofill: false
        }}
      />
    )
    expect(region()).toBeNull()
  })
})
