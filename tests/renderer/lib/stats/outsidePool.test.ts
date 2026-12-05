import { describe, expect, it } from 'vitest'
import {
  markOutside,
  NO_POSITION,
  NOT_DIVISION_I,
  outsideContext,
  outsideReason,
  OUTSIDE_POOL,
  poolCut,
  ownQuery,
  unrankedRow,
  withOwnRow,
  wouldRank
} from '@/lib/stats/player'
import type { SectionView, StatLine } from '@/lib/stats/dashboard'
import type { StatsResult, StatsRow, StatsSeason } from '@shared/stats/types'
import { belowSample } from '@/lib/stats/pageTheme'

const row = (id: string, qualified: Record<string, boolean> = {}): StatsRow => ({
  id,
  name: id,
  team: 'DUKE',
  position: 'F',
  group: {},
  games: 8,
  values: Object.fromEntries(
    ['pts', 'reb', 'ast', 'min', 'fg3_pct', 'go_ahead', 'flat'].map((m) => [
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

/** The forwards' pool as the engine cuts it: 1,000 rows of 1,886. */
const full = (): StatsResult => ({
  ...result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`))),
  total: 1886
})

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

  it('counts a read as cut only by the engine’s count', () => {
    expect(poolCut(full())).toBe(true)
    // Exactly 1,000 players, all of them read: not cut, so one missing is missing for another reason.
    const exactly = result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`)))
    expect(poolCut(exactly)).toBe(false)
    expect(poolCut(result([row('p1')]))).toBe(false)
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

  /** The pool with the player's own row added, its columns saying who qualifies alone or is shrunk. */
  const pooled = (own: StatsRow): StatsResult => ({
    ...withOwnRow(full(), result([own]), 'far'),
    columns: [
      { id: 'fg3_pct', ownQualifier: true },
      { id: 'shr', shrunk: true }
    ] as StatsResult['columns']
  })
  const views = (): SectionView[] => [
    {
      title: '',
      lines: [
        line('pts'),
        line('reb'),
        line('ast', { value: '—' }),
        line('plus_minus', { value: '—', missing: 'No plus-minus here.' }),
        line('fg3_pct'),
        line('go_ahead', { info: { unranked: true, direction: 'higher' } as StatLine['info'] }),
        line('flat', { info: { unranked: true, direction: 'neutral' } as StatLine['info'] })
      ]
    }
  ]

  it('gives the reason to a line the pool would rank, and leaves the rest as the read has them', () => {
    const [v] = markOutside(views(), pooled(row('far', { reb: false })), 'far', 'F', OUTSIDE_POOL)
    expect(v.lines.map((l) => l.missing)).toEqual([
      OUTSIDE_POOL,
      // Under its own sample: its empty track says so.
      null,
      // No value: nothing to rank.
      null,
      'No plus-minus here.',
      OUTSIDE_POOL,
      // Ranked with no bar: it would have a rank.
      OUTSIDE_POOL,
      // Never ranked: no reason to give.
      null
    ])
    expect(markOutside(views(), result([]), 'far', 'F', OUTSIDE_POOL)).toEqual(views())
  })

  it('says nothing of the cut to a player under the minutes qualifier, as the pool ranks them nowhere', () => {
    const under = row('far', { min: false })
    const [v] = markOutside(views(), pooled(under), 'far', 'F', OUTSIDE_POOL)
    // Only the metric that qualifies by its own minimum alone (D33) would be ranked.
    expect(v.lines.map((l) => l.missing)).toEqual([
      null,
      null,
      null,
      'No plus-minus here.',
      OUTSIDE_POOL,
      null,
      null
    ])
  })

  it('ranks a shrunk rate with any sample, as the engine does', () => {
    const r = row('far', { min: false })
    r.values.shr = { ...r.values.pts, qualified: false, sample: 3 }
    expect(wouldRank(r, pooled(r), 'shr', 'F')).toBe(true)
    r.values.shr = { ...r.values.shr, sample: 0 }
    expect(wouldRank(r, pooled(r), 'shr', 'F')).toBe(false)
  })

  /** A Division I row, the pool read by its position. */
  const D1 = { rankedTeam: () => true, byPosition: true }

  it('says why from their own row: no position on record, or a pool cut by its limit', () => {
    expect(NO_POSITION).toBe('Not ranked here: no position on record for this season.')
    const none = { ...row('far'), position: null }
    expect(outsideReason(full(), none, D1)).toBe(NO_POSITION)
    expect(outsideReason(result([row('p1')]), none, D1)).toBe(NO_POSITION)
    expect(outsideReason(full(), row('far'), D1)).toBe(OUTSIDE_POOL)
    // Positioned and missing from a pool that was not cut: nothing established, nothing said.
    expect(outsideReason(result([row('p1')]), row('far'), D1)).toBeNull()
    expect(outsideReason(full(), undefined, D1)).toBeNull()
    // Under its own sample on rebounds: the empty track stays.
    const short = { ...row('far', { reb: false }), position: null }
    const [v] = markOutside(views(), pooled(short), 'far', 'F', NO_POSITION)
    expect(v.lines[0].missing).toBe(NO_POSITION)
    expect(v.lines[1].missing).toBeNull()
  })

  it('says the cut, not the position, when the pool was read by no position (D4)', () => {
    const none = { ...row('far'), position: null }
    const any = { rankedTeam: () => true, byPosition: false }
    expect(outsideReason(full(), none, any)).toBe(OUTSIDE_POOL)
    expect(outsideReason(result([row('p1')]), none, any)).toBeNull()
  })

  it('gives a team outside Division I its own reason, before the cut or the position (D1)', () => {
    expect(NOT_DIVISION_I).toBe('Not ranked here: the rankings read Division I players alone.')
    const other = { rankedTeam: (t: string | null) => t !== 'DUKE', byPosition: true }
    expect(outsideReason(full(), row('far'), other)).toBe(NOT_DIVISION_I)
    expect(outsideReason(full(), { ...row('far'), position: null }, other)).toBe(NOT_DIVISION_I)
    expect(outsideReason(result([row('p1')]), row('far'), other)).toBe(NOT_DIVISION_I)
    // Nothing read says the division: neither reason, nor the cut's.
    const unknown = { rankedTeam: () => null, byPosition: true }
    expect(outsideReason(full(), row('far'), unknown)).toBeNull()
    expect(outsideReason(full(), { ...row('far'), position: null }, unknown)).toBeNull()
  })

  it('reads the division from the seasons’ teams, which list a college league’s Division I alone', () => {
    const seasons = [
      { season: 2027, teams: [{ id: '1', code: 'DUKE', name: 'Duke' }] },
      { season: 2026, teams: [] }
    ] as unknown as StatsSeason[]
    const ctx = outsideContext(seasons, 2027, true, 'F')
    expect(ctx.rankedTeam('DUKE')).toBe(true)
    expect(ctx.rankedTeam('BLOOM')).toBe(false)
    expect(ctx.rankedTeam(null)).toBeNull()
    expect(ctx.byPosition).toBe(true)
    expect(outsideContext(seasons, 2026, true, 'F').rankedTeam('DUKE')).toBeNull()
    expect(outsideContext(seasons, 2027, true, null).byPosition).toBe(false)
    // A league that ranks every team: always.
    expect(outsideContext(seasons, 2027, false, 'F').rankedTeam('BLOOM')).toBe(true)
    // While the profile is read nothing is said of the division, so no reason flashes and turns.
    expect(outsideContext(seasons, 2027, true, 'F', null, true).rankedTeam('BLOOM')).toBeNull()
    expect(outsideContext(seasons, 2027, false, 'F', null, true).rankedTeam('BLOOM')).toBe(true)
  })

  it('tells a team outside Division I sharing a Division I code apart by the profile’s team id', () => {
    // A real pair: "MAN" is Manhattan (2363, Division I) and Manhattanville (2879) in 2021-22.
    const seasons = [
      { season: 2022, teams: [{ id: '2363', code: 'MAN', name: 'Manhattan Jaspers' }] }
    ] as unknown as StatsSeason[]
    const at = (team: { id: string; code: string }, latest = [2022]): boolean | null =>
      outsideContext(seasons, 2022, true, 'G', { seasons: latest, team }).rankedTeam('MAN')
    expect(at({ id: '2879', code: 'MAN' })).toBe(false)
    expect(at({ id: '2363', code: 'MAN' })).toBe(true)
    // Their profile's team is a later season's: the code alone decides, as without a profile.
    expect(at({ id: '2879', code: 'MAN' }, [2022, 2023])).toBe(true)
    expect(outsideContext(seasons, 2022, true, 'G', null).rankedTeam('MAN')).toBe(true)
    // The profile's team under another code (a trade): the row's code decides.
    expect(at({ id: '999', code: 'OTH' })).toBe(true)
  })

  it('marks a line the pool would rank as not ranked, with nothing said, where no reason holds (D2)', () => {
    const [v] = markOutside(views(), pooled(row('far', { reb: false })), 'far', 'F', null)
    expect(v.lines.map((l) => l.missing)).toEqual([
      null,
      null,
      null,
      'No plus-minus here.',
      null,
      null,
      null
    ])
    expect(v.lines.map((l) => !!l.noRank)).toEqual([true, false, false, false, true, true, false])
    // Only the line under its own sample shows the empty track.
    expect(v.lines.map((l) => belowSample(l))).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false
    ])
  })
})
