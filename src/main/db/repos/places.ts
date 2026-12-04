import { LEAGUE_IDS, type LeagueId } from '@shared/leagues'
import type { KeptPlaces } from '@shared/places'
import type { Db } from '../connection'

/** The largest place kept: a board with every filter is a few kilobytes; more is not a place. */
export const PLACE_MAX = 64 * 1024

/** Each league's place as kept (D59), as the renderer wrote it; leagues with none are absent. */
export function readPlaces(db: Db): KeptPlaces {
  const rows = db.prepare('SELECT league, place_json FROM last_places').all() as {
    league: string
    place_json: string
  }[]
  const out: KeptPlaces = {}
  for (const row of rows) {
    if (!(LEAGUE_IDS as readonly string[]).includes(row.league)) continue
    try {
      out[row.league as LeagueId] = JSON.parse(row.place_json) as unknown
    } catch {
      // A row that does not parse is no place: the league starts as it would without one.
    }
  }
  return out
}

/** Keeps a league's place; refuses what is not a league or not a place, so a bad call writes nothing. */
export function writePlace(db: Db, league: unknown, place: unknown, now = new Date()): void {
  if (typeof league !== 'string' || !(LEAGUE_IDS as readonly string[]).includes(league)) {
    throw new Error(`Not a league: ${String(league)}`)
  }
  if (place === null || typeof place !== 'object' || Array.isArray(place)) {
    throw new Error('A place is an object')
  }
  const json = JSON.stringify(place)
  if (json.length > PLACE_MAX) throw new Error('The place is too large to keep')
  db.prepare(
    `INSERT INTO last_places (league, place_json, kept_at) VALUES (?, ?, ?)
     ON CONFLICT(league) DO UPDATE SET place_json = excluded.place_json, kept_at = excluded.kept_at`
  ).run(league, json, now.toISOString())
}
