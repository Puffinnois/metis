import { describe, expect, it } from 'vitest'
import {
  boardChange,
  boardChangeKey,
  countWords,
  inSentence,
  scopeChangeKey,
  removalToast,
  sameBoard,
  sameQuestion,
  type Asked,
  scopeChange,
  whatWords,
  whenWords,
  whoWords,
  type BoardWords
} from '@/lib/stats/boardLine'
import type { StatsScope } from '@/lib/stats/scope'
import type { LeaderboardBoard, StatsFilter } from '@shared/stats/types'

const board: LeaderboardBoard = {
  entity: 'player',
  tab: 'G',
  columns: ['pts', 'fg3_pct'],
  sort: { by: 'pts', dir: 'desc' },
  mode: 'perGame',
  qualifiedOnly: true,
  team: null
}
const words: BoardWords = {
  metric: (id) => ({ pts: 'Points', fg3_pct: '3P%' })[id] ?? id,
  category: (id) => ({ shooting: 'Shooting' })[id] ?? id,
  view: (key) => ({ threes: 'Threes' })[key] ?? null,
  team: (id) => ({ '2': 'BOS' })[id] ?? id,
  filter: (f: StatsFilter) => `${f.metric ?? f.attribute} ${f.op} ${String(f.value)}`
}
const scope: StatsScope = { season: 2026, seasonType: 'regular', range: { kind: 'season' } }

describe('the line’s words (T1915)', () => {
  it('who: the position, a team, favourites', () => {
    expect(whoWords(board, words)).toBe('Guards')
    expect(whoWords({ ...board, team: '2', favourites: true }, words)).toBe(
      'Guards on BOS, favourites'
    )
    expect(whoWords({ ...board, entity: 'team', tab: 'defense' }, words, 'Opponents')).toBe(
      'Opponents'
    )
  })

  it('what: the category and its preset, and the reader’s own columns', () => {
    expect(whatWords('Overview', null, false)).toBe('Overview')
    expect(whatWords('Shooting', 'Threes', false)).toBe('Shooting › Threes')
    expect(whatWords('Shooting', 'Shooting', false)).toBe('Shooting')
    expect(whatWords('Shooting', 'Threes', true)).toBe('Shooting › Threes, your columns')
  })

  it('when: the season type, the range and a moment', () => {
    expect(whenWords(scope, board)).toBe('Regular season, whole season')
    expect(
      whenWords(
        { ...scope, range: { kind: 'last', n: 10, of: 'appearances' } },
        { ...board, split: 'clutch' }
      )
    ).toMatch(/^Regular season, last 10 games, clutch/)
  })

  it('how counted: qualified, shrunk, z-scores', () => {
    expect(countWords(board, true)).toBe('qualified')
    expect(countWords({ ...board, qualifiedOnly: false }, true)).toBe('every row')
    expect(countWords({ ...board, shrunk: true, zScores: true }, true)).toBe(
      'qualified, shrunk, z-scores'
    )
    expect(countWords(board, false)).toBe('as published')
  })
})

describe('a board changed since its view was opened', () => {
  it('reads an absent optional setting as its default, so a 1.4 view opens unchanged', () => {
    const saved14 = { ...board }
    const shown = {
      ...board,
      shrunk: false,
      zScores: false,
      favourites: false,
      split: null,
      category: '',
      view: '',
      filters: []
    }
    expect(sameBoard(saved14, shown)).toBe(true)
    // A preset key without a category is no preset.
    expect(sameBoard(saved14, { ...shown, view: 'threes' })).toBe(true)
  })

  it('sees each setting changed', () => {
    const changes: Partial<LeaderboardBoard>[] = [
      { tab: 'F' },
      { columns: ['pts'] },
      { sort: { by: 'pts', dir: 'asc' } },
      { mode: 'raw' },
      { qualifiedOnly: false },
      { shrunk: true },
      { zScores: true },
      { team: '2' },
      { split: 'clutch' },
      { favourites: true },
      { category: 'shooting' },
      { filters: [{ metric: 'pts', op: 'atLeast', value: 10 }] }
    ]
    for (const c of changes) expect(sameBoard(board, { ...board, ...c })).toBe(false)
  })
})

