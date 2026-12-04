import type { LeagueId } from './leagues'

/**
 * Where each league was left (D59), as `metis.db` holds it: the renderer's own JSON by league, checked
 * by the renderer when it is read (`lib/places.ts`), since only the renderer knows a screen's state.
 */
export type KeptPlaces = Partial<Record<LeagueId, unknown>>
