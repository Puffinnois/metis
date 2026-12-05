// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CompareToggle, PickButton, TrayBar } from '@/components/stats/Tray'
import { DEFAULT_COMPARE, type CompareState } from '@/lib/stats/compare'
import { trayPlace } from '@/lib/stats/tray'
import { setLastInput } from '@/lib/motion'
import { TrayProvider, useTrayState, type Example, type Tray } from '@/lib/stats/useTray'
import type { StatsData } from '@/lib/stats/useStats'
import { resetUndo, undoLast, undoStep, undoSteps, useUndoToast } from '@/lib/undo'
import type { StatsSeason } from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'

vi.mock('@/lib/api', () => ({
  api: {
    stats: {
      query: vi.fn(),
      // A record that never comes: the tray keeps the name the pick was made with.
      player: vi.fn(() => new Promise(() => {}))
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
  onOpen = () => {},
  onOpenPage = () => {},
  example = null,
  player = false,
  grab
}: {
  initial?: CompareState
  shown?: boolean
  onOpen?: () => void
  onOpenPage?: (id: string) => void
  /** The leaders Compare would show as its example. */
  example?: Example | null
  /** A player's pick button too, for a tray of players. */
  player?: boolean
  /** Hands the tray out, for a test to read what is not on screen. */
  grab?: (tray: Tray) => void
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
  const { setExample } = tray
  grab?.(tray)
  useEffect(() => setExample(example), [setExample, example])
  return (
    <TrayProvider value={tray}>
      <nav>
        <button type="button" aria-current="page">
          Leaderboards
        </button>
      </nav>
      <ul>
        {TEAMS.map(([id, name]) => (
          <li key={id} className="group/fav">
            {name} <PickButton entity="team" id={id} name={name} />
          </li>
        ))}
      </ul>
      <CompareToggle entity="team" id="BOS" name="Boston Celtics" />
      {player && <PickButton entity="player" id="P9" name="Pat Nine" />}
      <TrayBar
        tray={tray}
        data={DATA}
        shown={shown}
        onOpenPlayer={onOpenPage}
        onOpenTeam={onOpenPage}
      />
      <Toast />
    </TrayProvider>
  )
}

const add = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name: `Add ${name} to Compare` }))
}
const region = (): HTMLElement | null => document.querySelector('[data-tray]')
const live = (): string =>
  [...document.querySelectorAll('[data-tray-live]')].map((e) => e.textContent).join('')

beforeEach(() => resetUndo())
afterEach(() => {
  cleanup()
  resetUndo()
})