describe('the same question to the engine (T1909)', () => {
  const ask = (b: Partial<LeaderboardBoard>, s?: StatsScope): Asked => ({
    board: { ...board, ...b },
    scope: s
  })
  const points: StatsFilter = { metric: 'pts', op: 'atLeast', value: 20 } as StatsFilter

  it('counts the columns alone, and the category preset that picks them, as the same question', () => {
    expect(sameQuestion(ask({}), ask({ columns: ['fg3_pct', 'pts', 'ast'] }))).toBe(true)
    expect(
      sameQuestion(
        ask({ category: 'shooting', view: 'threes' }),
        ask({ category: 'shooting', view: 'all' })
      )
    ).toBe(true)
  })

  it('counts a sort, a filter, Qualified only and the scope as a new question', () => {
    expect(sameQuestion(ask({}), ask({ sort: { by: 'pts', dir: 'asc' } }))).toBe(false)
    expect(sameQuestion(ask({}), ask({ sort: { by: 'fg3_pct', dir: 'desc' } }))).toBe(false)
    expect(sameQuestion(ask({}), ask({ filters: [points] }))).toBe(false)
    expect(sameQuestion(ask({}), ask({ qualifiedOnly: false }))).toBe(false)
    expect(sameQuestion(ask({}, scope), ask({}, { ...scope, season: 2025 }))).toBe(false)
  })

  it('reads an absent setting as its default', () => {
    const full = ask({ shrunk: false, zScores: false, split: null, favourites: false, filters: [] })
    expect(sameQuestion(ask({}), full)).toBe(true)
  })

  it('leaves out a condition not yet finished, which the engine is not sent', () => {
    const open = { ...points, value: null } as unknown as StatsFilter
    expect(sameQuestion(ask({}), ask({ filters: [open] }))).toBe(true)
    expect(sameQuestion(ask({ filters: [points] }), ask({ filters: [points, open] }))).toBe(true)
  })
})

describe('a label in a sentence', () => {
  it('lowers a common word, and keeps a name', () => {
    expect(inSentence('Whole season')).toBe('whole season')
    expect(inSentence('Last 10 games')).toBe('last 10 games')
    expect(inSentence('Clutch')).toBe('clutch')
    expect(inSentence('Jan 5 – Feb 1')).toBe('Jan 5 – Feb 1')
    expect(inSentence('Jan 5 – 9')).toBe('Jan 5 – 9')
    expect(inSentence('NCAA tournament')).toBe('NCAA tournament')
    expect(inSentence('NBA Cup final')).toBe('NBA Cup final')
    expect(inSentence("Commissioner's Cup final")).toBe("Commissioner's Cup final")
    expect(
      scopeChange(scope, {
        ...scope,
        range: { kind: 'dates', from: '2026-01-05', to: '2026-02-01' }
      })
    ).toMatch(/^the range Jan 5/)
  })
})

describe('the setting a change is to, so a value typed is one step', () => {
  const f: StatsFilter = { metric: 'pts', op: 'atLeast', value: 1 }
  it('names one condition, added or typed in, and nothing else', () => {
    expect(boardChangeKey(board, { ...board, filters: [f] })).toBe('filter:0')
    const one = { ...board, filters: [f] }
    expect(boardChangeKey(one, { ...board, filters: [{ ...f, value: 12 }] })).toBe('filter:0')
    expect(boardChangeKey(one, { ...board, filters: [{ ...f, op: 'atMost' }] })).toBe('filter:0')
    expect(boardChangeKey(one, { ...one, mode: 'raw' })).toBeUndefined()
    expect(boardChangeKey(one, { ...board, filters: [] })).toBeUndefined()
    expect(
      boardChangeKey(one, { ...board, filters: [{ attribute: 'age', op: 'atLeast', value: 1 }] })
    ).toBeUndefined()
    expect(
      boardChangeKey(board, { ...board, sort: { by: 'fg3_pct', dir: 'desc' } })
    ).toBeUndefined()
  })

  it('names one end of a range, or its count, each its own; not a season or a kind of range', () => {
    const dates: StatsScope = {
      ...scope,
      range: { kind: 'dates', from: '2026-01-01', to: '2026-02-01' }
    }
    const range = (r: object): StatsScope => ({
      ...dates,
      range: { ...dates.range, ...r } as never
    })
    expect(scopeChangeKey(dates, range({ to: '2026-02-02' }))).toBe('range:to')
    expect(scopeChangeKey(dates, range({ from: '2026-01-02' }))).toBe('range:from')
    // The start then the end are two steps, however quickly.
    expect(scopeChangeKey(dates, range({ from: '2026-01-02' }))).not.toBe(
      scopeChangeKey(dates, range({ to: '2026-02-02' }))
    )
    expect(scopeChangeKey(dates, range({ from: '2026-01-02', to: '2026-02-02' }))).toBeUndefined()
    const last: StatsScope = { ...scope, range: { kind: 'last', n: 10, of: 'appearances' } }
    expect(
      scopeChangeKey(last, { ...last, range: { kind: 'last', n: 12, of: 'appearances' } })
    ).toBe('range:n')
    expect(scopeChangeKey(last, { ...last, range: { kind: 'last', n: 10, of: 'team' } })).toBe(
      'range:of'
    )
    expect(scopeChangeKey(scope, last)).toBeUndefined()
    expect(scopeChangeKey(scope, { ...scope, season: 2025 })).toBeUndefined()
  })
})

