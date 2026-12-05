import { useMemo } from 'react'
import type { StatsQuery, StatsResult } from '@shared/stats/types'
import { outsideReason, withOwnRow } from './player'
import { useStatsQuery } from './useStats'

export interface OwnRowState {
  /**
   * The pool, with the player's own row added when the cut left them out; null while reading, and
   * when their own read failed (`error` says why, as a failed pool read does).
   */
  result: StatsResult | null
  /** The player is outside the pool and their row is their own read's, unranked. */
  outside: boolean
  /** Why: `OUTSIDE_POOL` (the pool was cut) or `NO_POSITION` (their row has none); null inside it. */
  reason: string | null
  /**
   * Their own read answered with no row for them: the page says they played no games in the scope,
   * as it does for a player with no row, and ranks nothing.
   */
  empty: boolean
  error: string | null
}

/**
 * A page's pool read, made whole for its player: when the pool was cut without them (a college
 * season, 1,000 by minutes), their own figures are read alone (`ownQuery`) and added. Asked only
 * then, so a player in the pool costs nothing more. Until their own read answers the result stays
 * null, as the pool's does while it loads: the page never shows the pool's dashes first and their
 * figures after. A failed own read is an error, never the pool's dashes with no reason.
 */
export function useOwnRow(
  pool: StatsResult | null,
  /** The player's own read; null where it is never wanted (no position to be ranked in). */
  ownQuery: StatsQuery | null,
  player: string,
  version: string | null
): OwnRowState {
  // Asked whenever the pool answered without them: cut by its limit, or read by a position their
  // season row does not have. Their own row then says which (`outsideReason`).
  const outside = pool !== null && ownQuery !== null && !pool.rows.some((r) => r.id === player)
  const own = useStatsQuery(outside ? ownQuery : null, version, { keepLast: false })
  const ownRow = own.result?.rows.find((r) => r.id === player)
  const empty = outside && own.result !== null && !ownRow
  const reason = outside && pool !== null ? outsideReason(pool, ownRow) : null
  const result = useMemo(() => {
    if (pool === null) return null
    if (!outside) return pool
    if (!own.result) return null
    // A positioned row missing from a pool that was not cut: nothing to say for them, as before.
    return reason === null ? pool : withOwnRow(pool, own.result, player)
  }, [pool, outside, own.result, player, reason])
  return {
    result,
    outside: outside && result !== null && reason !== null,
    reason: result !== null ? reason : null,
    empty,
    error: outside ? own.error : null
  }
}
