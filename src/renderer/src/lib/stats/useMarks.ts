import { useMemo } from 'react'
import { useLeague } from '@/lib/stats/league'
import {
  careerHighGames,
  careerHighSeason,
  leadBoard,
  leaderQuery,
  leadScope,
  leadsLeague,
  leadWords,
  meetsWholeSeason,
  seasonLines,
  wholeCareer,
  wholeSeasonLines,
  seasonsQuery,
  wholeSeason,
  type GameHigh,
  type Lead,
  type SeasonHigh
} from '@/lib/stats/marks'
import { seasonComplete, type StatsScope } from '@/lib/stats/scope'
import { usePlayerGames, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { fmtStat } from '@/lib/stats/format'
import { seasonGamesIn } from '@shared/leagues'
import type { BoardMode } from '@shared/stats/types'

/** A headline figure's marks: its career high and its league lead, where the data establishes them. */
export interface FigureMarks {
  high: SeasonHigh | null
  lead: (Lead & { words: string }) | null
}

const NONE: FigureMarks = { high: null, lead: null }

/**
 * The league lead of each of `metrics` for `id` (player or team), read once the page's own reads are
 * in (`ready`) and only in a whole season of the league's own type (`leadScope`): the board's own read
 * a metric, through the worker, its first ranked row compared at the precision the page shows.
 */
function useLeads(
  entity: 'player' | 'team',
  id: string,
  metrics: readonly string[],
  scope: StatsScope,
  mode: BoardMode,
  data: StatsData,
  ready: boolean,
  /** The mode the page writes the figure in, where it is not the board's (the team page's per game). */
  shownMode: BoardMode = mode
): Record<string, FigureMarks['lead']> {
  const league = useLeague()
  const on = ready && leadScope(scope, league)
  // Hooks in a fixed number: the headline numbers are four at most.
  const boards = [0, 1, 2, 3].map((i) =>
    metrics[i] ? leadBoard(entity, metrics[i], mode, data.byId) : null
  )
  const q = boards.map((b) => (on && b ? leaderQuery(b, scope, data.byId) : null))
  const a = useStatsQuery(q[0], data.version, { keepLast: false })
  const b = useStatsQuery(q[1], data.version, { keepLast: false })
  const c = useStatsQuery(q[2], data.version, { keepLast: false })
  const d = useStatsQuery(q[3], data.version, { keepLast: false })
  const results = [a.result, b.result, c.result, d.result]
  const out: Record<string, FigureMarks['lead']> = {}
  metrics.slice(0, 4).forEach((m, i) => {
    const info = data.byId.get(m)
    const board = boards[i]
    const lead =
      on && board
        ? leadsLeague(results[i], board, id, info?.direction ?? 'neutral', (v) =>
            fmtStat(v, info ?? { unit: 'number', decimals: 1 }, shownMode)
          )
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
  // Whether the data shows where their career began (`wholeCareer`): nothing is marked before it is read.
  const whole = games ? wholeCareer(games.games, games.start, league) : false
  const highs = useMemo(
    () =>
      games
        ? careerHighGames(games.games, wholeCareer(games.games, games.start, league), games.gaps)
        : new Map<string, GameHigh[]>(),
    [games, league]
  )
  // The season still being played, judged on the whole season's minimum over its own length; a
  // finished season is judged on its own games, as the boards qualify it.
  const status = data.status
  const through = status?.through?.season ?? null
  const running =
    status && through !== null && !seasonComplete(league, status, new Date()) ? through : null
  const fullGames = running === null ? null : seasonGamesIn(league, running)
  const figures: Record<string, FigureMarks> = {}
  for (const m of metrics) {
    const info = data.byId.get(m)
    const high = lines.result
      ? careerHighSeason(
          wholeSeasonLines(seasonLines(lines.result, m), running, (l) =>
            meetsWholeSeason(l, info, league, fullGames)
          ),
          scope.season,
          info?.direction ?? 'neutral',
          whole,
          (v) => fmtStat(v, info ?? { unit: 'number', decimals: 1 }, mode)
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
  // The team page writes its figures per game, whatever the board's mode.
  const leads = useLeads('team', team, metrics, scope, mode, data, ready, 'perGame')
  const out: Record<string, FigureMarks> = {}
  for (const m of metrics) out[m] = leads[m] ? { high: null, lead: leads[m] } : NONE
  return out
}