describe('the words naming a change, for the undo toast', () => {
  const change = (patch: Partial<LeaderboardBoard>): string =>
    boardChange(board, { ...board, ...patch }, words)

  it('names each setting', () => {
    expect(change({ sort: { by: 'fg3_pct', dir: 'desc' } })).toBe('the sort by 3P%')
    expect(change({ sort: { by: 'pts', dir: 'asc' } })).toBe('the sort order of Points')
    expect(change({ mode: 'per36' })).toBe('the switch to per 36 minutes')
    expect(change({ tab: 'C' })).toBe('the position Centers')
    expect(change({ columns: ['pts'] })).toBe('the columns')
    expect(change({ qualifiedOnly: false })).toBe('Qualified only off')
    expect(change({ shrunk: true })).toBe('Shrunk rates on')
    expect(change({ zScores: true })).toBe('Z-scores on')
    expect(change({ favourites: true })).toBe('Favourites only on')
    expect(change({ team: '2' })).toBe('the team BOS')
    expect(boardChange({ ...board, team: '2' }, board, words)).toBe('all teams')
    expect(change({ split: 'clutch' })).toMatch(/^the moment clutch/)
  })

  it('names a category change by the category, not the columns and sort it brings', () => {
    expect(
      change({
        category: 'shooting',
        view: 'threes',
        columns: ['fg3_pct'],
        sort: { by: 'fg3_pct', dir: 'desc' }
      })
    ).toBe('the category Shooting')
    expect(
      boardChange(
        { ...board, category: 'shooting', view: 'x' },
        { ...board, category: 'shooting', view: 'threes' },
        words
      )
    ).toBe('the preset Threes')
  })

  it('names a condition added, changed or removed, and a removal says so in the toast', () => {
    const f: StatsFilter = { metric: 'pts', op: 'atLeast', value: 10 }
    const g: StatsFilter = { attribute: 'age', op: 'atMost', value: 25 }
    expect(change({ filters: [f] })).toBe('the filter pts atLeast 10')
    const two = { ...board, filters: [f, g] }
    expect(boardChange(two, { ...two, filters: [f] }, words)).toBe(
      'removing the filter age atMost 25'
    )
    expect(boardChange(two, { ...two, filters: [] }, words)).toBe('removing 2 filters')
    expect(boardChange(two, { ...two, filters: [f, { ...g, value: 30 }] }, words)).toBe(
      'the filter age atMost 30'
    )
    expect(removalToast('removing the filter age atMost 25')).toBe(
      'Removed the filter age atMost 25'
    )
    expect(removalToast('the sort by Points')).toBeUndefined()
  })

  it('names a change of scope', () => {
    expect(scopeChange(scope, { ...scope, season: 2025 })).toBe('the season 2024-25')
    expect(scopeChange(scope, { ...scope, seasonType: 'playoffs' })).toBe(
      'the season type playoffs'
    )
    expect(scopeChange(scope, { ...scope, range: { kind: 'last', n: 5, of: 'appearances' } })).toBe(
      'the range last 5 games'
    )
  })
})
