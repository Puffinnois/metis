import { describe, expect, it } from 'vitest'
import {
  NO_POSITION,
  NOT_DIVISION_I,
  OUTSIDE_POOL,
  type OutsideContext,
  OVERVIEW_SECTION,
  positionQuery,
  selfQuery
} from '@/lib/stats/player'
import {
  PLAYER_BARS,
  TEAM_BARS,
  peekKey,
  peekLineQuery,
  peekPoolQuery,
  peekScope,
  peekSelfQuery,
  peekPosition,
  peekSummary,
  peekTeamQuery,
  playerBars,
  playerLine,
  playerPeek,
  scopeWords,
  teamPeek
} from '@/lib/stats/peek'
import { OVERVIEW_METRICS, teamPoolQuery, type TeamGame } from '@/lib/stats/team'
import type { StatsScope } from '@/lib/stats/scope'
import { belowSample } from '@/lib/stats/pageTheme'
import type { MetricInfo, StatsResult, StatsRow, StatsSeason } from '@shared/stats/types'
import { catalogueFixture } from '../../../fixtures/catalogue'

const CATALOGUE = catalogueFixture()
const BY_ID = new Map(CATALOGUE.map((m) => [m.id, m]))
const SCOPE: StatsScope = { season: 2025, seasonType: 'regular', range: { kind: 'season' } }

const SEASONS = [
  { season: 2025, types: [{ type: 'regular' }, { type: 'playoffs' }], teams: [] },
  { season: 2024, types: [{ type: 'regular' }], teams: [] }
] as unknown as StatsSeason[]

/** A row per game: its values, qualified or not, with no percentile (the client ranks the NBA's). */
function row(
  id: string,
  position: string | null,
  base: number,
  qualified = true,
  games = 70
): StatsRow {
  const metrics = [...OVERVIEW_SECTION.metrics, 'min']
  return {
    id,
    name: id,
    team: 'DEN',
    position,
    group: {},
    games,
    values: Object.fromEntries(
      metrics.map((m) => [
        m,
        {
          value: m === 'ts_pct' ? 0.5 + base / 100 : base,
          raw: base,
          sample: 100,
          qualified,
          percentile: null,
          rank: null
        }
      ])
    )
  }
}

function result(
  rows: StatsRow[],
  metrics: string[] = [...OVERVIEW_SECTION.metrics, 'min']
): StatsResult {
  return {
    grain: 'season',
    columns: metrics.map((id) => {
      const info = BY_ID.get(id) as MetricInfo
      return {
        id,
        label: info?.label ?? id,
        direction: info?.direction ?? 'higher',
        // As the engine marks them (run.ts): a metric with the league's own minimum qualifies alone.
        ...(info?.qualifyBy !== undefined ? { ownQualifier: true } : {})
      } as StatsResult['columns'][number]
    }),
    rows,
    total: rows.length,
    notes: [],
    ms: 1
  }
}

describe('the card reads what the pages read', () => {
  it('asks the player page’s own queries, so a page read ahead answers its card', () => {
    expect(peekSelfQuery('7', SCOPE)).toEqual(selfQuery('7', SCOPE))
    expect(peekPoolQuery('G', SCOPE)).toEqual(
      positionQuery(OVERVIEW_SECTION.metrics, 'G', SCOPE, 'perGame')
    )
    expect(peekTeamQuery(SCOPE, OVERVIEW_METRICS)).toEqual(
      teamPoolQuery(OVERVIEW_METRICS, SCOPE, 'perGame')
    )
  })

  it('every bar is in the Overview’s rankings, so the one read answers them', () => {
    for (const ids of Object.values(PLAYER_BARS)) {
      for (const id of ids) expect(OVERVIEW_SECTION.metrics).toContain(id)
    }
    for (const id of TEAM_BARS) expect(OVERVIEW_METRICS).toContain(id)
  })

  it('reads the line alone for a player beyond the pool’s fetch, per game', () => {
    const q = peekLineQuery('7', SCOPE, ['pts', 'ts_pct', 'ast_pct'])
    expect(q.scope.players).toEqual(['7'])
    expect(q.transform).toBe('perGame')
    expect(q.metrics).toEqual(['pts', 'reb', 'ast', 'min', 'ts_pct', 'ast_pct'])
  })
})

