import {
  CATEGORIES,
  placementParts,
  type Category,
  type CategoryGroup,
  type Placement
} from '@shared/stats/categories'
import { searchKey } from '@/lib/stats/leaderboard'
import { glossaryOrder, type GlossaryOrder, type StabilityLevel } from '@/lib/stats/stability'
import type { MetricFamily, MetricInfo } from '@shared/stats/types'

/**
 * Whether the Glossary has an entry for the statistic, the one its doorway's G lands on: a statistic
 * the screens show (not a stored part), described under its primary category. The Glossary describes
 * every such statistic there and nowhere else (`glossarySections`), and the door opens it on that
 * category with the statistic's name searched.
 */
export function glossaryEntry(info: MetricInfo): boolean {
  const primary = info.categories?.[0]
  return info.tier !== 'stored' && !!primary && placementParts(primary) !== null
}

/**
 * One sub-group of the Glossary (D52): the metrics described there, whose primary category it is, and
 * those it also holds, described under their primary category and named here with a link.
 */
export interface GlossarySection {
  category: Category
  group: CategoryGroup
  described: MetricInfo[]
  alsoHere: MetricInfo[]
}

/** "Shooting › Threes". */
export function placementLabel(p: Placement): string {
  const parts = placementParts(p)
  return parts ? `${parts.category.label} › ${parts.group.label}` : p
}

/** Where a metric sits, its primary category first: "Shooting › Threes, Offense › Shooting". */
export const placementsWords = (info: Pick<MetricInfo, 'categories'>): string =>
  (info.categories ?? []).map(placementLabel).join(', ')

/** The category a metric is described under. */
export const primaryCategory = (info: Pick<MetricInfo, 'categories'>): string | undefined =>
  info.categories?.[0]?.split('.')[0]

/** The categories that hold any of these metrics, in the registry's order, for the filter. */
export function categoriesOf(metrics: readonly Pick<MetricInfo, 'categories'>[]): Category[] {
  const held = new Set(metrics.flatMap((m) => (m.categories ?? []).map((p) => p.split('.')[0])))
  return (CATEGORIES as readonly Category[]).filter((c) => held.has(c.id))
}

/**
 * The Glossary's sections, in the registry's order of categories and sub-groups, empty ones left out.
 * With no category chosen every metric appears once, under its primary category; with one chosen,
 * every metric it holds appears in its sub-group, described there or linked to where it is. `metrics`
 * arrive in the order to show them (by name, or most stable first), which each section keeps.
 */
export function glossarySections(
  metrics: readonly MetricInfo[],
  category: string
): GlossarySection[] {
  const sections = new Map<string, GlossarySection>()
  const add = (p: Placement, m: MetricInfo, described: boolean): void => {
    const parts = placementParts(p)
    if (!parts) return
    let s = sections.get(p)
    if (!s) {
      s = { ...parts, described: [], alsoHere: [] }
      sections.set(p, s)
    }
    ;(described ? s.described : s.alsoHere).push(m)
  }
  for (const m of metrics) {
    const placed = m.categories ?? []
    if (!category) {
      if (placed[0]) add(placed[0], m, true)
      continue
    }
    const here = placed.find((p) => p.split('.')[0] === category)
    if (here) add(here, m, here === placed[0])
  }
  const order = (CATEGORIES as readonly Category[]).flatMap((c) =>
    c.groups.map((g) => `${c.id}.${g.id}`)
  )
  return [...sections.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([, s]) => s)
}

/** What the Glossary is asked: the kind, a category, a source, the words searched, a stability. */
export interface GlossaryAsk {
  entity: 'player' | 'team'
  category: string
  family: MetricFamily | ''
  search: string
  level: StabilityLevel | ''
  order: GlossaryOrder
}

/**
 * What the Glossary shows for what it is asked: the kind's categories, the category in force, and the
 * sections. One function for the screen and for the check that every doorway's G lands on an entry,
 * so the two cannot drift apart.
 */
export function glossaryShown(
  catalogue: readonly MetricInfo[],
  ask: GlossaryAsk
): { categories: Category[]; chosen: string; sections: GlossarySection[] } {
  const needle = searchKey(ask.search.trim())
  const ofEntity = catalogue.filter((m) => m.tier !== 'stored' && m.entity === ask.entity)
  const categories = categoriesOf(ofEntity)
  // A category the other kind has and this one lacks (Predictive for players) reads as every one.
  const chosen = categories.some((c) => c.id === ask.category) ? ask.category : ''
  const shown = glossaryOrder(
    ofEntity.filter(
      (m) =>
        (!ask.family || m.family === ask.family) &&
        (!needle || searchKey(`${m.label} ${m.short} ${m.description}`).includes(needle))
    ),
    ask.level,
    ask.order
  )
  return { categories, chosen, sections: glossarySections(shown, chosen) }
}

/** What a statistic's G door asks the Glossary (StatsApp's `openGlossary` with its name searched). */
export const glossaryAskFor = (info: MetricInfo): GlossaryAsk => ({
  entity: info.entity,
  category: primaryCategory(info)?.split('.')[0] ?? '',
  family: '',
  search: info.label,
  level: '',
  order: 'name'
})
