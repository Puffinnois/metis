import type { League } from '@shared/leagues'
import type { StatsSeason, StatsTeam } from '@shared/stats/types'

/** The league's word on the home's band (D58): the pros by their initials, the colleges in full. */
export function homeWord(league: League): string {
  return league.fullName.startsWith('NCAA Division I ')
    ? league.fullName.replace('NCAA Division I ', 'NCAA ')
    : league.name
}

/**
 * The season's teams by code, so a board row, which carries only the code, can draw its team's
 * logo. A code used twice in a season (a team that moved) keeps the first, as the boards do.
 */
export function teamsByCode(season: StatsSeason | undefined): Map<string, StatsTeam> {
  const out = new Map<string, StatsTeam>()
  for (const t of season?.teams ?? []) if (!out.has(t.code)) out.set(t.code, t)
  return out
}

/** The line under the leader's name: the team's code and name, or nothing the row cannot say. */
export function leaderLine(code: string | null, team: StatsTeam | undefined): string {
  if (!code) return ''
  return team && team.name !== code ? `${code} · ${team.name}` : code
}
