import { describe, expect, it } from 'vitest'
import { doorOfKey, doorsFor, possessive, shortName } from '@/lib/stats/doorway'
import { BOARDS } from '@/lib/stats/boards'
import { categoryViews } from '@/lib/stats/categoryViews'
import { categoriesOf, glossarySections } from '@/lib/stats/glossary'
import { searchKey, tabOf } from '@/lib/stats/leaderboard'
import { OVERVIEW_SECTION, TILES } from '@/lib/stats/player'
import { RATINGS_SECTION } from '@/lib/stats/team'
import { trendable } from '@/lib/stats/trends'
import { LEAGUE_IDS, LEAGUES } from '@shared/leagues'
import { CATEGORIES } from '@shared/stats/categories'
import type { MetricInfo } from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'

// The catalogue's own entry, with the short name the labels below read: its categories (the Glossary
// entry G lands on) and its seasons (the trend T opens) decide those doors.
const TS = {
  ...catalogueFixture().find((m) => m.id === 'ts_pct')!,
  short: 'TS%'
} as MetricInfo
const jokic = { entity: 'player' as const, id: '203999', name: 'Nikola Jokić' }

describe('a statistic’s doors (T1910, card 5)', () => {
  it('are the board, a chart, this player’s trend and the Glossary, each with its key', () => {
    expect(doorsFor(TS, jokic)).toEqual([
      { key: 'L', label: 'Leaderboard by TS%' },
      { key: 'C', label: 'Chart TS% against…' },
      { key: 'T', label: 'Jokić’s TS% by season' },
      { key: 'G', label: 'In the Glossary' }
    ])
  })

  it('offer no trend from a page of the other kind, or from none', () => {
    const team = { entity: 'team' as const, id: '1', name: 'Denver Nuggets' }
    expect(doorsFor(TS, team).map((d) => d.key)).toEqual(['L', 'C', 'G'])
    expect(doorsFor(TS, null).map((d) => d.key)).toEqual(['L', 'C', 'G'])
  })

  it('say on a board’s own head that the board door sorts it', () => {
    expect(doorsFor(TS, null, 'Sort this board by')[0]).toEqual({
      key: 'L',
      label: 'Sort this board by TS%'
    })
  })

  it('open only the Glossary for a statistic the league lacks', () => {
    const lacking = { ...TS, unavailable: 'Not recorded for the WNBA.' }
    expect(doorsFor(lacking, jokic)).toEqual([{ key: 'G', label: 'In the Glossary' }])
  })

  it('call a player by their surname, without a suffix, and a team by its name', () => {
    expect(shortName({ ...jokic, name: 'Shai Gilgeous-Alexander' })).toBe('Gilgeous-Alexander')
    expect(shortName({ ...jokic, name: 'Jaren Jackson Jr.' })).toBe('Jackson')
    expect(shortName({ ...jokic, name: 'Gary Trent Jr' })).toBe('Trent')
    expect(shortName({ entity: 'team', id: '1', name: 'Denver Nuggets' })).toBe('Denver Nuggets')
    expect(possessive('Williams')).toBe('Williams’')
  })

  it('open by their key, either case, and by no other', () => {
    const doors = doorsFor(TS, jokic)
    expect(doorOfKey(doors, 'l')?.key).toBe('L')
    expect(doorOfKey(doors, 'G')?.key).toBe('G')
    expect(doorOfKey(doors, 'x')).toBeNull()
    expect(doorOfKey(doors, 'Enter')).toBeNull()
  })
})

