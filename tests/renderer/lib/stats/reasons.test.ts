import { describe, expect, it } from 'vitest'
import { linesReason, sharedReason, unsaid } from '@/lib/stats/pageTheme'
import { groupReason, type CompareRow } from '@/lib/stats/compare'
import { compareReason, type CompareRow as TeamsRow } from '@/lib/stats/games'

const TRACKED = 'Tracked from 2013-14.'

describe('one reason, once (D59, T1917)', () => {
  it('names the reason two or more missing figures share', () => {
    expect(sharedReason([TRACKED, TRACKED])).toBe(TRACKED)
    expect(sharedReason([TRACKED, TRACKED, TRACKED])).toBe(TRACKED)
  })

  it('says nothing for one missing figure: its own line says it', () => {
    expect(sharedReason([TRACKED])).toBeNull()
    expect(sharedReason([])).toBeNull()
  })

  it('says nothing when the reasons differ, or one has none the read gives', () => {
    expect(sharedReason([TRACKED, 'Recorded from 1996-97.'])).toBeNull()
    expect(sharedReason([TRACKED, null])).toBeNull()
    expect(sharedReason([null, null])).toBeNull()
  })

  it('reads the missing lines of a section, not the ones with a value', () => {
    const line = (
      value: string,
      missing: string | null
    ): { value: string; missing: string | null } => ({
      value,
      missing
    })
    expect(linesReason([line('21.4', null), line('—', TRACKED), line('—', TRACKED)])).toBe(TRACKED)
    // A dash with no reason (no games, a team with no play by play) is a reason the read does not give.
    expect(linesReason([line('—', TRACKED), line('—', TRACKED), line('—', null)])).toBeNull()
    expect(linesReason([line('21.4', null), line('—', TRACKED)])).toBeNull()
  })

  it('reads a Compare group: rows no slot has a value for', () => {
    const cell = (text: string): CompareRow['cells'][number] => ({
      text,
      percentile: null,
      rank: null,
      lead: false,
      title: ''
    })
    const row = (metric: string, texts: string[], missing: string | null): CompareRow => ({
      metric,
      label: metric,
      sub: '',
      info: null,
      cells: [...texts.map(cell), null],
      missing
    })
    expect(
      groupReason([
        row('min', ['31.2', '28.0'], null),
        row('a', ['—', '—'], TRACKED),
        row('b', ['—', '—'], TRACKED)
      ])
    ).toBe(TRACKED)
    // A row blank for every slot with no reason given keeps the group from saying one.
    expect(groupReason([row('a', ['—', '—'], TRACKED), row('b', ['—', '—'], null)])).toBeNull()
  })

  it('reads a game’s two teams: rows neither side has', () => {
    const row = (metric: string, away: string, home: string, missing: string | null): TeamsRow => ({
      metric,
      label: metric,
      away,
      home,
      edge: null,
      missing
    })
    expect(
      compareReason([
        row('pace', '98.1', '99.4', null),
        row('a', '—', '—', TRACKED),
        row('b', '—', '—', TRACKED)
      ])
    ).toBe(TRACKED)
    expect(
      compareReason([row('a', '—', '—', TRACKED), row('b', '—', '—', 'Recorded from 1996-97.')])
    ).toBeNull()
  })
})

describe('the engine’s notes under a group (T1917)', () => {
  it('drops a note restating a reason a line says, keeping one on a metric with a value', () => {
    const lines = [
      { label: 'Deflections', missing: 'Recorded from 2016-17.' },
      { label: 'Points', missing: null }
    ]
    expect(
      unsaid(['Deflections: starts in 2016-17.', 'Points: starts in 1996-97.', 'Estimated.'], lines)
    ).toEqual(['Points: starts in 1996-97.', 'Estimated.'])
  })
})
