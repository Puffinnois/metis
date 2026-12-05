// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ColumnPicker } from '@/components/stats/ColumnPicker'
import { pickable, tabOf } from '@/lib/stats/leaderboard'
import { catalogueFixture } from '../../fixtures/catalogue'

const CATALOGUE = catalogueFixture()
const players = tabOf('player', 'ALL')
const team = tabOf('team', 'offense')
const ids = (tab: typeof players): string[] =>
  pickable(CATALOGUE, tab)
    .map((m) => m.id)
    .filter((id) => id !== 'min')

afterEach(cleanup)

function open(tab: typeof players, columns: string[], onChange = vi.fn()): typeof onChange {
  render(
    <ColumnPicker
      tab={tab}
      catalogue={CATALOGUE}
      columns={columns}
      onChange={onChange}
      onReset={() => {}}
    />
  )
  fireEvent.click(screen.getByTitle('Choose the columns'))
  return onChange
}

// The checkbox of a metric, by its row's label in the picker (each metric may sit in several groups).
const boxes = (label: string): HTMLInputElement[] =>
  [...document.querySelectorAll<HTMLLabelElement>('label')]
    .filter((l) => l.querySelector('span')?.textContent === label)
    .map((l) => l.querySelector('input')!)

describe('the column picker’s limit', () => {
  it('stops a player board at 39 without Minutes, says why, and still takes Minutes as the 40th', () => {
    const onChange = open(players, ids(players).slice(0, 39))
    expect(screen.getByText(/39 of 39 columns/)).toBeTruthy()
    expect(document.querySelector('[data-column-limit]')?.textContent).toBe(
      'The 40th place is kept for Minutes, which decides who qualifies.'
    )
    const other = CATALOGUE.find((m) => m.id === ids(players)[45])!
    const locked = boxes(other.label)
    expect(locked.length).toBeGreaterThan(0)
    expect(locked.every((b) => b.disabled)).toBe(true)
    // A box locked by the limit points at the line that says why.
    const why = document.querySelector('[data-column-limit]')!.id
    expect(locked.every((b) => b.getAttribute('aria-describedby') === why)).toBe(true)
    const minutes = boxes('Minutes')
    expect(minutes.length).toBeGreaterThan(0)
    expect(minutes.every((b) => !b.disabled)).toBe(true)
    fireEvent.click(minutes[0])
    expect(onChange).toHaveBeenCalledWith([...ids(players).slice(0, 39), 'min'])
  })

  it('holds 40 with Minutes among them, and lets Minutes go to 39 without dropping anything', () => {
    const columns = ['min', ...ids(players).slice(0, 39)]
    const onChange = open(players, columns)
    expect(screen.getByText(/40 of 40 columns/)).toBeTruthy()
    expect(document.querySelector('[data-column-limit]')).toBeNull()
    const minutes = boxes('Minutes')
    expect(minutes.every((b) => b.checked && !b.disabled)).toBe(true)
    fireEvent.click(minutes[0])
    expect(onChange).toHaveBeenCalledWith(columns.slice(1))
  })

  it('stops a team board at 40, with no place kept and no line', () => {
    const onChange = open(team, ids(team).slice(0, 39))
    expect(screen.getByText(/39 of 40 columns/)).toBeTruthy()
    expect(document.querySelector('[data-column-limit]')).toBeNull()
    const fortieth = CATALOGUE.find((m) => m.id === ids(team)[39])!
    const open40 = boxes(fortieth.label)
    expect(open40.length).toBeGreaterThan(0)
    expect(open40.every((b) => !b.disabled)).toBe(true)
    fireEvent.click(open40[0])
    expect(onChange).toHaveBeenCalledWith(ids(team).slice(0, 40))
    cleanup()
    // At 40 the rest are locked, and no line is drawn: a team board keeps no place.
    open(team, ids(team).slice(0, 40))
    expect(screen.getByText(/40 of 40 columns/)).toBeTruthy()
    const forty1 = CATALOGUE.find((m) => m.id === ids(team)[45])!
    const rest = boxes(forty1.label)
    expect(rest.length).toBeGreaterThan(0)
    expect(rest.every((b) => b.disabled && !b.hasAttribute('aria-describedby'))).toBe(true)
    expect(document.querySelector('[data-column-limit]')).toBeNull()
  })
})