describe('peekScope', () => {
  it('is the screen’s scope where the name has no season of its own', () => {
    expect(peekScope(SCOPE, {}, SEASONS)).toBe(SCOPE)
  })

  it('reads a box score’s game in its own season and type, whole, even in the screen’s season', () => {
    const range: StatsScope = { ...SCOPE, range: { kind: 'last', n: 10, of: 'appearances' } }
    expect(peekScope(range, { season: 2025, seasonType: 'playoffs' }, SEASONS)).toEqual({
      season: 2025,
      seasonType: 'playoffs',
      range: { kind: 'season' }
    })
    // A type that season does not have falls back as a move of season does.
    expect(peekScope(SCOPE, { season: 2024, seasonType: 'playoffs' }, SEASONS)).toEqual({
      season: 2024,
      seasonType: 'regular',
      range: { kind: 'season' }
    })
  })

  it('moves to the name’s season, keeping the type it has and dropping a date range', () => {
    const playoffs: StatsScope = {
      season: 2025,
      seasonType: 'playoffs',
      range: { kind: 'dates', from: '2025-04-20', to: '2025-05-01' }
    }
    expect(peekScope(playoffs, { season: 2024 }, SEASONS)).toEqual({
      season: 2024,
      seasonType: 'regular',
      range: { kind: 'season' }
    })
  })
})

describe('scopeWords', () => {
  it('says the season alone for the whole regular season, and the type and range otherwise', () => {
    expect(scopeWords(SCOPE, 'player')).toBe('2024-25')
    expect(
      scopeWords(
        { ...SCOPE, seasonType: 'playoffs', range: { kind: 'last', n: 10, of: 'appearances' } },
        'player'
      )
    ).toBe('2024-25 · Playoffs · Last 10 games')
  })

  it('names the type whenever it is not the screen’s, and what the card shows when it fell back', () => {
    const playoffs: StatsScope = { ...SCOPE, seasonType: 'playoffs' }
    // A regular-season box score's card with the screen on the playoffs.
    expect(scopeWords(SCOPE, 'player', playoffs)).toBe('2024-25 · Regular season')
    expect(scopeWords(playoffs, 'player', playoffs)).toBe('2024-25 · Playoffs')
    // A preseason game falls back to the regular season: named, never left unsaid.
    expect(scopeWords(SCOPE, 'player', SCOPE, 'preseason')).toBe('2024-25 · Regular season')
    expect(scopeWords(SCOPE, 'player', SCOPE, 'regular')).toBe('2024-25')
  })
})

describe('playerBars', () => {
  it('follows the position', () => {
    expect(playerBars('G', BY_ID)).toEqual(['pts', 'ts_pct', 'ast_pct'])
    expect(playerBars('F', BY_ID)).toEqual(['pts', 'ts_pct', 'trb_pct'])
    expect(playerBars('C', BY_ID)).toEqual(['trb_pct', 'ts_pct', 'blk'])
    expect(playerBars(null, BY_ID)).toEqual(['pts', 'ts_pct', 'per'])
  })

  it('fills a place the league lacks from the spares, so three always show', () => {
    const without = new Map(BY_ID)
    without.set('ast_pct', {
      ...(BY_ID.get('ast_pct') as MetricInfo),
      unavailable: 'Not published'
    })
    expect(playerBars('G', without)).toEqual(['pts', 'ts_pct', 'per'])
  })
})

describe('playerLine', () => {
  it('gives points, rebounds and assists per game, and the games', () => {
    expect(playerLine(row('7', 'G', 27.94, true, 70), BY_ID)).toBe(
      '27.9 PTS · 27.9 REB · 27.9 AST · 70 G'
    )
  })
})

