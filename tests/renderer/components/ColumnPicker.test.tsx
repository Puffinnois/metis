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
    expect(boxes(other.label).every((b) => b.disabled)).toBe(true)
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
    open(team, ids(team).slice(0, 39))
    expect(screen.getByText(/39 of 40 columns/)).toBeTruthy()
    expect(document.querySelector('[data-column-limit]')).toBeNull()
  })
})
