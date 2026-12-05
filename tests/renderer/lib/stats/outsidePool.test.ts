import { describe, expect, it } from 'vitest'
import {
  markOutside,
  OUTSIDE_POOL,
  outsideFetch,
  ownQuery,
  unrankedRow,
  withOwnRow
} from '@/lib/stats/player'
import type { SectionView, StatLine } from '@/lib/stats/dashboard'
import type { StatsResult, StatsRow } from '@shared/stats/types'

const row = (id: string, qualified: Record<string, boolean> = {}): StatsRow => ({
  id,
  name: id,
  team: 'DUKE',
  position: 'F',
  group: {},
  games: 8,
  values: Object.fromEntries(
    ['pts', 'reb', 'ast'].map((m) => [
      m,
      {
        value: 10,
        raw: 80,
        sample: 8,
        qualified: qualified[m] ?? true,
        percentile: 1,
        rank: 1,
        pool: 1,
        z: { score: null, mean: 10, sd: 0, n: 1 }
      }
    ])
  )
})

const result = (rows: StatsRow[]): StatsResult => ({
  grain: 'season',
  columns: [],
  rows,
  total: rows.length,
  notes: [],
  ms: 1
})

const full = (): StatsResult => result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`)))

const line = (metric: string, over: Partial<StatLine> = {}): StatLine => ({
  metric,
  label: metric,
  value: '10.0',
  percentile: null,
  rank: null,
  missing: null,
  title: '',
  info: undefined,
  ...over
})

describe('a player outside the pool the rankings read', () => {
  it('says why in one wording, shared with the peek', () => {
    expect(OUTSIDE_POOL).toBe(
      'Not ranked here: outside the 1,000 players with the most minutes, which the rankings read.'
    )
  })

  it('reads the player alone, unranked: a rank among one row would be first of one', () => {
    const q = ownQuery(
      ['pts', 'reb'],
      '42',
      { season: 2027, seasonType: 'regular', range: { kind: 'season' } },
      'perGame'
    )
    expect(q.scope.players).toEqual(['42'])
    expect(q.ranks).toBe(false)
    expect(q.metrics).toEqual(['pts', 'reb', 'min'])
    expect(q.transform).toBe('perGame')
    expect(q.limit).toBe(1)
    expect(q.rankAmong).toBeUndefined()
    expect(q.poolSizes).toBeUndefined()
    expect(q.scope.positions).toBeUndefined()
  })

  it('is outside only when the pool came back full without them', () => {
    expect(outsideFetch(full(), 'far')).toBe(true)
    expect(outsideFetch(full(), 'p3')).toBe(false)
    // A pool that is not full holds every player of the position: one missing is missing for
    // another reason, and nothing is said for them.
    expect(outsideFetch(result([row('p1')]), 'far')).toBe(false)
  })

  it('adds their own row with nothing ranked, the pool untouched', () => {
    const pool = full()
    const merged = withOwnRow(pool, result([row('far')]), 'far')
    expect(merged.rows).toHaveLength(1001)
    expect(merged.rows.slice(0, 1000)).toEqual(pool.rows)
    expect(merged.total).toBe(pool.total)
    const own = merged.rows[1000]
    expect(own.values.pts).toEqual({
      value: 10,
      raw: 80,
      sample: 8,
      qualified: true,
      percentile: null,
      rank: null
    })
    // An own read that holds no such row leaves the pool as it was.
    expect(withOwnRow(pool, result([]), 'far')).toBe(pool)
    expect(unrankedRow(row('x')).values.reb.pool).toBeUndefined()
  })

  it('gives a qualified line the reason, and leaves the rest as the read has them', () => {
    const views: SectionView[] = [
      {
        title: '',
        lines: [
          line('pts'),
          line('reb'),
          line('ast', { value: '—' }),
          line('plus_minus', { value: '—', missing: 'No plus-minus here.' }),
          line('per', { info: { unranked: true } as StatLine['info'] })
        ]
      }
    ]
    const own = row('far', { reb: false })
    own.values.per = { ...own.values.pts }
    const [v] = markOutside(views, own)
    expect(v.lines.map((l) => l.missing)).toEqual([
      OUTSIDE_POOL,
      // Under the sample: its empty track says so.
      null,
      // No value: nothing to rank.
      null,
      'No plus-minus here.',
      // Ranked by no one by design.
      null
    ])
    expect(markOutside(views, undefined)).toBe(views)
  })
})
