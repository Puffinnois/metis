import { describe, expect, it } from 'vitest'
import { pageTitle, placeWords, seasonTag } from '@/lib/pageLabel'
import type { NavLocation } from '@/lib/navHistory'
import type { LeaderboardBoard, MetricInfo } from '@shared/stats/types'

const byId = new Map([['pts', { id: 'pts', label: 'Points' } as unknown as MetricInfo]])
const known = {
  byId,
  teamName: (id: string) => (id === '2' ? 'Boston Celtics' : null),
  titles: { 'player:1': 'Shai Gilgeous-Alexander', 'game:9': 'BOS @ NYK' }
}
const at = (over: Partial<NavLocation>): NavLocation => ({
  league: 'nba',
  screen: 'home',
  team: null,
  player: null,
  ...over
})
const board = { entity: 'player', sort: { by: 'pts', dir: 'desc' } } as unknown as LeaderboardBoard

describe('a page named by what it shows (T1914)', () => {
  it('names each screen', () => {
    expect(pageTitle(at({ screen: 'home' }), known)).toBe('Leaderboards')
    expect(pageTitle(at({ screen: 'players', board }), known)).toBe('Points leaders')
    expect(pageTitle(at({ screen: 'teams', board }), known)).toBe('Teams: Points')
    expect(pageTitle(at({ screen: 'players' }), known)).toBe('Player leaderboards')
    expect(pageTitle(at({ screen: 'player', player: { id: '1', position: null } }), known)).toBe(
      'Shai Gilgeous-Alexander'
    )
    expect(pageTitle(at({ screen: 'player', player: { id: '2', position: null } }), known)).toBe(
      'Players'
    )
    expect(pageTitle(at({ screen: 'team', team: '2' }), known)).toBe('Boston Celtics')
    expect(pageTitle(at({ screen: 'games', game: '9' }), known)).toBe('BOS @ NYK')
    expect(pageTitle(at({ screen: 'games' }), known)).toBe('Games')
    expect(pageTitle(at({ screen: 'explore', exploreTab: 'trends' }), known)).toBe('Trends')
    expect(pageTitle(at({ screen: 'standings' }), known)).toBe('Standings')
    expect(pageTitle(at({ screen: 'data' }), known)).toBe('Data')
  })

  it('says the season as the league writes it, and none where a screen shows none', () => {
    const scope = { season: 2026, seasonType: 'regular', range: { kind: 'season' } } as const
    expect(seasonTag(at({ scope }))).toBe('2025-26')
    expect(seasonTag(at({ league: 'wnba', scope }))).toBe('2026')
    expect(seasonTag(at({ screen: 'glossary', scope }))).toBe('')
    expect(seasonTag(at({}))).toBe('')
    expect(placeWords(at({ scope, title: 'Points leaders' }))).toBe('Points leaders, 2025-26')
    expect(placeWords(at({ screen: 'glossary', scope, title: 'Glossary' }))).toBe('Glossary')
  })
})
