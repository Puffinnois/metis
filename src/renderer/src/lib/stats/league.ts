import { useSyncExternalStore } from 'react'
import {
  DEFAULT_LEAGUE,
  isLeagueId,
  LEAGUE_KEY,
  leagueOf,
  PER_MINUTE,
  type League,
  type LeagueId
} from '@shared/leagues'

/**
 * The league on screen, held in this one place (D35: the whole app shows one league at a time).
 * Screens read it with `useLeague()`, every IPC call passes its id, and what reads differently by
 * league (season labels, per-minute modes, season types) reads it from the registry through here.
 * The league menu beside the mark calls `setLeague`, and the choice is kept across launches.
 */
const KEY = LEAGUE_KEY

/**
 * The league left on screen at the last launch; the NBA when none is saved, the saved one is not in
 * the registry, or storage is unavailable. Kept beside the theme: it is how the window was left, not a
 * setting of the stats, and only the renderer reads it.
 */
export function savedLeague(): LeagueId {
  try {
    const saved = localStorage.getItem(KEY)
    return isLeagueId(saved) ? saved : DEFAULT_LEAGUE
  } catch {
    return DEFAULT_LEAGUE
  }
}

let current: League = leagueOf(savedLeague())

/**
 * Names the league on screen on <html> (`data-league`), which picks its style in `main.css` (D58).
 * Set before the listeners run, so the new league's shell is first painted in its own style and the
 * old one is never painted in the new (or the new in the old).
 */
export function applyLeague(id: LeagueId = current.id): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.league = id
}
const listeners = new Set<() => void>()

export const currentLeague = (): League => current

export function setLeague(id: LeagueId): void {
  const next = leagueOf(id)
  if (next === current) return
  current = next
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // The league still switches; it is only not remembered.
  }
  applyLeague(id)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The league on screen; a component re-renders when it changes. */
export const useLeague = (): League => useSyncExternalStore(subscribe, currentLeague)

/** A season as the league on screen writes it: `2025-26` in the NBA, `2026` in the WNBA. */
export const seasonLabel = (season: number): string => current.seasonLabel(season)

/**
 * A line of screen copy in the league on screen (Plan T1301.9): `{league}` is its name, where a line
 * states whose file or count it is, and `{shotsFrom}` the seasons of its shot chart file, with the
 * season its locations are whole from when that is later ("1997 on, located from 2011"). Copy that
 * names a source is written once this way, so neither league reads the other's.
 */
export function inLeague(text: string, league: League = current): string {
  const { shotsFrom, shotsLocatedFrom } = league
  const shots =
    shotsLocatedFrom > shotsFrom
      ? `${league.seasonLabel(shotsFrom)} on, located from ${league.seasonLabel(shotsLocatedFrom)}`
      : `${league.seasonLabel(shotsFrom)} on`
  // The shot file's own name where the league's is not "the league's shot chart file" (the college
  // leagues read stats.ncaa.org's, T1302.9).
  const named = league.shotsFile
    ? text.replaceAll('the {league}’s shot chart file', league.shotsFile)
    : text
  return named.replaceAll('{league}', league.name).replaceAll('{shotsFrom}', shots)
}

/** "Per 36", "Per 48": the league's per-minute modes, in order. */
export const perMinuteModes = (): { value: keyof typeof PER_MINUTE; label: string }[] =>
  current.perMinute.map((m) => ({ value: m, label: `Per ${PER_MINUTE[m]}` }))

/**
 * Where a league that is off is turned on: the Data panel, which every screen's "No WNBA stats yet"
 * links to (Plan T1301.4 gave it the control).
 */
export const TURN_ON = { label: 'Turn it on in the Data panel' }
