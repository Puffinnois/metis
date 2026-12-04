// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { noteBuilt, peekKept, readKept } from '@/lib/stats/kept'
import { OVERVIEW_SECTION, positionQuery, railQuery, selfQuery } from '@/lib/stats/player'
import { AHEAD_WAIT_MS, readAhead, type AheadContext } from '@/lib/stats/readAhead'
import type { StatsScope } from '@/lib/stats/scope'
import type { StatsQuery, StatsResult } from '@shared/stats/types'

vi.mock('@/lib/api', () => ({
  api: {
    stats: {
      query: vi.fn(),
      player: vi.fn(),
      games: vi.fn(),
      standings: vi.fn(),
      game: vi.fn(),
      gameMatchups: vi.fn()
    }
  }
}))

const scope: StatsScope = { season: 2026, seasonType: 'regular', range: { kind: 'season' } }
const ctx: AheadContext = {
  league: 'nba',
  version: 'b1',
  scope,
  playerMode: 'perGame',
  teamMode: 'perGame',
  byId: new Map()
}
const luka = { kind: 'player' as const, id: '3945274', league: 'nba' as const }
const answer = (rows: object[]): StatsResult =>
  ({ rows, total: rows.length }) as unknown as StatsResult
const key = (q: StatsQuery): string => `q|${JSON.stringify(q)}`

beforeEach(() => {
  noteBuilt('nba', 'b1')
  vi.mocked(api.stats.player).mockResolvedValue({ position: 'G' } as never)
  vi.mocked(api.stats.query).mockImplementation(async (_l, q) =>
    answer(q.scope.players ? [{ id: luka.id, position: 'G' }] : [])
  )
})
afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
})

describe('a page read ahead on a rest (T1909)', () => {
  it('reads what the player page asks first, under the page’s own keys, once', async () => {
    expect(await readAhead(luka, ctx, () => true)).toBe(4)
    expect(peekKept('nba', 'b1', `playerInfo|b1|${luka.id}`)).toEqual({ position: 'G' })
    expect(peekKept('nba', 'b1', key(selfQuery(luka.id, scope)))).toBeDefined()
    expect(
      peekKept('nba', 'b1', key(positionQuery(OVERVIEW_SECTION.metrics, 'G', scope, 'perGame')))
    ).toBeDefined()
    expect(
      peekKept('nba', 'b1', key(railQuery('ALL', null, 'pts', scope, 'perGame', new Map())))
    ).toBeDefined()
    // Read again: everything is kept, nothing is sent.
    expect(await readAhead(luka, ctx, () => true)).toBe(0)
    expect(api.stats.query).toHaveBeenCalledTimes(3)
  })

  it('reads a team’s and a game’s first reads, and no ratings for a team with no game played', async () => {
    const played = {
      id: 'g0',
      date: '2025-10-22',
      type: 'regular',
      played: true,
      home: { id: '13', score: 110 },
      away: { id: '2', score: 100 }
    }
    vi.mocked(api.stats.games).mockResolvedValue([played] as never)
    vi.mocked(api.stats.standings).mockResolvedValue([])
    vi.mocked(api.stats.game).mockResolvedValue(null)
    vi.mocked(api.stats.gameMatchups).mockResolvedValue({} as never)
    expect(await readAhead({ kind: 'team', id: '13', league: 'nba' }, ctx, () => true)).toBe(3)
    expect(peekKept('nba', 'b1', 'seasonGames|b1|2026')).toEqual([played])
    // The page reads its ratings only once the team has played in scope: nor does the read-ahead.
    vi.mocked(api.stats.query).mockClear()
    expect(await readAhead({ kind: 'team', id: '30', league: 'nba' }, ctx, () => true)).toBe(0)
    expect(api.stats.query).not.toHaveBeenCalled()
    expect(await readAhead({ kind: 'game', id: 'g1', league: 'nba' }, ctx, () => true)).toBe(2)
    expect(api.stats.game).toHaveBeenCalledWith('nba', 'g1')
  })

  it('waits while a read the screen asked for is under way, and gives up past its wait', async () => {
    vi.useFakeTimers()
    let done: (v: number) => void = () => undefined
    const screens = readKept('nba', 'b1', 'screen', () => new Promise<number>((r) => (done = r)))
    const ahead = readAhead(luka, ctx, () => true)
    await vi.advanceTimersByTimeAsync(AHEAD_WAIT_MS / 2)
    expect(api.stats.player).not.toHaveBeenCalled()
    done(1)
    await screens
    await vi.advanceTimersByTimeAsync(50)
    expect(api.stats.player).toHaveBeenCalledTimes(1)
    await vi.runAllTimersAsync()
    await ahead
    // A screen that stays busy: the read-ahead gives up rather than wait behind it.
    vi.clearAllMocks()
    noteBuilt('nba', 'b2')
    void readKept('nba', 'b2', 'busy', () => new Promise<number>(() => undefined))
    const late = readAhead(luka, { ...ctx, version: 'b2' }, () => true)
    await vi.advanceTimersByTimeAsync(AHEAD_WAIT_MS * 5)
    expect(await late).toBe(0)
    expect(api.stats.player).not.toHaveBeenCalled()
  })

  it('stops at its next step once ended, and reads nothing for another league', async () => {
    let alive = true
    vi.mocked(api.stats.player).mockImplementation(async () => {
      alive = false
      return { position: 'G' } as never
    })
    expect(await readAhead(luka, ctx, () => alive)).toBe(1)
    expect(api.stats.query).not.toHaveBeenCalled()
    expect(await readAhead({ ...luka, league: 'wnba' }, ctx, () => true)).toBe(0)
    expect(await readAhead(luka, { ...ctx, version: null }, () => true)).toBe(0)
  })
})