describe('the Compare tray (T1916)', () => {
  it('is absent while empty, its live line mounted so the first pick is heard', () => {
    render(<Harness />)
    expect(region()).toBeNull()
    expect(
      [...document.querySelectorAll('[data-tray-live]')].map((e) => e.getAttribute('aria-live'))
    ).toEqual(['polite', 'polite'])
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

  it('takes the toast away when a later pick comes, so its Undo never drops that pick', async () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    add('New York Knicks')
    fireEvent.click(
      region()!.querySelector(
        '[aria-label="Remove Los Angeles Lakers from Compare"]'
      ) as HTMLElement
    )
    const removed = undoSteps().at(-1)!.id
    expect(toast()).toBe('Removed Los Angeles Lakers from Compare')
    add('Miami Heat')
    expect(toast()).toBe('')
    // Pressed anyway (a stale button), it is refused and Miami stays.
    await act(() => undoStep(removed))
    expect(document.querySelector('[data-tray-pick="MIA"]')).not.toBeNull()
    expect(toast()).toMatch(/^Not undone/)
  })

  it('makes the three leaders of Compare’s example the picks on a pick of one of them', () => {
    const example: Example = { entity: 'team', slots: ['BOS', 'LAL', 'NYK'], names: {} }
    render(<Harness example={example} />)
    add('Los Angeles Lakers')
    expect(
      [...document.querySelectorAll('[data-tray-pick]')].map((e) =>
        e.getAttribute('data-tray-pick')
      )
    ).toEqual(['BOS', 'LAL', 'NYK'])
    expect(live()).toBe('Added Los Angeles Lakers to Compare, 3 of 3')
    // A second pick of it takes that one out, and only that one.
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove Los Angeles Lakers from Compare' })[0]
    )
    expect(
      [...document.querySelectorAll('[data-tray-pick]')].map((e) =>
        e.getAttribute('data-tray-pick')
      )
    ).toEqual(['BOS', 'NYK'])
  })

  it('names the leaders kept from the example by the names Compare showed', () => {
    const example: Example = {
      entity: 'player',
      slots: ['P1', 'P9', 'P3'],
      names: { P1: 'Pat One', P3: 'Pat Three' }
    }
    render(<Harness example={example} player initial={{ ...DEFAULT_COMPARE, entity: 'player' }} />)
    add('Pat Nine')
    expect(
      [...document.querySelectorAll('[data-tray] button[data-name]')].map((e) => e.textContent)
    ).toEqual(['Pat One', 'Pat Nine', 'Pat Three'])
  })

  it('says a line the same as the last again, in the other region', () => {
    render(<Harness />)
    const holder = (): string | null =>
      [...document.querySelectorAll('[data-tray-live]')]
        .find((e) => e.textContent)
        ?.getAttribute('data-tray-live') ?? null
    add('Boston Celtics')
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove Boston Celtics from Compare' })[0]
    )
    // A removal is the toast's to say: no region holds a line, so the next one is heard.
    expect(live()).toBe('')
    add('Boston Celtics')
    expect(live()).toBe('Added Boston Celtics to Compare, 1 of 3')
    // The same refusal twice in a row moves to the other region, so it is heard twice.
    add('Los Angeles Lakers')
    add('New York Knicks')
    add('Miami Heat')
    const first = holder()
    add('Miami Heat')
    expect(live()).toBe('Compare is full, 3 of 3. Remove one to add Miami Heat')
    expect(holder()).not.toBe(first)
  })

  it('keeps the bar’s note true to the tray after a removal', () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Miami Heat')
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Miami Heat from Compare' })[0])
    expect(document.querySelector('[data-tray-note]')?.textContent).toBe(
      'Removed Miami Heat from Compare'
    )
  })

  it('opens a pick’s page from its name, a button that takes the focus', () => {
    const onOpenPage = vi.fn()
    render(<Harness onOpenPage={onOpenPage} />)
    add('Boston Celtics')
    const name = region()!.querySelector('button[data-link]') as HTMLButtonElement
    expect(name.textContent).toBe('Boston Celtics')
    name.focus()
    expect(document.activeElement).toBe(name)
    fireEvent.click(name)
    expect(onOpenPage).toHaveBeenCalledWith('BOS')
  })

  /** The bar's own remove, not the row's pick of the same name. */
  const own = (name: string): HTMLElement =>
    [...document.querySelectorAll<HTMLElement>('[data-tray] button')].find(
      (b) => b.getAttribute('aria-label') === `Remove ${name} from Compare`
    )!
  /** A press by keyboard: the focused button, Enter, then the click Enter makes. */
  const byKeys = (el: HTMLElement): void => {
    el.focus()
    fireEvent.keyDown(el, { key: 'Enter' })
    fireEvent.click(el)
  }
  /** A press by pointer: the button takes the focus on the press, then the click. */
  const byPointer = (el: HTMLElement): void => {
    fireEvent.pointerDown(el)
    el.focus()
    fireEvent.click(el)
  }
  const focusedName = (): string | null =>
    (document.activeElement as HTMLElement).getAttribute('data-name')

  it('moves the focus after a removal by keyboard: next name, else previous, then the nav (B2)', async () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    add('New York Knicks')
    byKeys(own('Los Angeles Lakers'))
    expect(focusedName()).toBe('New York Knicks')
    byKeys(own('New York Knicks'))
    expect(focusedName()).toBe('Boston Celtics')
    byKeys(own('Boston Celtics'))
    expect(region()).toBeNull()
    // Where a change of page leaves it: the nav's button for the page on screen.
    expect(document.activeElement?.textContent).toBe('Leaderboards')
    // An Undo bringing the tray back leaves the focus where it is.
    await act(() => undoLast(trayPlace('nba')))
    expect(region()).not.toBeNull()
    expect(document.activeElement?.textContent).toBe('Leaderboards')
  })

  it('moves the focus after C on a pick’s name, read from the key itself', () => {
    let tray: Tray | null = null
    render(<Harness grab={(t) => (tray = t)} />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    // C is the peek's, on the document: here it takes the focused name's pick out, as there.
    const onC = (e: KeyboardEvent): void => {
      const li = (e.target as HTMLElement).closest('[data-tray-pick]')
      if (e.key === 'c' && li)
        tray!.toggle({ entity: 'team', id: li.getAttribute('data-tray-pick')!, name: '' })
    }
    document.addEventListener('keydown', onC)
    const boston = document.querySelector<HTMLElement>('[data-tray-pick="BOS"] button[data-name]')!
    boston.focus()
    fireEvent.keyDown(boston, { key: 'c' })
    document.removeEventListener('keydown', onC)
    expect(focusedName()).toBe('Los Angeles Lakers')
  })

  it('leaves the focus to fall after a removal by pointer, a pick’s X or Clear', () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    add('New York Knicks')
    byPointer(own('Los Angeles Lakers'))
    expect(document.querySelector('[data-tray-pick="LAL"]')).toBeNull()
    expect(document.activeElement).toBe(document.body)
    // A key pressed earlier on the bar makes no later pointer removal a keyboard one.
    fireEvent.keyDown(own('Boston Celtics'), { key: 'Enter' })
    byPointer(own('New York Knicks'))
    expect(document.activeElement).toBe(document.body)
    byPointer(screen.getByRole('button', { name: 'Clear' }))
    expect(region()).toBeNull()
    expect(document.activeElement).toBe(document.body)
  })

  it('sends the focus to the nav after Clear by keyboard, and nowhere on a removal from elsewhere', () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    // A pick taken out from its row, the focus elsewhere: nothing moves.
    const other = screen.getByRole('button', { name: 'Compare' })
    other.focus()
    fireEvent.click(document.querySelectorAll<HTMLElement>('[data-pick="true"]')[0])
    expect(document.activeElement).toBe(other)
    byKeys(screen.getByRole('button', { name: 'Clear' }))
    expect(region()).toBeNull()
    expect(document.activeElement?.textContent).toBe('Leaderboards')
  })

  it('takes no focus into the tray on a later undo after the focus left it for the page', async () => {
    render(<Harness />)
    add('Boston Celtics')
    add('Los Angeles Lakers')
    own('Boston Celtics').focus()
    // A click on blank space: the focus goes to the page.
    ;(document.activeElement as HTMLElement).blur()
    await act(() => undoLast(trayPlace('nba')))
    expect(document.activeElement).toBe(document.body)
  })

  it('gives the row a pick was made on once, and none after an undo or from a header', async () => {
    let tray: Tray | null = null
    render(<Harness grab={(t) => (tray = t)} />)
    add('Boston Celtics')
    const pick = document.querySelectorAll<HTMLElement>('[data-pick="true"]')[0]
    expect(tray!.takeRow()).toBe(pick)
    expect(tray!.takeRow()).toBeNull()
    add('Los Angeles Lakers')
    await act(() => undoLast(trayPlace('nba')))
    expect(tray!.takeRow()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(document.querySelector<HTMLElement>('[data-compare-toggle]')!)
    expect(tray!.takeRow()).toBeNull()
  })

  it('names a player by the name they were picked with until their record loads', () => {
    render(<Harness player />)
    add('Pat Nine')
    expect(region()!.querySelector('button[data-link]')?.textContent).toBe('Pat Nine')
    expect(region()!.querySelector('[aria-label="Remove Pat Nine from Compare"]')).not.toBeNull()
  })
})

