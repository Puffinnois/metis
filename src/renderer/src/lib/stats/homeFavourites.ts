import type { Favourite } from '@shared/favourites'
import type { StatsGame } from '@shared/stats/types'
import {
  counts,
  gameWords,
  NOT_COUNTED,
  playerState,
  recordAfter,
  teamOn,
  type GameLine
} from './favouritesPage'

/**
 * The home's row of the reader's favourites (T1912): for each team its last game, its record after
 * it and its next game where the schedule holds one; for each player their last game line. Read from
 * the same section the Favourites page reads (`useFavouritesSection`), so nothing new is asked of the
 * engine; these only pick from it.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Dec 1": a game's day as its result names it; the schedule's date, read as a calendar day. */
export function monthDay(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

/** "Fri, Dec 5": a game's day, short; the schedule's date, read as a calendar day. */
export function shortDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${weekday}, ${MONTHS[m - 1]} ${d}`
}

const plays = (g: StatsGame, team: string): boolean => g.home.id === team || g.away.id === team

/**
 * How many cards fit in one row of the given width: the row is never taller than one card. Each card
 * is at least `min` wide with `gap` between; at least one fits. A width not known yet (0) shows `n`.
 */
export function cardsThatFit(width: number, n: number, min = 300, gap = 12): number {
  if (width <= 0) return n
  return Math.max(1, Math.min(n, Math.floor((width + gap) / (min + gap))))
}

/**
 * The order of the row: players, then teams, each in the order they were starred. The Favourites page
 * groups them the same way but sorts each group by the day's state first; the row does not, since the
 * state is known only once its read answers, and the cards would change places under the reader.
 */
export function rowOrder(favourites: readonly Favourite[]): Favourite[] {
  const starred = (a: Favourite, b: Favourite): number => a.starredAt.localeCompare(b.starredAt)
  return [
    ...favourites.filter((f) => f.kind === 'player').sort(starred),
    ...favourites.filter((f) => f.kind === 'team').sort(starred)
  ]
}

/**
 * The team's last game played in the season, through the data's date where it has one.
 */
export function lastTeamGame(
  team: string | null,
  games: readonly StatsGame[],
  through: string | null
): StatsGame | null {
  if (team === null) return null
  let last: StatsGame | null = null
  for (const g of games) {
    if (!g.played || !counts(g) || !plays(g, team)) continue
    if (through !== null && g.date > through) continue
    if (!last || g.date > last.date || (g.date === last.date && g.id > last.id)) last = g
  }
  return last
}

/** The team's next game on the schedule after the given day: the first not played yet. */
export function nextTeamGame(
  team: string | null,
  games: readonly StatsGame[],
  after: string | null
): StatsGame | null {
  if (team === null) return null
  let next: StatsGame | null = null
  for (const g of games) {
    if (g.played || !counts(g) || !plays(g, team)) continue
    if (after !== null && g.date <= after) continue
    if (!next || g.date < next.date) next = g
  }
  return next
}

export interface TeamCardData {
  last: StatsGame | null
  /** "W 118–104 vs DEN", from the team's side. */
  lastWords: string | null
  /** Wins and losses in the last game's season type, that game included. */
  record: string | null
  /**
   * A game after the last, dated on or before the data's day, with no result: one the data does not
   * hold yet (the data a day behind) or one postponed and kept in the schedule. The latest such.
   */
  pending: StatsGame | null
  /** "Dec 3 @ DET". */
  pendingWords: string | null
  /** The first game on the schedule after the data's day (and the last game's). */
  next: StatsGame | null
  /** "Fri, Dec 5 vs MIN"; null where the schedule holds no game after the last. */
  nextWords: string | null
}

/**
 * A team's card. `current` is false for a season that is not the latest held: its schedule is over,
 * so it has no next game and nothing pending.
 */
export function teamCard(
  team: string,
  games: readonly StatsGame[],
  through: string | null,
  current = true
): TeamCardData {
  const last = lastTeamGame(team, games, through)
  const lastDay = last?.date ?? null
  // The later of the last game's day and the data's day: a game before either is not a next game.
  const after = lastDay !== null && through !== null && through > lastDay ? through : lastDay
  const next = current ? nextTeamGame(team, games, after ?? through) : null
  let pending: StatsGame | null = null
  if (current && through !== null) {
    for (const g of games) {
      if (g.played || !counts(g) || !plays(g, team) || g.date > through) continue
      if (lastDay !== null && g.date <= lastDay) continue
      if (!pending || g.date > pending.date) pending = g
    }
  }
  return {
    last,
    lastWords: last ? gameWords(last, team) : null,
    record: last ? recordAfter(team, last, games) : null,
    pending,
    pendingWords: pending ? `${monthDay(pending.date)} ${gameWords(pending, team)}` : null,
    next,
    nextWords: next ? `${shortDay(next.date)} ${gameWords(next, team)}` : null
  }
}

export type PlayerCardData =
  /** Played their team's last game: the line's points, rebounds and assists. */
  | { kind: 'played'; game: StatsGame; team: string | null; line: string }
  /** Their team's last game, which they did not play, with the injury report's reason if listed. */
  | { kind: 'dnp'; game: StatsGame; team: string | null; reason: string | null }
  /** Their team's last game, played but with no box score in the data yet: no line to show. */
  | { kind: 'nobox'; game: StatsGame; team: string | null }
  /** No game of their own in the season: said plainly, never a blank line. */
  | { kind: 'none' }

/** "31 PTS · 8 REB · 5 AST": the three counts every league records, those the line holds. */
export function lineWords(values: Record<string, number | null>): string {
  const parts: string[] = []
  for (const [id, label] of [
    ['pts', 'PTS'],
    ['reb', 'REB'],
    ['ast', 'AST']
  ] as const) {
    const v = values[id]
    if (v !== null && v !== undefined) parts.push(`${v} ${label}`)
  }
  return parts.length ? parts.join(' · ') : 'No figures in the box score'
}

/**
 * A player's last game: their team's last game through the data's date, the same game the team's card
 * shows, and their line in it or why there is none. Where that game's box score is not in the data
 * yet, the card says so rather than fall back to an older line, which would read as the latest. The
 * team is the one of their latest game in the data (a traded player's new team, once they play for it).
 */
export function playerCard(
  allLines: readonly GameLine[],
  games: readonly StatsGame[],
  through: string | null
): PlayerCardData {
  // Only games that count: an All-Star Game (the source files some as regular season; the game table
  // gives them their own type, D27) or a preseason game is never a favourite's last game.
  const lines = allLines.filter((l) => !NOT_COUNTED.includes(l.type))
  const day = through ?? lines.at(-1)?.date ?? null
  if (day === null) return { kind: 'none' }
  const team = teamOn(lines, day)
  const last = lastTeamGame(team, games, through)
  if (!last) return { kind: 'none' }
  const state = playerState(lines, last.date, games)
  if (state.kind === 'played') {
    return { kind: 'played', game: state.game, team, line: lineWords(state.line.values) }
  }
  // No box score for their team in that game yet: said so, never "did not play".
  if (state.kind === 'nobox') return { kind: 'nobox', game: state.game, team }
  if (state.kind === 'dnp') return { kind: 'dnp', game: state.game, team, reason: state.reason }
  return { kind: 'none' }
}
