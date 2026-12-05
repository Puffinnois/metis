import { describe, expect, it } from 'vitest'
import { catalogueInfo } from '@main/stats/engine/registry'
import { LEAGUE_IDS, LEAGUES } from '@shared/leagues'
import { isUmbrella } from '@shared/stats/categories'

/**
 * At most 40 metrics a query (`MAX_COLUMNS` on the leaderboard), and 39 for players without Minutes,
 * which a player board's query adds to decide who qualifies (`columnLimit`).
 */
const MAX = 40
const limit = (side: string, ids: ReadonlySet<string>): number =>
  side === 'player' && !ids.has('min') ? MAX - 1 : MAX

/** The games columns are the row's own, so no board offers them (`appliesTo`). */
const GAMES = new Set(['gp', 'team_gp'])

describe('a category is shown one sub-group at a time (D52)', () => {
  it.each(LEAGUE_IDS)(
    'holds every sub-group within a board’s limit for one kind and side in the %s',
    (id) => {
      const counts = new Map<string, Set<string>>()
      for (const m of catalogueInfo(LEAGUES[id])) {
        if (m.unavailable || m.tier === 'stored' || GAMES.has(m.id)) continue
        const side = m.entity === 'player' ? 'player' : m.id.startsWith('opp_') ? 'opp' : 'team'
        // An umbrella's sub-group is a heading over the specific sub-groups of its end, which are
        // what a view shows, so its own count is not a view's.
        for (const p of (m.categories ?? []).filter((x) => !isUmbrella(x))) {
          const key = `${p} ${side}`
          counts.set(key, (counts.get(key) ?? new Set()).add(m.id))
        }
      }
      const over = [...counts]
        .filter(([key, ids]) => ids.size > limit(key.split(' ')[1], ids))
        .map(([key, ids]) => `${key} ${ids.size}`)
      expect(over).toEqual([])
      expect(counts.size).toBeGreaterThan(0)
    }
  )
})