describe('playerPeek', () => {
  const pool = result([
    row('a', 'G', 30),
    row('b', 'G', 20),
    row('c', 'G', 10),
    row('low', 'G', 25, false, 4)
  ])
  const self = (id: string, position: string | null = 'G'): StatsResult =>
    result([{ ...row(id, position, 0), team: 'DEN' }], ['min'])

  it('holds its room while the reads are out', () => {
    expect(playerPeek({ id: 'a', self: null, pool: null, line: null, byId: BY_ID }).state).toBe(
      'reading'
    )
    const v = playerPeek({ id: 'a', self: self('a'), pool: null, line: null, byId: BY_ID })
    expect(v.state).toBe('reading')
    expect(v.kicker).toBe('DEN · G')
  })

  it('says a player with no games in scope has none, with no bars', () => {
    const v = playerPeek({
      id: 'z',
      self: result([], ['min']),
      pool: null,
      line: null,
      byId: BY_ID
    })
    expect(v).toMatchObject({ state: 'none', line: 'No games in this scope', bars: [] })
  })

  it('ranks a qualified player among their position', () => {
    const v = playerPeek({ id: 'a', self: self('a'), pool, line: null, byId: BY_ID })
    expect(v.state).toBe('shown')
    expect(v.bars.map((b) => b.metric)).toEqual(['pts', 'ts_pct', 'ast_pct'])
    expect(v.bars.map((b) => b.percentile)).toEqual([100, 100, 100])
    expect(v.note).toBe('Percentiles among qualified guards')
    expect(v.line).toBe('30.0 PTS · 30.0 REB · 30.0 AST · 70 G')
  })

  it('shows a player below the sample with their line and sample, and no percentile', () => {
    const v = playerPeek({ id: 'low', self: self('low'), pool, line: null, byId: BY_ID })
    expect(v.state).toBe('shown')
    expect(v.bars.every((b) => b.percentile === null)).toBe(true)
    expect(v.bars.every((b) => b.value !== '—')).toBe(true)
    expect(v.note).toBe('Not ranked: below the qualifying sample, on 4 games')
    expect(v.line).toContain('4 G')
  })

  it('names the one bar under its sample, without games where it does not qualify by them', () => {
    const p = result([row('a', 'G', 30), row('b', 'G', 20), row('c', 'G', 10)])
    p.rows = p.rows.map((r) =>
      r.id === 'a'
        ? { ...r, values: { ...r.values, ts_pct: { ...r.values.ts_pct, qualified: false } } }
        : r
    )
    const v = playerPeek({ id: 'a', self: self('a'), pool: p, line: null, byId: BY_ID })
    expect(v.bars.map((b) => b.percentile)).toEqual([100, null, 100])
    expect(v.note).toBe(
      "Percentiles among qualified guards. TS% not ranked: below the league's minimum for this stat"
    )
  })

  it('names the bars a regular is not ranked on, with their games', () => {
    const p = result([row('a', 'G', 30), row('b', 'G', 20), row('c', 'G', 10)])
    const off = (v: StatsRow['values'][string]): StatsRow['values'][string] => ({
      ...v,
      qualified: false
    })
    p.rows = p.rows.map((r) =>
      r.id === 'a'
        ? { ...r, values: { ...r.values, pts: off(r.values.pts), ts_pct: off(r.values.ts_pct) } }
        : r
    )
    const byId = new Map(BY_ID)
    byId.set('pts', { ...(BY_ID.get('pts') as MetricInfo), qualifyBy: 'games' })
    byId.set('ts_pct', { ...(BY_ID.get('ts_pct') as MetricInfo), qualifyBy: 'games' })
    const v = playerPeek({ id: 'a', self: self('a'), pool: p, line: null, byId })
    expect(v.bars.map((b) => b.percentile)).toEqual([null, null, 100])
    expect(v.note).toBe(
      "Percentiles among qualified guards. PTS and TS% not ranked: below the league's minimum for these stats, on 70 games"
    )
  })

  it('reads a player beyond the pool’s fetch from the line alone, never ranked', () => {
    const line = result([
      {
        ...row('far', 'G', 5, false, 2),
        values: {
          ...row('far', 'G', 5, false, 2).values,
          pts: { value: 5, raw: 5, sample: 2, qualified: false, percentile: 88, rank: 1 }
        }
      }
    ])
    const waiting = playerPeek({ id: 'far', self: self('far'), pool, line: null, byId: BY_ID })
    expect(waiting.state).toBe('reading')
    const v = playerPeek({ id: 'far', self: self('far'), pool, line, byId: BY_ID })
    expect(v.bars.map((b) => b.percentile)).toEqual([null, null, null])
    expect(v.note).toBe('Not ranked: below the qualifying sample, on 2 games')
  })

  // A reason only where the reads establish it (the review of T1913): the fetch only when the pool came
  // back full and the player's season row has a position the engine filtered it on.
  // A college league, where the page reads a missing player alone: their team Division I, the pool
  // read by their position.
  const COLLEGE: OutsideContext = { rankedTeam: () => true, byPosition: true }
  // Cut by the engine: 1,000 rows of 1,838 (`total`, its count before the limit).
  const full = {
    ...result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`, 'G', 30 - i / 100))),
    total: 1838
  }
  // The page says the same words (`OUTSIDE_POOL`), pinned once in outsidePool.test.ts.
  const fetchWords = OUTSIDE_POOL

  it('says the sample, not the cut, on the bars the minutes qualifier keeps out, as the page does', () => {
    // Every bar's own flag holds but the minutes do not: only points, qualifying alone, would rank.
    const r = row('far', 'G', 5, true, 60)
    r.values.min = { ...r.values.min, qualified: false }
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool: full,
      line: result([r]),
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.bars.map((b) => b.missing)).toEqual([fetchWords, null, null])
    expect(v.note).toBe("TS% and AST% not ranked: below the league's minimum for these stats")
  })

  it('gives no cause for a pool of exactly 1,000 that was not cut', () => {
    const exactly = result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`, 'G', 30 - i / 100)))
    const line = result([row('far', 'G', 5, true, 60)])
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool: exactly,
      line,
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.note).toBe('Not ranked')
  })

  it('says the fetch on every bar of a qualified player missing from a full pool, the note silent', () => {
    // The all-would-rank card: each bar carries the reason, said once under them by the group line.
    const line = result([row('far', 'G', 5, true, 60)])
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool: full,
      line,
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.bars.map((b) => b.percentile)).toEqual([null, null, null])
    expect(v.bars.map((b) => b.missing)).toEqual([fetchWords, fetchWords, fetchWords])
    expect(v.note).toBeNull()
  })

  // The real catalogue: points carry the league's games minimum (qualifyBy 'games', D33), so they
  // rank on their own flag alone; TS% and the rates need the minutes qualifier too.
  it('the fixture gives points its own qualifier, as the catalogue does', () => {
    expect(BY_ID.get('pts')?.qualifyBy).toBe('games')
    expect(result([]).columns.find((c) => c.id === 'pts')?.ownQualifier).toBe(true)
    expect(result([]).columns.find((c) => c.id === 'ts_pct')?.ownQualifier).toBeUndefined()
  })

  /** A forward outside the cut pool, under the minutes qualifier: points still qualify alone. */
  const forward = (pointsQualified: boolean): StatsRow => {
    const r = row('far', 'F', 5, true, 20)
    r.values.min = { ...r.values.min, qualified: false }
    r.values.pts = { ...r.values.pts, qualified: pointsQualified }
    return r
  }
  const fwdFull = {
    ...result(Array.from({ length: 1000 }, (_, i) => row(`p${i}`, 'F', 30 - i / 100))),
    total: 1886
  }
  const fwdPeek = (r: StatsRow): ReturnType<typeof playerPeek> =>
    playerPeek({
      id: 'far',
      self: self('far', 'F'),
      pool: fwdFull,
      line: result([r]),
      byId: BY_ID,
      outside: COLLEGE
    })

  it('decides per bar: the bar the pool would rank says the fetch, the others are under their sample', () => {
    // The mixed card (Claudia's and Andre's shape): points would rank, TS% and TRB% would not.
    const v = fwdPeek(forward(true))
    expect(v.bars.map((b) => b.metric)).toEqual(['pts', 'ts_pct', 'trb_pct'])
    expect(v.bars.map((b) => b.missing)).toEqual([fetchWords, null, null])
    expect(v.bars.every((b) => b.value !== '—' && b.percentile === null)).toBe(true)
    expect(v.note).toBe("TS% and TRB% not ranked: below the league's minimum for these stats")
  })

  it('says the sample alone when no bar would rank, never the fetch', () => {
    // The none-would-rank card: points under their own minimum too.
    const v = fwdPeek(forward(false))
    expect(v.bars.map((b) => b.missing)).toEqual([null, null, null])
    expect(v.note).toBe('Not ranked: below the qualifying sample, on 20 games')
  })

  it('says the sample alone when every valued bar is under it, beside a bar missing for its coverage', () => {
    // A bar with no value and a reason from the read is no bar that would rank.
    const r = forward(false)
    r.values.trb_pct = { ...r.values.trb_pct, value: null }
    const from = result([r])
    from.columns = from.columns.map((c) =>
      c.id === 'trb_pct' ? { ...c, reason: 'Recorded from 2023-24.' } : c
    )
    const v = playerPeek({
      id: 'far',
      self: self('far', 'F'),
      pool: fwdFull,
      line: from,
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.bars.map((b) => b.missing)).toEqual([null, null, 'Recorded from 2023-24.'])
    expect(v.note).toBe('Not ranked: below the qualifying sample, on 20 games')
  })

  it('says nothing of a rank when no bar holds a value', () => {
    // The no-value card: dashes, no reason, no note.
    const r = forward(true)
    for (const m of ['pts', 'ts_pct', 'trb_pct']) r.values[m] = { ...r.values[m], value: null }
    const v = fwdPeek(r)
    expect(v.bars.every((b) => b.value === '—')).toBe(true)
    expect(v.bars.some((b) => b.missing === fetchWords)).toBe(false)
    expect(v.note).toBeNull()
  })

  it('says no position on record for a qualified player whose row has none, the pool cut or not', () => {
    const line = result([row('far', null, 5, true, 60)])
    for (const p of [full, pool]) {
      const v = playerPeek({
        id: 'far',
        self: self('far', null),
        pool: p,
        line,
        byId: BY_ID,
        outside: COLLEGE,
        infoPosition: 'G'
      })
      expect(v.bars.map((b) => b.missing)).toEqual([NO_POSITION, NO_POSITION, NO_POSITION])
      expect(v.note).toBeNull()
    }
  })

  it('gives no cause for a qualified player missing from a pool that is not full', () => {
    const line = result([row('far', 'G', 5, true, 60)])
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool,
      line,
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.note).toBe('Not ranked')
  })

  it('says the Division I reason for a team outside it, in a pool cut or not, on the bars that would rank', () => {
    // No read of the rankings holds them (D40): neither the cut nor the position is the cause.
    const outsideD1: OutsideContext = { rankedTeam: (t) => t !== 'DEN', byPosition: true }
    for (const p of [full, pool])
      for (const r of [row('far', 'G', 5, true, 2), row('far', null, 5, true, 2)]) {
        const v = playerPeek({
          id: 'far',
          self: self('far', r.position),
          pool: p,
          line: result([r]),
          byId: BY_ID,
          infoPosition: 'G',
          outside: outsideD1
        })
        expect(v.bars.map((b) => b.missing)).toEqual([
          NOT_DIVISION_I,
          NOT_DIVISION_I,
          NOT_DIVISION_I
        ])
        expect(v.note).toBeNull()
      }
  })

  it('gives no reason and no empty track where nothing read establishes the division', () => {
    const unknown: OutsideContext = { rankedTeam: () => null, byPosition: true }
    const r = row('far', 'G', 5, true, 2)
    r.values.ts_pct = { ...r.values.ts_pct, qualified: false }
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool: full,
      line: result([r]),
      byId: BY_ID,
      outside: unknown
    })
    expect(v.bars.map((b) => b.missing)).toEqual([null, null, null])
    // Only the bar under its sample is one: the others would rank, with nothing said why not.
    expect(v.bars.map((b) => !!b.noRank)).toEqual([true, false, true])
    expect(v.bars.map((b) => belowSample(b))).toEqual([false, true, false])
    expect(v.note).toBe("Not ranked. TS% not ranked: below the league's minimum for this stat")
  })

  it('marks a qualified bar as not ranked, never under its sample, in a pool that was not cut', () => {
    // A positioned Division I row missing from an uncut pool (a narrow date range): no cause established.
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool,
      line: result([row('far', 'G', 5, true, 60)]),
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.bars.map((b) => b.missing)).toEqual([null, null, null])
    expect(v.bars.every((b) => b.noRank && !belowSample(b))).toBe(true)
    expect(v.note).toBe('Not ranked')
  })

  it('says the cut, not the position, for a row with none when the pool was read by no position', () => {
    const v = playerPeek({
      id: 'far',
      self: self('far', null),
      pool: full,
      line: result([row('far', null, 5, true, 60)]),
      byId: BY_ID,
      outside: { rankedTeam: () => true, byPosition: false }
    })
    expect(v.bars.every((b) => b.missing === fetchWords)).toBe(true)
  })

  it('keeps the NBA’s and WNBA’s words for a row with no position, as before the colleges’ reads', () => {
    // No `outside`: the league's pool holds every player; the card says what it said on main.
    const line = result([row('far', null, 5, true, 60)])
    const v = playerPeek({
      id: 'far',
      self: self('far', null),
      pool,
      line,
      byId: BY_ID,
      infoPosition: 'G'
    })
    expect(v.bars.map((b) => b.missing)).toEqual([null, null, null])
    expect(v.bars.some((b) => b.noRank)).toBe(false)
    expect(v.note).toBe('Not ranked')
    const under = playerPeek({
      id: 'far',
      self: self('far', null),
      pool,
      line: result([row('far', null, 5, false, 3)]),
      byId: BY_ID,
      infoPosition: 'G'
    })
    expect(under.note).toBe('Not ranked: below the qualifying sample, on 3 games')
  })

  it('says below the sample from the player’s own flags, even in a full pool', () => {
    const line = result([row('far', 'G', 5, false, 3)])
    const v = playerPeek({
      id: 'far',
      self: self('far'),
      pool: full,
      line,
      byId: BY_ID,
      outside: COLLEGE
    })
    expect(v.note).toBe('Not ranked: below the qualifying sample, on 3 games')
  })

  it('says why a figure is missing outside its seasons', () => {
    const p = result([row('a', 'G', 30), row('b', 'G', 20)])
    p.columns = p.columns.map((c) =>
      c.id === 'ast_pct' ? { ...c, reason: 'Recorded from 1996-97' } : c
    )
    p.rows = p.rows.map((r) => ({
      ...r,
      values: { ...r.values, ast_pct: { ...r.values.ast_pct, value: null } }
    }))
    const v = playerPeek({ id: 'a', self: self('a'), pool: p, line: null, byId: BY_ID })
    const ast = v.bars.find((b) => b.metric === 'ast_pct')
    expect(ast).toMatchObject({ value: '—', percentile: null, missing: 'Recorded from 1996-97' })
  })

  it('says a failed read', () => {
    expect(
      playerPeek({ id: 'a', self: null, pool: null, line: null, byId: BY_ID, error: 'Gone' })
    ).toMatchObject({ state: 'failed', line: 'Gone' })
  })
})

