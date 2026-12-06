// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { readAnswerAhead } from '@/lib/stats/answer'
import { noteBuilt, peekKept, readKept } from '@/lib/stats/kept'
import type { StatsQuery, StatsResult } from '@shared/stats/types'

vi.mock('@/lib/api', () => ({ api: { stats: { query: vi.fn() } } }))

const blocks = {
  entity: 'player',
  metrics: ['blk'],
  sort: { metric: 'blk' }
} as unknown as StatsQuery
const key = (q: StatsQuery): string => `q|${JSON.stringify(q)}`
const five = { rows: [{ id: '1' }], total: 1 } as unknown as StatsResult

beforeEach(() => {
  noteBuilt('nba', 'b1')
  vi.mocked(api.stats.query).mockResolvedValue(five)
})
afterEach(() => vi.clearAllMocks())

describe('the highlighted question’s answer, read ahead (T1910)', () => {
  it('is read once, under the board’s own key, so asking it finds the five kept', async () => {
    expect(readAnswerAhead('nba', 'b1', blocks)).toBe(true)
    // Asked again while under way, and once kept: nothing more is sent.
    expect(readAnswerAhead('nba', 'b1', blocks)).toBe(false)
    await vi.waitFor(() => expect(peekKept('nba', 'b1', key(blocks))).toEqual(five))
    expect(readAnswerAhead('nba', 'b1', blocks)).toBe(false)
    expect(api.stats.query).toHaveBeenCalledTimes(1)
  })

  it('never goes before a read the screen asked for', async () => {
    let finish: (r: StatsResult) => void = () => undefined
    const screen = readKept(
      'nba',
      'b1',
      'q|screen',
      () => new Promise<StatsResult>((r) => (finish = r))
    )
    const other = { ...blocks, metrics: ['stl'] } as unknown as StatsQuery
    expect(readAnswerAhead('nba', 'b1', other)).toBe(false)
    finish(five)
    await screen
    expect(readAnswerAhead('nba', 'b1', other)).toBe(true)
  })

  it('sends nothing before the league’s data is read', () => {
    expect(readAnswerAhead('nba', null, blocks)).toBe(false)
    expect(api.stats.query).not.toHaveBeenCalled()
  })
})
