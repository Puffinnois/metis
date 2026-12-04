import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { onLinkRest, type LinkTarget } from '@/lib/linkRest'
import { peekKept, pendingKept, readKept, screenReadsUnderWay } from '@/lib/stats/kept'
import { OVERVIEW_SECTION, positionQuery, railQuery, selfQuery } from '@/lib/stats/player'
import { OVERVIEW_METRICS, gamesInScope, teamGames, teamPoolQuery } from '@/lib/stats/team'
import { LEAGUES, type LeagueId } from '@shared/leagues'
import type { BoardMode, MetricInfo, StatsGame, StatsQuery, StatsResult } from '@shared/stats/types'
import type { StatsScope } from '@/lib/stats/scope'

/**
 * A page read ahead when the pointer rests on its link (D58, T1909): the first reads the page makes,
 * started before it is opened, so the page opened then finds them kept (kept.ts) or under way.
 *
 * The rules:
 * - It never queues behind or slows a read the screen asked for: each step starts only while no such
 *   read is under way, and it gives up on a step it has waited `AHEAD_WAIT_MS` for.
 * - It never runs while any league's refresh is busy. Each league's heavy steps run in its own worker,
 *   on two DuckDB threads and up to 3 GB (turns.ts), so another league's refresh competes with this
 *   league's reads for the same cores and memory; the screen's own reads are what may wait, not these.
 * - One page at a time: a new rest, leaving the link, or another league ends the page under way at
 *   its next step (a read already sent finishes and is kept).
 * - Bounded: at most `AHEAD_READS` reads a page, kept in the screens' one store and dropped by its
 *   rules (400 answers, about 64 MB, a rebuild); it adds no store of its own.
 * - Through the worker like every read (rule 3): it asks what the page itself would ask, with the
 *   same keys, so the page joins a read still under way rather than asking again.
 */

export const AHEAD_WAIT_MS = 1500
export const AHEAD_READS = 4
const POLL_MS = 25

/** What the pages are opened with, as the app has it when the rest happens. */
export interface AheadContext {
  league: LeagueId
  version: string | null
  scope: StatsScope
  /** The player page's per-game or totals, as last left. */
  playerMode: BoardMode
  /** The team page's, as last left. */
  teamMode: BoardMode
  byId: ReadonlyMap<string, MetricInfo>
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * Reads ahead the page `target` opens, in `ctx`, while `alive()` holds. Resolves with how many reads
 * it sent (kept ones and those joined count as none); never rejects.
 */
export async function readAhead(
  target: LinkTarget,
  ctx: AheadContext,
  alive: () => boolean
): Promise<number> {
  const { league, version, scope } = ctx
  if (version === null || target.league !== league) return 0
  let sent = 0
  /** One step: waits for the screen's reads to end, then reads `key` unless it is kept. */
  const step = async <T>(key: string, read: () => Promise<T>): Promise<T | null> => {
    // Kept, or already asked: nothing to send.
    const kept = peekKept<T>(league, version, key)
    if (kept !== undefined) return kept
    if (pendingKept(league, version, key)) {
      return readKept(league, version, key, read, { ahead: true }).catch(() => null)
    }
    if (sent >= AHEAD_READS) return null
    for (let waited = 0; screenReadsUnderWay() > 0; waited += POLL_MS) {
      if (waited >= AHEAD_WAIT_MS || !alive()) return null
      await sleep(POLL_MS)
    }
    if (!alive()) return null
    sent++
    try {
      return await readKept(league, version, key, read, { ahead: true })
    } catch {
      return null
    }
  }
  const query = (q: StatsQuery): Promise<StatsResult | null> =>
    step(`q|${JSON.stringify(q)}`, () => api.stats.query(league, q))

  if (target.kind === 'player') {
    const id = target.id
    // The page's own keys (useStats.ts): its header, its row in scope, then its percentiles.
    const info = await step(`playerInfo|${version}|${id}`, () => api.stats.player(league, id))
    const self = await query(selfQuery(id, scope))
    const row = self?.rows.find((r) => r.id === id) ?? null
    if (row) {
      const position = row.position ?? info?.position ?? null
      await query(positionQuery(OVERVIEW_SECTION.metrics, position, scope, ctx.playerMode))
    }
    // The rail as a page opens it: every position, sorted by points.
    await query(railQuery('ALL', null, 'pts', scope, ctx.playerMode, ctx.byId))
  } else if (target.kind === 'team') {
    const games = await step<StatsGame[]>(`seasonGames|${version}|${scope.season}`, () =>
      api.stats.games(league, scope.season)
    )
    await step(`standings|${version}|${scope.season}`, () =>
      api.stats.standings(league, scope.season)
    )
    // The page reads its ratings only once the team has a game played in scope (StatsTeam.tsx).
    const played = games
      ? gamesInScope(teamGames(games, target.id), scope).some((g) => g.played)
      : false
    if (played) await query(teamPoolQuery(OVERVIEW_METRICS, scope, ctx.teamMode))
  } else {
    await step(`gameDetail|${version}|${target.id}`, () => api.stats.game(league, target.id))
    await step(`gameMatchups|${version}|${target.id}`, () =>
      api.stats.gameMatchups(league, target.id)
    )
  }
  return sent
}

/**
 * Reads a page ahead on every rest on a link of the league on screen, while `ctx` is given (null:
 * nothing to read ahead, or a refresh is busy). A new rest, or leaving the link, ends the page under
 * way; so does a new league, build time or scope.
 */
export function useReadAhead(ctx: AheadContext | null): void {
  const latest = useRef(ctx)
  useEffect(() => {
    latest.current = ctx
  })
  useEffect(() => {
    let page = 0
    const stop = onLinkRest((rest) => {
      page++
      const at = latest.current
      if (rest.phase !== 'rest' || !at) return
      const mine = page
      const scope = JSON.stringify(at.scope)
      void readAhead(rest.target, at, () => {
        const now = latest.current
        return (
          mine === page &&
          now !== null &&
          now.league === at.league &&
          now.version === at.version &&
          JSON.stringify(now.scope) === scope
        )
      })
    })
    return () => {
      page++
      stop()
    }
  }, [])
}

/**
 * Whether any league's refresh is busy, for the read-ahead's gate: each league's status is read once
 * and again whenever that league says it changed (a refresh says so at every step).
 */
export function useAnyRefreshBusy(): boolean {
  const [busy, setBusy] = useState<ReadonlySet<LeagueId>>(() => new Set())
  useEffect(() => {
    let alive = true
    const read = (league: LeagueId): void => {
      void api.stats
        .status(league)
        .then((s) => {
          if (!alive) return
          setBusy((was) => {
            if (was.has(league) === !!s.busy) return was
            const next = new Set(was)
            if (s.busy) next.add(league)
            else next.delete(league)
            return next
          })
        })
        .catch(() => undefined)
    }
    for (const league of Object.keys(LEAGUES) as LeagueId[]) read(league)
    const stop = api.stats.onChanged((league) => read(league))
    return () => {
      alive = false
      stop()
    }
  }, [])
  return busy.size > 0
}