describe('the tray rising (T1908)', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion
  })

  for (const level of ['full', 'reduced', 'off'])
    it(`rises on a pointer pick while shown, and stops by a timer, at ${level}`, () => {
      // At Off the class is drawn as nothing (main.css), and taken off all the same.
      document.documentElement.dataset.motion = level
      vi.useFakeTimers()
      try {
        setLastInput('pointer')
        render(<Harness />)
        add('Boston Celtics')
        expect(region()?.classList.contains('m-rise')).toBe(true)
        act(() => vi.advanceTimersByTime(250))
        expect(region()?.classList.contains('m-rise')).toBe(false)
      } finally {
        vi.useRealTimers()
      }
    })

  it('does not rise when an undo by the pointer brings the picks back: it rises on a pick only', async () => {
    document.documentElement.dataset.motion = 'full'
    setLastInput('pointer')
    render(<Harness />)
    add('Boston Celtics')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(region()).toBeNull()
    // The toast's Undo, pressed by the pointer.
    await act(() => undoLast(trayPlace('nba')))
    expect(region()).not.toBeNull()
    expect(region()?.classList.contains('m-rise')).toBe(false)
    // A pick after it rises again.
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    add('Miami Heat')
    expect(region()?.classList.contains('m-rise')).toBe(true)
  })

  it('does not rise when shown later (back from Compare), by the pointer or a key', () => {
    setLastInput('pointer')
    const { rerender } = render(<Harness shown={false} />)
    add('Boston Celtics')
    expect(region()).toBeNull()
    rerender(<Harness shown />)
    expect(region()).not.toBeNull()
    expect(region()?.classList.contains('m-rise')).toBe(false)
  })
})
