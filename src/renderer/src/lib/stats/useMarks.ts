import { useMemo } from 'react'
import { useLeague } from '@/lib/stats/league'
import {
  careerHighGames,
  careerHighSeason,
  leaderQuery,
  leadsLeague,
  leadWords,
  seasonLines,
  seasonsQuery,
  wholeSeason,
  type GameHigh,
  type Lead,
  type SeasonHigh
} from '@/lib/stats/marks'
import type { StatsScope } from '@/lib/stats/scope'
import { usePlayerGames, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import type { BoardMode } from '@shared/stats/types'

/** A headline figure's marks: its career high and its league lead, where the data establishes them. */
export interface FigureMarks {
  high: SeasonHigh | null
  lead: (Lead & { words: string }) | null
}

const NONE: FigureMarks = { high: null, lead: null }

/**
 * The league lead of each of `metrics` for `id` (player or team), read once the page's own reads are
 * in (`ready`) and only in a whole-season scope: one small read a metric, through the worker.
 */
function useLeads(
  entity: 'player' | 'team',
  id: string,
  metrics: readonly string[],
  scope: StatsScope,
  mode: BoardMode,
  data: StatsData,
  ready: boolean
): Record<string, FigureMarks['lead']> {
  const league = useLeague()
  const on = ready && wholeSeason(scope)
  // Hooks in a fixed number: the headline numbers are four at most.
  const q = [0, 1, 2, 3].map((i) =>
    on && metrics[i] ? leaderQuery(entity, metrics[i], scope, mode, data.byId) : null
  )
  const a = useStatsQuery(q[0], data.version, { keepLast: false })
  const b = useStatsQuery(q[1], data.version, { keepLast: false })
  const c = useStatsQuery(q[2], data.version, { keepLast: false })
  const d = useStatsQuery(q[3], data.version, { keepLast: false })
  const results = [a.result, b.result, c.result, d.result]
  const out: Record<string, FigureMarks['lead']> = {}
  metrics.slice(0, 4).forEach((m, i) => {
    const lead = on
      ? leadsLeague(results[i], id, m, data.byId.get(m)?.direction ?? 'neutral')
      : null
    out[m] = lead && { ...lead, words: leadWords(league) }
  })
  return out
}

/**
 * A player's marks on their page (D58, T1908): each headline figure's career high and league lead,
 * and each game's career highs for the game log. Nothing is read before the page's own reads are in.
 */
export function usePlayerMarks(
  player: string,
  metrics: readonly string[],
  scope: StatsScope,
  mode: BoardMode,
  data: StatsData,
  ready: boolean
): { figures: Record<string, FigureMarks>; games: Map<string, GameHigh[]> } {
  const league = useLeague()
  const leads = useLeads('player', player, metrics, scope, mode, data, ready)
  // The season figure's high: whole seasons of the league's own season type (the regular season, or
  // every counted game in the college leagues, D45), as the page shows them.
  const ownType = scope.seasonType === league.defaultType
  const seasons = useMemo(() => data.seasons.map((s) => s.season), [data.seasons])
  const sq =
    ready && wholeSeason(scope) && ownType
      ? seasonsQuery(player, metrics, seasons, scope, mode)
      : null
  const lines = useStatsQuery(sq, data.version, { keepLast: false })
  const { value: games } = usePlayerGames(player, data.version, ready)
  const highs = useMemo(
    () =>
      games ? careerHighGames(games.games, league.firstSeason) : new Map<string, GameHigh[]>(),
    [games, league.firstSeason]
  )
  const figures: Record<string, FigureMarks> = {}
  for (const m of metrics) {
    const high = lines.result
      ? careerHighSeason(
          seasonLines(lines.result, m),
          scope.season,
          data.byId.get(m)?.direction ?? 'neutral',
          league.firstSeason
        )
      : null
    figures[m] = high || leads[m] ? { high, lead: leads[m] ?? null } : NONE
  }
  return { figures, games: highs }
}

/** A team's marks on its page: each headline figure's league lead (teams have no sample rule). */
export function useTeamMarks(
  team: string,
  metrics: readonly string[],
  scope: StatsScope,
  mode: BoardMode,
  data: StatsData,
  ready: boolean
): Record<string, FigureMarks> {
  const leads = useLeads('team', team, metrics, scope, mode, data, ready)
  const out: Record<string, FigureMarks> = {}
  for (const m of metrics) out[m] = leads[m] ? { high: null, lead: leads[m] } : NONE
  return out
}
