import { describe, expect, it } from 'vitest'
import { groupReasons, linesReasons, unsaid } from '@/lib/stats/pageTheme'
import { compareGroupReasons, type CompareRow } from '@/lib/stats/compare'
import { compareReasons, type CompareRow as TeamsRow } from '@/lib/stats/games'

const TRACKED = 'Tracked from 2013-14.'

describe('one reason, once (D59, T1917)', () => {
  const OLD = 'Recorded from 1996-97.'

  it('says the reason alone when it covers every missing figure', () => {
    expect(groupReasons([TRACKED, TRACKED])).toEqual([TRACKED])
    expect(groupReasons([TRACKED, TRACKED, TRACKED])).toEqual([TRACKED])
  })

  it('says nothing for one missing figure, or none with a reason: each line keeps its own', () => {
    expect(groupReasons([TRACKED])).toEqual([])
    expect(groupReasons([])).toEqual([])
    expect(groupReasons([null, null])).toEqual([])
  })

  it('says each of several reasons once, in order, with the figures it covers', () => {
    expect(groupReasons([OLD, TRACKED, TRACKED, OLD, TRACKED])).toEqual([
      '2 figures: Recorded from 1996-97.',
      '3 figures: Tracked from 2013-14.'
    ])
  })

  it('counts a reason beside figures with none, and says nothing for those', () => {
    expect(groupReasons([TRACKED, null, TRACKED])).toEqual(['2 figures: Tracked from 2013-14.'])
    expect(groupReasons([TRACKED, null])).toEqual(['1 figure: Tracked from 2013-14.'])
  })

  it('leaves the reason exactly as the read gives it, its case untouched', () => {
    const ELO = 'Elo is read from 2022-23: its first season starts every team level.'
    const AS_OF = 'A rating as of a game, so it has no season total.'
    expect(groupReasons([ELO, AS_OF, ELO])).toEqual([`2 figures: ${ELO}`, `1 figure: ${AS_OF}`])
  })

  it('reads the missing lines of a section, not the ones with a value', () => {
    const line = (
      value: string,
      missing: string | null
    ): { value: string; missing: string | null } => ({
      value,
      missing
    })
    expect(linesReasons([line('21.4', null), line('—', TRACKED), line('—', TRACKED)])).toEqual([
      TRACKED
    ])
    expect(linesReasons([line('—', TRACKED), line('—', TRACKED), line('—', null)])).toEqual([
      '2 figures: Tracked from 2013-14.'
    ])
    expect(linesReasons([line('21.4', null), line('—', TRACKED)])).toEqual([])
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
      compareGroupReasons([
        row('min', ['31.2', '28.0'], null),
        row('a', ['—', '—'], TRACKED),
        row('b', ['—', '—'], TRACKED)
      ])
    ).toEqual([TRACKED])
    expect(
      compareGroupReasons([row('a', ['—', '—'], TRACKED), row('b', ['—', '—'], null)])
    ).toEqual(['1 figure: Tracked from 2013-14.'])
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
      compareReasons([
        row('pace', '98.1', '99.4', null),
        row('a', '—', '—', TRACKED),
        row('b', '—', '—', TRACKED)
      ])
    ).toEqual([TRACKED])
    expect(compareReasons([row('a', '—', '—', TRACKED), row('b', '—', '—', OLD)])).toEqual([
      '1 figure: Tracked from 2013-14.',
      '1 figure: Recorded from 1996-97.'
    ])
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

  it('keeps the notes of a figure with a value whose reason is not its coverage', () => {
    // A player outside the pool: Points has a value and says why it has no rank, not its seasons.
    const lines = [
      { label: 'Points', value: '2.8', missing: 'Not ranked here: outside the 1,000 players.' },
      { label: 'Deflections', value: '—', missing: 'Recorded from 2016-17.' }
    ]
    expect(
      unsaid(['Points: as of the last game in scope.', 'Deflections: starts in 2016-17.'], lines)
    ).toEqual(['Points: as of the last game in scope.'])
  })
})
