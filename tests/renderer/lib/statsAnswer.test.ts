// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { answerFor, answerNote, answerRows, boardFor } from '@/lib/stats/answer'
import {
  boardOnScreen,
  boardRows,
  leaderboardQuery,
  rankedForBoard,
  tabOf
} from '@/lib/stats/leaderboard'
import { setLeague } from '@/lib/stats/league'
import type { StatsScope } from '@/lib/stats/scope'
import { LEAGUES } from '@shared/leagues'
import { CATALOGUE, metricIn } from '@shared/stats/catalogue'
import { QUESTIONS } from '@shared/stats/catalogue/questions'
import { sampleLabel } from '@shared/stats/samples'
import type { MetricInfo, StatsResult } from '@shared/stats/types'

/** The catalogue as a league's renderer receives it (as `statsCategoryViews.test.ts` builds it). */
const info = (league: keyof typeof LEAGUES): MetricInfo[] =>
  CATALOGUE.map((d) => {
    const def = metricIn(d, LEAGUES[league])
    return {
      ...def,
      grains: def.published ? ['season'] : ['game', 'season'],
      sampleLabel: sampleLabel(def.sample),
      qualifyLabel: sampleLabel(def.qualifyBy ?? def.sample),
      stability: null
    } as unknown as MetricInfo
  })
const NBA = info('nba')
const NBA_BY_ID = new Map(NBA.map((m) => [m.id, m]))
const WNBA = info('wnba')
const WNBA_BY_ID = new Map(WNBA.map((m) => [m.id, m]))
const q = (id: string): (typeof QUESTIONS)[number] => QUESTIONS.find((x) => x.id === id)!
const season = (s: number): StatsScope => ({
  season: s,
  seasonType: 'regular',
  range: { kind: 'season' }
})

afterEach(() => setLeague('nba'))

describe('a question’s board (the manager’s ruling 4)', () => {
  it('is the board the home’s “All →” opens, sorted by the metric, qualified, per game for a count', () => {
    const a = answerFor(q('blocks'), NBA, NBA_BY_ID, season(2026), LEAGUES.nba)
    expect(a.kind).toBe('board')
    if (a.kind !== 'board') return
    expect(a.board).toMatchObject({
      entity: 'player',
      sort: { by: 'blk', dir: 'desc' },
      mode: 'perGame',
      qualifiedOnly: true
    })
    expect(a.board.columns).toContain('blk')
    expect(a.board).toEqual(boardFor('player', 'blk', 'perGame', NBA, NBA_BY_ID))
  })

  it('reads with the board’s own query, so Enter opens the very rows shown', () => {
    const a = answerFor(q('three'), NBA, NBA_BY_ID, season(2026), LEAGUES.nba)
    if (a.kind !== 'board') throw new Error(a.reason)
    expect(a.query).toEqual(leaderboardQuery(a.board, season(2026), NBA_BY_ID))
    expect(a.board.mode).toBe('raw')
  })

  it('keeps a total or a rate raw where per game would not hold', () => {
    expect(boardFor('player', 'ts_pct', 'perGame', NBA, NBA_BY_ID).mode).toBe('raw')
    expect(boardFor('team', 'team_win_pct', 'perGame', NBA, NBA_BY_ID).mode).toBe('raw')
  })

  it('answers a season before a statistic was recorded with the catalogue’s reason', () => {
    const a = answerFor(q('hustle'), NBA, NBA_BY_ID, season(2010), LEAGUES.nba)
    expect(a).toMatchObject({ kind: 'missing', reason: 'Recorded from 2016-17.' })
  })

  it('answers a statistic the league does not have with its reason, never an empty list', () => {
    setLeague('wnba')
    const a = answerFor(q('isolation'), WNBA, WNBA_BY_ID, season(2025), LEAGUES.wnba)
    expect(a).toMatchObject({
      kind: 'missing',
      reason: 'Not published for the WNBA: no release holds play types.'
    })
  })
})

/** A board's answer in the engine's order: [id, team, blocks per game, qualified on minutes]. */
function result(rows: [string, string, number, boolean][]): StatsResult {
  const cell = (value: number, qualified: boolean): object => ({ value, qualified, sample: 1 })
  return {
    columns: [{ id: 'blk', unit: 'number', decimals: 1, aggregation: 'sum' }, { id: 'min' }],
    total: rows.length,
    rows: rows.map(([id, team, v, ok]) => ({
      id,
      name: id,
      team,
      position: null,
      group: {},
      games: 50,
      values: { blk: cell(v, true), min: cell(1000, ok) }
    }))
  } as unknown as StatsResult
}

