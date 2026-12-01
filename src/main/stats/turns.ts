import { LEAGUES, type LeagueId } from '@shared/leagues'

/**
 * How many leagues may run a heavy step at once: the game tables, the published tables, the plays and
 * the models (D22). Each league's step runs on two DuckDB threads in its own worker, near 3 GB at its
 * peak; three at once, at the upgrade's first refresh, took the app to 4.21 and 4.28 GB, past D22's
 * 4 GB. Downloads and file loads are not counted: they still run side by side.
 */
export const HEAVY_LEAGUES = 2

/** The order the leagues are listed in: who goes first among those waiting. */
const ORDER = Object.keys(LEAGUES) as LeagueId[]

/**
 * The turns at the heavy steps, kept in the main process for every league's worker. A league's
 * refresh asks for a turn before its first heavy step due and holds it until the refresh ends, so it
 * is never left half built while another takes its place; a refresh with no heavy step due asks for
 * none. One that cannot have a turn waits, and the first waiting league in the listed order takes the
 * next turn freed. A league holds at most one turn.
 */
export interface Turns {
  /**
   * Resolves true once the league holds a turn (at once when one is free or it holds one already),
   * or false when it gave up waiting (`give`).
   */
  take(league: LeagueId): Promise<boolean>
  /**
   * Gives the league's turn back, or takes it out of the queue if it was waiting. Safe to call when
   * it holds nothing: a refresh that ended, failed or was paused, and a worker that closed, all call it.
   */
  give(league: LeagueId): void
  /**
   * Takes the league out of the queue if it was waiting, its wait answered false; a turn it holds it
   * keeps. What the league's worker does when its refresh gives up or ends: the league control gives a
   * held turn back itself, once the worker has closed and given back what the build used.
   */
  leave(league: LeagueId): void
  /** The leagues holding a turn, while `league` waits for one; null when it is not waiting. */
  waitingFor(league: LeagueId): LeagueId[] | null
  /** The leagues holding a turn, in the order they took it. */
  holding(): LeagueId[]
}

export function createTurns(limit: number = HEAVY_LEAGUES): Turns {
  if (!Number.isInteger(limit) || limit < 1) throw new Error(`a turn limit of ${limit}`)
  const holders: LeagueId[] = []
  const waiting = new Map<LeagueId, (granted: boolean) => void>()

  const grant = (): void => {
    while (holders.length < limit) {
      const next = ORDER.find((l) => waiting.has(l))
      if (!next) return
      const resolve = waiting.get(next)!
      waiting.delete(next)
      holders.push(next)
      resolve(true)
    }
  }

  return {
    take(league) {
      if (holders.includes(league)) return Promise.resolve(true)
      // Asked again while waiting: one answer settles both.
      const already = waiting.get(league)
      return new Promise<boolean>((resolve) => {
        waiting.set(league, (granted) => {
          already?.(granted)
          resolve(granted)
        })
        grant()
      })
    },
    give(league) {
      const at = holders.indexOf(league)
      if (at >= 0) holders.splice(at, 1)
      const wait = waiting.get(league)
      if (wait) {
        waiting.delete(league)
        wait(false)
      }
      grant()
    },
    leave(league) {
      const wait = waiting.get(league)
      if (!wait) return
      waiting.delete(league)
      wait(false)
    },
    waitingFor: (league) => (waiting.has(league) ? [...holders] : null),
    holding: () => [...holders]
  }
}

/** One league's side of the turns, as its worker's client uses them. */
export interface LeagueTurn {
  take(): Promise<boolean>
  /** The worker is done with the turn, or gave up waiting for it. */
  give(): void
}

/** A worker started with no turns (a script, the self-test): every step may run at once. */
export const ANY_TIME: LeagueTurn = { take: () => Promise.resolve(true), give: () => {} }

/**
 * The turn a league's worker sees. Its give only takes it out of the queue: a turn it holds passes to
 * the next league when the league control has closed the worker that built (`leagueControl.ts`),
 * since a worker keeps what its build used (DuckDB's buffers, up to its 1 GB) until it closes.
 */
export const turnOf = (turns: Turns, league: LeagueId): LeagueTurn => ({
  take: () => turns.take(league),
  give: () => turns.leave(league)
})