describe('teamPeek', () => {
  const g = (pf: number, pa: number): TeamGame =>
    ({
      id: `${pf}`,
      date: '2025-01-01',
      type: 'regular',
      home: true,
      opponent: {},
      played: true,
      pointsFor: pf,
      pointsAgainst: pa,
      result: pf > pa ? 'W' : 'L',
      overtimes: 0
    }) as unknown as TeamGame
  const pool = (): StatsResult => {
    const t = (id: string, o: number): StatsRow => ({
      id,
      name: id,
      team: id,
      position: null,
      group: {},
      games: 2,
      values: Object.fromEntries(
        OVERVIEW_METRICS.map((m) => [
          m,
          { value: o, raw: o, sample: 2, qualified: true, percentile: o, rank: 1 }
        ])
      )
    })
    return result([t('1', 90), t('2', 10)], OVERVIEW_METRICS)
  }

  it('gives the record and points from the final scores, and the margin with its tone', () => {
    const v = teamPeek({ id: '1', games: [g(110, 100), g(95, 101)], pool: pool(), byId: BY_ID })
    expect(v.state).toBe('shown')
    expect(v.line).toBe('1-1 · 102.5 scored · 100.5 allowed')
    expect(v.margin).toEqual({ text: '+2.0 margin', tone: 'good' })
    expect(v.bars.map((b) => b.metric)).toEqual([...TEAM_BARS])
    expect(v.note).toBe('Possessions are estimated. Percentiles among 2 teams')
  })

  it('keeps the record of a team the league does not rank, with no bars and the reason', () => {
    const v = teamPeek({ id: 'x', games: [g(60, 90)], pool: pool(), byId: BY_ID })
    expect(v).toMatchObject({ state: 'shown', line: '0-1 · 60.0 scored · 90.0 allowed', bars: [] })
    expect(v.note).toBe('Not ranked: not among the 2 teams the league ranks')
  })

  it('says a team with no game in scope has none, never "0-0"', () => {
    const v = teamPeek({ id: '1', games: [], pool: null, byId: BY_ID })
    expect(v).toMatchObject({ state: 'none', line: 'No games in this scope', bars: [] })
  })
})