// D6 of the review: the trend door opens the trend screen on the statistic; one it cannot chart
// (a projection, one season's state) would be replaced there by its default without a word.
describe('the trend door', () => {
  const nba = new Map(catalogueFixture().map((m) => [m.id, m]))
  const team = { entity: 'team' as const, id: '1610612743', name: 'Denver Nuggets' }

  it('is offered only for a statistic the trend screen charts', () => {
    const once = [...nba.values()].filter((m) => m.oneSeason && !m.unavailable)
    expect(once.length).toBeGreaterThan(0)
    for (const info of once) {
      const subject = info.entity === 'team' ? team : jokic
      expect([info.id, doorsFor(info, subject).map((d) => d.key)]).toEqual([
        info.id,
        ['L', 'C', 'G']
      ])
    }
    for (const info of nba.values()) {
      const subject = info.entity === 'team' ? team : jokic
      const offered = doorsFor(info, subject).some((d) => d.key === 'T')
      expect([info.id, offered]).toEqual([info.id, trendable(info, info.entity)])
    }
  })

  // Enumerated in each league: today every line of the team page's strip charts by season, so each
  // offers its trend. A one-season statistic added to the strip would offer none, and this says so.
  it('is offered on every line of the team page’s strip, in each league', () => {
    for (const id of LEAGUE_IDS) {
      const byId = new Map(catalogueFixture(LEAGUES[id]).map((m) => [m.id, m]))
      const lines = RATINGS_SECTION.metrics.map((m) => {
        const info = byId.get(m)!
        return [m, info.oneSeason ?? false, doorsFor(info, team).some((d) => d.key === 'T')]
      })
      expect([id, lines]).toEqual([id, RATINGS_SECTION.metrics.map((m) => [m, false, true])])
    }
  })
})

/**
 * Whether the Glossary, opened as the G door opens it (the statistic's name searched, its primary
 * category chosen), describes the statistic: the screen's own filter, from StatsGlossary.
 */
function glossaryLanding(catalogue: readonly MetricInfo[]): (info: MetricInfo) => boolean {
  const of = (
    entity: string
  ): { metrics: MetricInfo[]; keys: string[]; categories: Set<string> } => {
    const metrics = catalogue.filter((m) => m.tier !== 'stored' && m.entity === entity)
    return {
      metrics,
      keys: metrics.map((m) => searchKey(`${m.label} ${m.short} ${m.description}`)),
      categories: new Set(categoriesOf(metrics).map((c) => c.id))
    }
  }
  const kinds = { player: of('player'), team: of('team') }
  return (info) => {
    const kind = kinds[info.entity]
    const category = info.categories?.[0]?.split('.')[0] ?? ''
    const chosen = kind.categories.has(category) ? category : ''
    const needle = searchKey(info.label.trim())
    const shown = kind.metrics.filter((_, i) => kind.keys[i].includes(needle))
    return glossarySections(shown, chosen).some((s) => s.described.some((m) => m.id === info.id))
  }
}

// D12 of the review: wherever a statistic's name is a doorway, G lands on its Glossary entry; where
// one has none, G is not offered.
describe('the Glossary door', () => {
  it('lands on an entry for every home title, hero figure, strip line and board column, in each league', () => {
    for (const id of LEAGUE_IDS) {
      const catalogue = catalogueFixture(LEAGUES[id])
      const byId = new Map(catalogue.map((m) => [m.id, m]))
      const landsInGlossary = glossaryLanding(catalogue)
      const columns = [tabOf('player', 'ALL'), tabOf('team', 'offense'), tabOf('team', 'defense')]
        .flatMap((tab) => CATEGORIES.flatMap((c) => categoryViews(catalogue, tab, c.id)))
        .flatMap((v) => (v.children ?? [v]).flatMap((shown) => shown.metrics))
      const surfaces = {
        title: BOARDS.map((b) => b.metric),
        hero: TILES,
        strip: [...OVERVIEW_SECTION.metrics, ...RATINGS_SECTION.metrics],
        column: [...new Set(columns)]
      }
      expect(surfaces.column.length).toBeGreaterThan(300)
      for (const [surface, metrics] of Object.entries(surfaces)) {
        const without: string[] = []
        for (const m of metrics) {
          const info = byId.get(m)!
          const lands = landsInGlossary(info)
          if (!lands) without.push(m)
          expect([id, m, doorsFor(info, null).some((d) => d.key === 'G')]).toEqual([id, m, lands])
        }
        expect([id, surface, without]).toEqual([id, surface, []])
      }
    }
  }, 60_000)

  it('is not offered for a statistic with no entry, and such a statistic the league lacks has no door', () => {
    const stored = { ...TS, tier: 'stored' } as MetricInfo
    expect(doorsFor(stored, jokic).map((d) => d.key)).toEqual(['L', 'C'])
    const unplaced = { ...TS, categories: [], unavailable: 'Not recorded for the WNBA.' }
    expect(doorsFor(unplaced as MetricInfo, jokic)).toEqual([])
  })
})
