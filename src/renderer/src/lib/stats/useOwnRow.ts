import { useMemo } from 'react'
import type { StatsQuery, StatsResult } from '@shared/stats/types'
import { outsideReason, withOwnRow, type OutsideContext } from './player'
import { useStatsQuery } from './useStats'

export interface OwnRowState {
  /**
   * The pool, with the player's own row added when it answered without them; null while reading, and
   * when their own read failed (`error` says why, as a failed pool read does).
   */
  result: StatsResult | null
  /** The player is missing from the pool and their row is their own read's, unranked. */
  outside: boolean
  /**
   * Why (`outsideReason`): `OUTSIDE_POOL`, `NO_POSITION` or `NOT_DIVISION_I`. Null inside the pool,
   * and outside it where nothing establishes why: their figures are then shown with nothing said.
   */
  reason: string | null
  /**
   * Their own read answered with no row for them: the page says they played no games in the scope,
   * as it does for a player with no row, and ranks nothing.
   */
  empty: boolean
  error: string | null
}

/**
 * A page's pool read, made whole for its player: when the pool answered without them, their own
 * figures are read alone (`ownQuery`) and added, unranked, whatever the cause: a pool cut by its
 * limit, read by a position their season row lacks, read over Division I teams alone (D40), or a
 * cause no read establishes. A player in the pool costs nothing more. Until their own read answers
 * the result stays null, as the pool's does while it loads: the page never shows the pool's dashes
 * first and their figures after. A failed own read is an error, never the pool's dashes.
 */
export function useOwnRow(
  pool: StatsResult | null,
  /** The player's own read; null where it is never wanted (a league whose pool holds every player). */
  ownQuery: StatsQuery | null,
  player: string,
  version: string | null,
  /** What decides the reason, from what the page already holds (`outsideContext`). */
  ctx: OutsideContext
): OwnRowState {
  const outside = pool !== null && ownQuery !== null && !pool.rows.some((r) => r.id === player)
  const own = useStatsQuery(outside ? ownQuery : null, version, { keepLast: false })
  const ownRow = own.result?.rows.find((r) => r.id === player)
  const empty = outside && own.result !== null && !ownRow
  const reason = outside && pool !== null ? outsideReason(pool, ownRow, ctx) : null
  const result = useMemo(() => {
    if (pool === null) return null
    if (!outside) return pool
    if (!own.result) return null
    return withOwnRow(pool, own.result, player)
  }, [pool, outside, own.result, player])
  return {
    result,
    outside: outside && result !== null && !!ownRow,
    reason: result !== null ? reason : null,
    empty,
    error: outside ? own.error : null
  }
}