describe('the position the card ranks among', () => {
  it('falls back to the player’s own, as the page does, so the card asks the page’s query', () => {
    expect(peekPosition(null, 'G')).toBe('G')
    expect(peekPosition('F', 'G')).toBe('F')
    expect(peekPoolQuery(peekPosition(null, 'G'), SCOPE)).toEqual(
      positionQuery(OVERVIEW_SECTION.metrics, 'G', SCOPE, 'perGame')
    )
    const p = result([row('a', null, 30), row('b', 'G', 20)])
    const s = result([row('a', null, 30)])
    const v = playerPeek({ id: 'a', self: s, pool: p, line: null, byId: BY_ID, infoPosition: 'G' })
    expect(v.bars.map((b) => b.metric)).toEqual(['pts', 'ts_pct', 'ast_pct'])
  })
})

describe('peekSummary', () => {
  it('reads the same facts as the card', () => {
    const v = teamPeek({ id: '1', games: [], pool: null, byId: BY_ID })
    expect(peekSummary('Denver Nuggets', '2024-25', v)).toBe(
      'Denver Nuggets. 2024-25. No games in this scope'
    )
  })
})

describe('peekKey', () => {
  it('opens on Space alone and closes on Escape', () => {
    expect(peekKey({ key: ' ' })).toBe('toggle')
    expect(peekKey({ key: ' ', ctrlKey: true })).toBe(null)
    expect(peekKey({ key: 'Escape' })).toBe('close')
  })

  it('never opens from J, K or the arrows', () => {
    for (const key of ['j', 'k', 'ArrowDown', 'ArrowUp', 'PageDown'])
      expect(peekKey({ key })).toBe('move')
    expect(peekKey({ key: 'Enter' })).toBe(null)
  })
})