describe('the five shown', () => {
  it('are the board’s first five qualified rows, ranked and shown as the board shows them', () => {
    const a = answerFor(q('blocks'), NBA, NBA_BY_ID, season(2026), LEAGUES.nba)
    if (a.kind !== 'board') throw new Error(a.reason)
    const r = result([
      ['Wembanyama', 'SAS', 3.84, true],
      ['Short stint', 'NYK', 3.5, false],
      ['Kessler', 'UTA', 2.41, true],
      ['Turner', 'IND', 2.0, true],
      ['Lively', 'DAL', 1.9, true],
      ['Holmgren', 'OKC', 1.8, true],
      ['Sixth', 'BOS', 1.7, true]
    ])
    const rows = answerRows(r, a.board, a.metric, a.query)
    expect(rows.map((x) => [x.rank, x.name, x.team, x.value])).toEqual([
      [1, 'Wembanyama', 'SAS', '3.8'],
      [2, 'Kessler', 'UTA', '2.4'],
      [3, 'Turner', 'IND', '2.0'],
      [4, 'Lively', 'DAL', '1.9'],
      [5, 'Holmgren', 'OKC', '1.8']
    ])
  })

  it('are the board Enter opens: the same five, in the same order, with the same ranks', () => {
    const a = answerFor(q('blocks'), NBA, NBA_BY_ID, season(2026), LEAGUES.nba)
    if (a.kind !== 'board') throw new Error(a.reason)
    // In the engine's order: the query sorts, and neither the board nor the answer sorts again.
    const r = result([
      ['Wembanyama', 'SAS', 3.84, true],
      ['Short stint', 'NYK', 3.5, false],
      ['Kessler', 'UTA', 2.41, true],
      ['Turner', 'IND', 2.0, true],
      ['Lively', 'DAL', 1.9, true],
      ['Holmgren', 'OKC', 1.8, true],
      ['Sixth', 'BOS', 1.7, true]
    ])
    // The board screen's own path for an unfiltered board (StatsLeaderboard), on the board Enter opens.
    const opened = boardRows(
      rankedForBoard(r, tabOf(a.board.entity, a.board.tab), a.query),
      a.board,
      '',
      null,
      null
    )
      .slice(0, 5)
      .map(({ row, rank }) => [rank, row.name])
    const shown = answerRows(r, a.board, a.metric, a.query).map((x) => [x.rank, x.name])
    expect(shown).toEqual(opened)
    expect(shown.map(([, n]) => n)).toEqual([
      'Wembanyama',
      'Kessler',
      'Turner',
      'Lively',
      'Holmgren'
    ])
  })

  it('are read as the board screen reads the board Enter opens: the same query and key, trimmed too', () => {
    for (const [cat, byId, league] of [
      [NBA, NBA_BY_ID, LEAGUES.nba],
      [WNBA, WNBA_BY_ID, LEAGUES.wnba]
    ] as const) {
      setLeague(league.id)
      for (const question of QUESTIONS) {
        const a = answerFor(question, cat, byId, season(2026), league)
        if (a.kind !== 'board') continue
        // StatsLeaderboard reads the board it is handed through boardOnScreen, then leaderboardQuery;
        // the read-ahead and the board share one key, `q|` and the query's JSON, so the text must match.
        const screen = leaderboardQuery(boardOnScreen(a.board, byId).board, season(2026), byId)
        expect(JSON.stringify(screen), question.id).toBe(JSON.stringify(a.query))
      }
    }
    // B7 of the box's verifier: a board past its limit is trimmed by the screen, and the answer's own
    // path (answerFor, the query the box reads) must still send the screen's query. Each question's
    // sub-group is given 45 more statistics in turn, so a board opened on that sub-group runs past the
    // limit; those opened on the curated Key stats do not, and at least one must.
    setLeague('nba')
    let trimmed = 0
    for (const question of QUESTIONS) {
      const metric = NBA_BY_ID.get(question.metrics[0])
      if (!metric?.categories?.length) continue
      const more = NBA.filter(
        (m) => m.entity === metric.entity && m.tier !== 'stored' && m.id !== metric.id
      )
        .slice(0, 45)
        .map((m) => ({ ...m, id: `${m.id}_x`, categories: metric.categories }) as MetricInfo)
      const big = [...NBA, ...more]
      const bigById = new Map(big.map((m) => [m.id, m]))
      const a = answerFor(question, big, bigById, season(2026), LEAGUES.nba)
      if (a.kind !== 'board') continue
      const shown = boardOnScreen(a.board, bigById)
      if (shown.leftOut.length > 0) trimmed++
      expect(
        JSON.stringify(leaderboardQuery(shown.board, season(2026), bigById)),
        question.id
      ).toBe(JSON.stringify(a.query))
    }
    expect(trimmed).toBeGreaterThan(0)
  })

  it('say how they are counted, and in which season and season type', () => {
    const a = answerFor(q('blocks'), NBA, NBA_BY_ID, season(2026), LEAGUES.nba)
    if (a.kind !== 'board') throw new Error(a.reason)
    expect(answerNote(a.board, '2025-26', 'Regular season')).toBe(
      'Per game · 2025-26 · Regular season · qualified players'
    )
  })
})
