import { describe, expect, it } from 'vitest'
import { DEFAULT_COMPARE, type CompareState } from '@/lib/stats/compare'
import {
  addPick,
  clearPicks,
  isPicked,
  pickCount,
  pickStep,
  pickWords,
  refusalWords,
  removePick,
  restorePicks,
  starWords,
  starsPlace,
  togglePick,
  trayPlace
} from '@/lib/stats/tray'

const player = (id: string): { entity: 'player'; id: string } => ({ entity: 'player', id })
const team = (id: string): { entity: 'team'; id: string } => ({ entity: 'team', id })
const picked = (...slots: (string | null)[]): CompareState => ({
  ...DEFAULT_COMPARE,
  slots: slots as CompareState['slots'],
  autofill: slots.every((s) => s === null)
})

describe('the tray (T1916)', () => {
  it('adds in the first open slot, and starts the reader’s own list from that pick alone', () => {
    const r = addPick(DEFAULT_COMPARE, player('a'))
    expect(r.outcome).toBe('added')
    expect(r.state.slots).toEqual(['a', null, null])
    // Compare's example of the leaders goes.
    expect(r.state.autofill).toBe(false)
    expect(addPick(picked(null, 'b', null), player('a')).state.slots).toEqual(['a', 'b', null])
  })

  it('says a subject already in is in, and changes nothing', () => {
    const s = picked('a', null, null)
    expect(addPick(s, player('a'))).toEqual({ state: s, outcome: 'in' })
  })

  it('never replaces a pick: a full tray refuses', () => {
    const s = picked('a', 'b', 'c')
    expect(addPick(s, player('d'))).toEqual({ state: s, outcome: 'full' })
  })

  it('holds one kind: the other is refused while anyone is picked, and taken by an empty tray', () => {
    const s = picked('a', null, null)
    expect(addPick(s, team('BOS')).outcome).toBe('other')
    const t = addPick(picked(null, null, null), team('BOS'))
    expect(t.outcome).toBe('added')
    expect(t.state.entity).toBe('team')
    expect(t.state.slots).toEqual(['BOS', null, null])
  })

  it('takes a pick out leaving its slot open, so the others keep their places', () => {
    const s = removePick(picked('a', 'b', 'c'), 'b')
    expect(s.slots).toEqual(['a', null, 'c'])
    expect(s.autofill).toBe(false)
    expect(removePick(s, 'zz')).toBe(s)
  })

  it('brings the example back when the last pick goes, or on Clear', () => {
    expect(removePick(picked('a', null, null), 'a').autofill).toBe(true)
    const c = clearPicks({ ...picked('BOS', null, null), entity: 'team' })
    expect(c.slots).toEqual([null, null, null])
    expect(c.autofill).toBe(true)
    expect(c.entity).toBe('team')
  })

  it('toggles: out when picked, else in or refused', () => {
    expect(togglePick(picked('a', null, null), player('a')).outcome).toBe('removed')
    expect(togglePick(picked('a', null, null), player('b')).outcome).toBe('added')
    expect(togglePick(picked('a', 'b', 'c'), player('d')).outcome).toBe('full')
    expect(togglePick(picked('a', null, null), team('BOS')).outcome).toBe('other')
  })

  it('counts and reads the picks', () => {
    const s = picked(null, 'b', 'c')
    expect(pickCount(s)).toBe(2)
    expect(isPicked(s, player('b'))).toBe(true)
    expect(isPicked(s, team('b'))).toBe(false)
  })

  it('says each outcome in one line, with the way round a refusal', () => {
    const two = picked('a', 'b', null)
    expect(pickWords('added', 'Nikola Jokić', two)).toBe('Added Nikola Jokić to Compare, 2 of 3')
    expect(pickWords('added', 'Nikola Jokić', two, 'player', '2023-24 to 2025-26')).toBe(
      'Added Nikola Jokić to Compare, 2 of 3 · over 2023-24 to 2025-26'
    )
    expect(pickWords('removed', 'Nikola Jokić', two)).toBe('Removed Nikola Jokić from Compare')
    expect(pickWords('cleared', '', two)).toBe('Cleared Compare')
    expect(pickWords('other', 'Boston Celtics', two, 'team')).toBe(
      'Compare holds players. Clear the tray to compare teams'
    )
    expect(pickWords('other', 'Nikola Jokić', { ...two, entity: 'team' }, 'player')).toBe(
      'Compare holds teams. Clear the tray to compare players'
    )
    expect(pickWords('full', 'Nikola Jokić', picked('a', 'b', 'c'))).toBe(
      'Compare is full, 3 of 3. Remove one to add Nikola Jokić'
    )
    expect(refusalWords(two, 'full')).toBe('Compare is full: remove a pick first')
    expect(refusalWords(two, 'other')).toBe('Compare holds players: clear the tray first')
  })

  it('undoes to the picks, their kind and the example’s state together', () => {
    const before = picked(null, null, null)
    const step = pickStep(before)
    const after = addPick(before, team('BOS')).state
    const back = restorePicks({ ...after, mode: 'per36' }, step)
    expect(back.slots).toEqual(before.slots)
    expect(back.entity).toBe(before.entity)
    expect(back.autofill).toBe(true)
    // Undo puts back the picks only: the reader's other choices stay.
    expect(back.mode).toBe('per36')
  })

  it('keeps the tray’s and the stars’ steps with the league', () => {
    expect(trayPlace('wnba')).toBe('tray|wnba')
    expect(starsPlace('nba')).toBe('stars|nba')
  })

  it('words a star’s step, with a toast only for one taken off', () => {
    expect(starWords('A’ja Wilson', false)).toEqual({
      label: 'starring A’ja Wilson',
      failed: 'Could not star A’ja Wilson: it was not saved'
    })
    expect(starWords('A’ja Wilson', true)).toEqual({
      label: 'taking the star off A’ja Wilson',
      toast: 'Took the star off A’ja Wilson',
      failed: 'Could not take the star off A’ja Wilson: it was not saved'
    })
  })
})
