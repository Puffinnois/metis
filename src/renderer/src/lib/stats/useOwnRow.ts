import { useMemo } from 'react'
import type { StatsQuery, StatsResult } from '@shared/stats/types'
import { outsideFetch, withOwnRow } from './player'
import { useStatsQuery } from './useStats'

export interface OwnRowState {
  /** The pool, with the player's own row added when the cut left them out; null while reading. */
  result: StatsResult | null
  /** The player is outside the pool and their row is their own read's, unranked. */
  outside: boolean
  error: string | null
}

/**
 * A page's pool read, made whole for its player: when the pool came back full without them (a college
 * season, cut at 1,000 by minutes), their own figures are read alone (`ownQuery`) and added. Asked
 * only then, so a player in the pool costs nothing more. Until their own read answers the result
 * stays null, as the pool's does while it loads: the page never shows the pool's dashes first and
 * their figures after.
 */
export function useOwnRow(
  pool: StatsResult | null,
  /** The player's own read; null where it is never wanted (no position to be ranked in). */
  ownQuery: StatsQuery | null,
  player: string,
  version: string | null
): OwnRowState {
  const outside = pool !== null && ownQuery !== null && outsideFetch(pool, player)
  const own = useStatsQuery(outside ? ownQuery : null, version, { keepLast: false })
  const result = useMemo(() => {
    if (pool === null) return null
    if (!outside) return pool
    return own.result ? withOwnRow(pool, own.result, player) : null
  }, [pool, outside, own.result, player])
  return {
    result: result ?? (outside && own.error ? pool : null),
    outside: outside && result !== null && result !== pool,
    error: outside ? own.error : null
  }
}
