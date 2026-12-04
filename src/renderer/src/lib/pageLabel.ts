import type { NavLocation } from '@/lib/navHistory'
import { EXPLORE_TABS } from '@/lib/stats/explore'
import { NAV_ITEMS } from '@/lib/stats/screens'
import { leagueOf } from '@shared/leagues'
import type { MetricInfo } from '@shared/stats/types'

/**
 * A page named by what it shows, not by its route (D59, T1914): "Points leaders", "Boston Celtics",
 * "Shai Gilgeous-Alexander", "BOS @ NYK". The trail and the list on Back read it.
 */
export function pageTitle(
  l: Pick<NavLocation, 'screen' | 'board' | 'exploreTab' | 'player' | 'team' | 'game'>,
  known: {
    byId: ReadonlyMap<string, MetricInfo>
    teamName: (id: string) => string | null
    titles: Readonly<Record<string, string>>
  }
): string {
  const metric = l.board ? known.byId.get(l.board.sort.by)?.label : undefined
  switch (l.screen) {
    case 'home':
      return 'Leaderboards'
    case 'players':
      return metric ? `${metric} leaders` : 'Player leaderboards'
    case 'teams':
      return metric ? `Teams: ${metric}` : 'Team leaderboards'
    case 'player':
      return (l.player && known.titles[`player:${l.player.id}`]) || 'Players'
    case 'team':
      return (l.team && known.teamName(l.team)) || 'Teams'
    case 'games':
      return (l.game && known.titles[`game:${l.game}`]) || 'Games'
    case 'explore':
      return EXPLORE_TABS.find((t) => t.id === l.exploreTab)?.label ?? 'Explore'
    case 'data':
      return 'Data'
    default:
      return NAV_ITEMS.find((i) => i.id === l.screen)?.label ?? 'Metis'
  }
}

// Screens that show no season: their name alone says where they are.
const NO_SEASON = new Set(['glossary', 'data', 'favourites'])

/** The season a page was shown in, as the league writes it ("2025-26", "2026"); empty where none. */
export function seasonTag(l: Pick<NavLocation, 'league' | 'screen' | 'scope'>): string {
  if (!l.scope || NO_SEASON.has(l.screen)) return ''
  return leagueOf(l.league).seasonLabel(l.scope.season)
}

/** The trail's words: the page and, where it has one, its season ("Points leaders, 2025-26"). */
export function placeWords(l: NavLocation): string {
  const season = seasonTag(l)
  const title = l.title ?? 'the page before'
  return season ? `${title}, ${season}` : title
}
