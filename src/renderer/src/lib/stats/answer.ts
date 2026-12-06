import { boardForMetric } from '@/lib/stats/categoryViews'
import { fmtStat } from '@/lib/stats/format'
import {
  bestFirst,
  boardRows,
  defaultBoard,
  leaderboardQuery,
  modeWords,
  rankedForBoard,
  tabOf,
  tabsOf
} from '@/lib/stats/leaderboard'
import { metricOf } from '@/lib/stats/jump'
import type { StatsScope } from '@/lib/stats/scope'
import { api } from '@/lib/api'
import { peekKept, pendingKept, readKept, screenReadsUnderWay } from '@/lib/stats/kept'
import type { League, LeagueId } from '@shared/leagues'
import { coverageReason } from '@shared/stats/coverage'
import type { Question } from '@shared/stats/catalogue/questions'
import type {
  BoardMode,
  Entity,
  LeaderboardBoard,
  MetricInfo,
  StatsQuery,
  StatsResult
} from '@shared/stats/types'

/*
 * A question answered in place (T1910, the manager's ruling 4): the five shown are the leaderboard's
 * own first five, read by the board's code (`leaderboardQuery`, `boardRows`) on the very board Enter
 * opens, with the board's defaults: the league's latest season and counted season type, qualified rows
 * only. There is no second ranking. A metric the league or the season does not have answers with the
 * catalogue's own reason, never an error and never an empty list.
 */

/** How many rows an answer shows. */
export const ANSWER_ROWS = 5

/**
 * The board a metric opens on, as a home board's "All →" opens it: its primary category's view that
 * holds it, sorted by it best first, per game where asked and the metric scales.
 */
export function boardFor(
  entity: Entity,
  metric: string,
  mode: BoardMode,
  catalogue: readonly MetricInfo[],
  byId: ReadonlyMap<string, MetricInfo>
): LeaderboardBoard {
  const first = tabsOf(entity)[0].id
  const at = boardForMetric(catalogue, tabOf(entity, first), metric)
  const base = defaultBoard(entity, at?.tab ?? first, byId)
  const columns = at
    ? at.view.metrics
    : base.columns.includes(metric)
      ? base.columns
      : [metric, ...base.columns]
  const info = byId.get(metric)
  return {
    ...base,
    ...(at ? { category: at.category, view: at.view.key } : {}),
    columns,
    mode: mode === 'perGame' && (info?.totalOnly || info?.aggregation !== 'sum') ? 'raw' : mode,
    sort: { by: metric, dir: bestFirst(info) },
    qualifiedOnly: true
  }
}

export type Answer =
  | {
      kind: 'board'
      question: Question
      metric: MetricInfo
      board: LeaderboardBoard
      query: StatsQuery
    }
  | {
      /** No value to rank: the league lacks every metric the question reads, or the season does. */
      kind: 'missing'
      question: Question
      metric: MetricInfo | null
      reason: string
    }

/**
 * How a question is answered in the league and scope: the board to read, or why there is none. The
 * scope is the league's default (`defaultScope`); the box never answers in another season.
 */
export function answerFor(
  question: Question,
  catalogue: readonly MetricInfo[],
  byId: ReadonlyMap<string, MetricInfo>,
  scope: StatsScope,
  league: League
): Answer {
  const metric = metricOf(question, byId)
  if (!metric) {
    const named = question.metrics.map((id) => byId.get(id)).find(Boolean) ?? null
    return {
      kind: 'missing',
      question,
      metric: named,
      reason: named?.unavailable ?? `Not recorded for the ${league.name}.`
    }
  }
  const reason = coverageReason(metric, [scope.season], league)
  if (reason) return { kind: 'missing', question, metric, reason }
  const board = boardFor(question.entity, metric.id, question.mode ?? 'raw', catalogue, byId)
  return { kind: 'board', question, metric, board, query: leaderboardQuery(board, scope, byId) }
}

export interface AnswerRow {
  id: string
  rank: number | null
  name: string
  team: string | null
  value: string
}

/**
 * The answer's rows: the board's first five as the board ranks and writes them, the metric's own
 * format (a count per game to one decimal) over the column's.
 */
export function answerRows(
  result: StatsResult,
  board: LeaderboardBoard,
  info: MetricInfo | undefined,
  query: StatsQuery | null
): AnswerRow[] {
  const metric = board.sort.by
  const found = result.columns.find((c) => c.id === metric)
  const column = found && { ...found, ...info }
  // Ranked as the board screen ranks an unfiltered board, so the five and their ranks are its own.
  const ranked = rankedForBoard(result, tabOf(board.entity, board.tab), query)
  return boardRows(ranked, board, '', null, null)
    .slice(0, ANSWER_ROWS)
    .map(({ row, rank }) => ({
      id: row.id,
      rank,
      name: row.name,
      team: board.entity === 'player' ? row.team : null,
      value: column ? fmtStat(row.values[metric]?.value ?? null, column, board.mode) : '—'
    }))
}

/**
 * The line under the five: how they are counted, and in which scope, named in words so a reader on
 * another season never takes the five for theirs (the manager's condition on ruling 4).
 * "Per game · 2025-26 · Regular season · qualified players".
 */
export function answerNote(
  board: LeaderboardBoard,
  seasonWords: string,
  typeWords: string
): string {
  const who = board.entity === 'player' ? 'qualified players' : 'every team'
  const mode = board.mode === 'raw' ? null : modeWords(board.mode)
  return [mode ? mode.charAt(0).toUpperCase() + mode.slice(1) : null, seasonWords, typeWords, who]
    .filter(Boolean)
    .join(' · ')
}

/** No answer rows at all: the board has no qualified row yet (the season's first days). */
export const NO_ROWS = 'No one qualifies yet this season.'

/** How long the highlight rests on a question before its answer is read ahead. */
export const ANSWER_AHEAD_MS = 150

/**
 * Reads ahead the answer to the question highlighted in the box (T1910), so asking it finds its five
 * kept. By the read-ahead's rules (readAhead.ts, T1909): through the screens' one store with the
 * board's own key, so the answer joins it; never while a read the screen asked for is under way;
 * nothing sent when it is kept or asked already. One read, no more. Returns whether it sent one.
 */
export function readAnswerAhead(
  league: LeagueId,
  version: string | null,
  query: StatsQuery
): boolean {
  if (version === null) return false
  const key = `q|${JSON.stringify(query)}`
  if (peekKept(league, version, key) !== undefined || pendingKept(league, version, key))
    return false
  if (screenReadsUnderWay() > 0) return false
  readKept(league, version, key, () => api.stats.query(league, query), { ahead: true }).catch(
    () => undefined
  )
  return true
}
