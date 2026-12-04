import { categoryOfTab } from '@/lib/stats/categoryPage'
import type { ExploreTab } from '@/lib/stats/explore'
import { PLAYER_DASH_TABS, playerTabOf, type PlayerTab } from '@/lib/stats/player'
import { seasonTypes, type StatsScope } from '@/lib/stats/scope'
import { NAV_ITEMS, type StatsScreen } from '@/lib/stats/screens'
import {
  createSessionStore,
  freshSession,
  type LeagueSession,
  type SessionStore
} from '@/lib/stats/session'
import { TEAM_DASH_TABS, teamTabOf, type TeamTab } from '@/lib/stats/team'
import { LEAGUE_IDS, type LeagueId } from '@shared/leagues'
import type { KeptPlaces } from '@shared/places'
import { CATEGORY_IDS } from '@shared/stats/categories'
import { GAME_TYPES, type LeaderboardBoard, type StatsSeason } from '@shared/stats/types'

/**
 * Where a league was left (D59, T1914), kept in `metis.db` and restored at the next launch: the screen,
 * the scope, the dashboards' and the game's subject, the tabs and the leaderboard's board. Not the
 * scroll: a launch opens the page at its top.
 */
export interface KeptPlace {
  screen: StatsScreen
  /** The scope chosen; null for the league's default (its latest season). */
  scope: StatsScope | null
  player: string | null
  team: string | null
  game: string | null
  playerTab: PlayerTab
  teamTab: TeamTab
  exploreTab: ExploreTab
  /** The leaderboard's board, its sort and filters; null for the default. */
  board: LeaderboardBoard | null
  /**
   * The saved view that board stands for (T1915), by id and when it was first saved, so it comes back saying whether it was
   * changed; null for a board opened from no view, and in a place kept before it.
   */
  view: string | null
}

/** How long a change waits before it is written: a run of changes writes once. */
export const KEEP_AFTER_MS = 800

const SCREENS = new Set<string>([...NAV_ITEMS.map((i) => i.id), 'players', 'teams', 'data'])
const RANGES = new Set(['season', 'dates', 'last'])
// The season types a scope can ask for: every game type but the preseason, and every game counted.
const SEASON_TYPES = new Set<string>([...GAME_TYPES.filter((t) => t !== 'preseason'), 'counted'])
const DAY = /^\d{4}-\d{2}-\d{2}$/
const CATEGORIES = new Set<string>(CATEGORY_IDS)

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/**
 * A dashboard's tab as the page reads it: one of its own, an old id read as its category, or a
 * category the catalogue has; anything else is the Overview, so a page never opens on a blank tab.
 */
function readTab<T extends string>(v: unknown, own: readonly { id: T }[], of: (s: string) => T): T {
  const asked = str(v)
  if (asked === null) return 'overview' as T
  const tab = of(asked)
  if (own.some((t) => t.id === tab)) return tab
  const category = categoryOfTab(tab)
  return category !== null && CATEGORIES.has(category) ? tab : ('overview' as T)
}

function readScope(v: unknown): StatsScope | null {
  if (!v || typeof v !== 'object') return null
  const s = v as Record<string, unknown>
  const range = s.range as Record<string, unknown> | undefined
  if (!Number.isInteger(s.season) || !SEASON_TYPES.has(s.seasonType as string)) return null
  if (!range || typeof range !== 'object' || !RANGES.has(range.kind as string)) return null
  if (
    range.kind === 'dates' &&
    !(
      DAY.test(String(range.from)) &&
      DAY.test(String(range.to)) &&
      String(range.from) <= String(range.to)
    )
  )
    return null
  if (range.kind === 'last' && (!Number.isInteger(range.n) || typeof range.of !== 'string'))
    return null
  return s as unknown as StatsScope
}

function readBoard(v: unknown): LeaderboardBoard | null {
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  if ((b.entity !== 'player' && b.entity !== 'team') || !Array.isArray(b.columns)) return null
  if (typeof b.tab !== 'string' || !b.sort || typeof b.sort !== 'object') return null
  return b as unknown as LeaderboardBoard
}

/**
 * A place as `metis.db` gave it back, checked: what this build cannot read is no place, and the league
 * starts as it would with none. A part it cannot read alone (a board, a scope) falls back to its default.
 */
export function readPlace(raw: unknown): KeptPlace | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const p = raw as Record<string, unknown>
  if (typeof p.screen !== 'string' || !SCREENS.has(p.screen)) return null
  return {
    screen: p.screen as StatsScreen,
    scope: readScope(p.scope),
    player: str(p.player),
    team: str(p.team),
    game: str(p.game),
    playerTab: readTab(p.playerTab, PLAYER_DASH_TABS, playerTabOf),
    teamTab: readTab(p.teamTab, TEAM_DASH_TABS, teamTabOf),
    exploreTab: (['chart', 'compare', 'trends'].includes(p.exploreTab as string)
      ? p.exploreTab
      : 'chart') as ExploreTab,
    board: readBoard(p.board),
    view: typeof p.view === 'string' && p.view.length <= 120 ? p.view : null
  }
}

/** A league's session as a kept place starts it: its defaults, with the place's own parts over them. */
export function sessionFromPlace(place: KeptPlace): LeagueSession {
  const fresh = freshSession()
  return {
    ...fresh,
    chosen: place.scope,
    player: place.player,
    playerTab: place.playerTab,
    team: place.team,
    teamTab: place.teamTab,
    games: { date: null, game: place.game },
    exploreTab: place.exploreTab,
    open: place.board ? { board: place.board, selected: null, nonce: 1, view: place.view } : null
  }
}

/**
 * The app's sessions at launch: each league with a kept place starts there, the league on screen on
 * its screen; a league never opened, or a first run, starts as it always has.
 */
export function storeAtLaunch(places: KeptPlaces, start: LeagueId): SessionStore {
  const store = createSessionStore()
  for (const league of LEAGUE_IDS) {
    const place = readPlace(places[league])
    if (!place) continue
    store.sessions.set(league, sessionFromPlace(place))
    store.restored.add(league)
    // Each league opens on its own screen the first time it is shown (D59), not on the screen of
    // the league left: the shell takes it from here once, then the screen is the app's again.
    store.keptScreen.set(league, place.screen)
    if (league === start) store.screen = place.screen
  }
  return store
}

/**
 * Whether a restored place can still be shown, once the league's seasons are read: a season no longer
 * held, a team not in its season or a player no longer in the data send the league to its home, with
 * no error. `playerGone` is the player's own read come back empty.
 */
export function placeHolds(
  place: { screen: StatsScreen; scope: StatsScope | null; team: string | null },
  seasons: readonly StatsSeason[],
  playerGone: boolean
): boolean {
  const season = place.scope ? seasons.find((s) => s.season === place.scope?.season) : null
  if (place.scope && !season) return false
  // A season type the season no longer has (its playoffs not held, say) is no page to show either.
  if (place.scope && !seasonTypes(season ?? undefined).includes(place.scope.seasonType))
    return false
  if (place.screen === 'player' && playerGone) return false
  if (place.screen === 'team' && place.team !== null) {
    const held = season ?? [...seasons].sort((a, b) => b.season - a.season)[0]
    if (held && !held.teams.some((t) => t.id === place.team)) return false
  }
  return true
}
