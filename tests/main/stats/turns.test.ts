import { describe, expect, it } from 'vitest'
import { createTurns, HEAVY_LEAGUES } from '@main/stats/turns'
import type { LeagueId } from '@shared/leagues'

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

/** Takes a turn for each league, recording who got one and when. */
function asking(turns: ReturnType<typeof createTurns>, leagues: LeagueId[]): string[] {
  const got: string[] = []
  for (const league of leagues) {
    void turns.take(league).then((granted) => got.push(`${league} ${granted ? 'in' : 'gave up'}`))
  }
  return got
}

describe('the turns at a heavy step', () => {
  it('starts at two leagues at once', () => {
    expect(HEAVY_LEAGUES).toBe(2)
  })

  it('never lets more leagues hold a turn than the limit, and the rest wait', async () => {
    const turns = createTurns(2)
    const got = asking(turns, ['nba', 'wnba', 'ncaam', 'ncaaw'])
    await flush()
    expect(turns.holding()).toEqual(['nba', 'wnba'])
    expect(got).toEqual(['nba in', 'wnba in'])
    expect(turns.waitingFor('ncaam')).toEqual(['nba', 'wnba'])
    expect(turns.waitingFor('nba')).toBeNull()
    turns.give('wnba')
    await flush()
    expect(turns.holding()).toEqual(['nba', 'ncaam'])
    expect(turns.waitingFor('ncaaw')).toEqual(['nba', 'ncaam'])
  })

  it('stays within the limit whatever the order of asks and gives', async () => {
    const all: LeagueId[] = ['nba', 'wnba', 'ncaam', 'ncaaw']
    for (const limit of [1, 2, 3]) {
      const turns = createTurns(limit)
      // A fixed sequence standing for leagues finishing in any order: take, give, take again.
      let seed = 7 * limit
      const next = (): number => (seed = (seed * 48271) % 2147483647)
      for (let i = 0; i < 400; i++) {
        const league = all[next() % all.length]
        if (next() % 3 === 0) turns.give(league)
        else void turns.take(league)
        await flush()
        expect(turns.holding().length).toBeLessThanOrEqual(limit)
        // A league waits only while every turn is held.
        const waiting = all.filter((l) => turns.waitingFor(l))
        if (waiting.length > 0) expect(turns.holding().length).toBe(limit)
      }
    }
  })

  it('gives the next turn to the first waiting league in the listed order', async () => {
    const turns = createTurns(1)
    const got = asking(turns, ['ncaaw', 'ncaam', 'wnba', 'nba'])
    await flush()
    expect(got).toEqual(['ncaaw in'])
    turns.give('ncaaw')
    await flush()
    turns.give('nba')
    await flush()
    turns.give('wnba')
    await flush()
    expect(got).toEqual(['ncaaw in', 'nba in', 'wnba in', 'ncaam in'])
  })

  it('answers a league that holds a turn at once, and lets one waiting give up', async () => {
    const turns = createTurns(1)
    expect(await turns.take('nba')).toBe(true)
    expect(await turns.take('nba')).toBe(true)
    expect(turns.holding()).toEqual(['nba'])
    const got = asking(turns, ['wnba'])
    await flush()
    // A pause while it waits: out of the queue, its wait answered "gave up".
    turns.give('wnba')
    await flush()
    expect(got).toEqual(['wnba gave up'])
    expect(turns.waitingFor('wnba')).toBeNull()
    // Giving what it does not hold changes nothing.
    turns.give('ncaam')
    expect(turns.holding()).toEqual(['nba'])
    turns.give('nba')
    expect(turns.holding()).toEqual([])
  })

  it('lets a worker leave the queue without giving back a turn its league holds', async () => {
    const turns = createTurns(1)
    expect(await turns.take('nba')).toBe(true)
    const got = asking(turns, ['wnba'])
    await flush()
    // The NBA's worker is done: its turn stays until the league control gives it back.
    turns.leave('nba')
    await flush()
    expect(turns.holding()).toEqual(['nba'])
    expect(got).toEqual([])
    // The WNBA's worker gives up waiting: out of the queue.
    turns.leave('wnba')
    await flush()
    expect(got).toEqual(['wnba gave up'])
    expect(turns.waitingFor('wnba')).toBeNull()
  })

  it('refuses a limit below one', () => {
    expect(() => createTurns(0)).toThrow('a turn limit of 0')
  })
})
