import { describe, expect, it } from 'vitest'
import { doorOfKey, doorsFor, possessive, shortName } from '@/lib/stats/doorway'
import type { MetricInfo } from '@shared/stats/types'

const TS = {
  id: 'ts_pct',
  short: 'TS%',
  label: 'True shooting percentage',
  entity: 'player'
} as MetricInfo
const jokic = { entity: 'player' as const, id: '203999', name: 'Nikola Jokić' }

describe('a statistic’s doors (T1910, card 5)', () => {
  it('are the board, a chart, this player’s trend and the Glossary, each with its key', () => {
    expect(doorsFor(TS, jokic)).toEqual([
      { key: 'L', label: 'Leaderboard by TS%' },
      { key: 'C', label: 'Chart TS% against…' },
      { key: 'T', label: 'Jokić’s TS% by season' },
      { key: 'G', label: 'In the Glossary' }
    ])
  })

  it('offer no trend from a page of the other kind, or from none', () => {
    const team = { entity: 'team' as const, id: '1', name: 'Denver Nuggets' }
    expect(doorsFor(TS, team).map((d) => d.key)).toEqual(['L', 'C', 'G'])
    expect(doorsFor(TS, null).map((d) => d.key)).toEqual(['L', 'C', 'G'])
  })

  it('say on a board’s own head that the board door sorts it', () => {
    expect(doorsFor(TS, null, 'Sort this board by')[0]).toEqual({
      key: 'L',
      label: 'Sort this board by TS%'
    })
  })

  it('open only the Glossary for a statistic the league lacks', () => {
    const lacking = { ...TS, unavailable: 'Not recorded for the WNBA.' }
    expect(doorsFor(lacking, jokic)).toEqual([{ key: 'G', label: 'In the Glossary' }])
  })

  it('call a player by their surname, without a suffix, and a team by its name', () => {
    expect(shortName({ ...jokic, name: 'Shai Gilgeous-Alexander' })).toBe('Gilgeous-Alexander')
    expect(shortName({ ...jokic, name: 'Jaren Jackson Jr.' })).toBe('Jackson')
    expect(shortName({ ...jokic, name: 'Gary Trent Jr' })).toBe('Trent')
    expect(shortName({ entity: 'team', id: '1', name: 'Denver Nuggets' })).toBe('Denver Nuggets')
    expect(possessive('Williams')).toBe('Williams’')
  })

  it('open by their key, either case, and by no other', () => {
    const doors = doorsFor(TS, jokic)
    expect(doorOfKey(doors, 'l')?.key).toBe('L')
    expect(doorOfKey(doors, 'G')?.key).toBe('G')
    expect(doorOfKey(doors, 'x')).toBeNull()
    expect(doorOfKey(doors, 'Enter')).toBeNull()
  })
})
