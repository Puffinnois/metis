import { useEffect, useLayoutEffect, useRef } from 'react'
import { Search } from 'lucide-react'
import { Segmented, StatsSelect } from '@/components/stats/controls'
import { MetricCardBody } from '@/components/stats/MetricCard'
import { useScreenState } from '@/lib/stats/session'
import { familyLabel } from '@/lib/stats/format'
import { glossaryShown, placementLabel, primaryCategory } from '@/lib/stats/glossary'
import {
  STABILITY_LEVELS,
  STABILITY_WORDS,
  type GlossaryOrder,
  type StabilityLevel
} from '@/lib/stats/stability'
import type { MetricFamily, MetricInfo } from '@shared/stats/types'

/** The sources, in the order the reference lists them: a metric's family (D52). */
const FAMILIES: MetricFamily[] = [
  'traditional',
  'shooting',
  'indexes',
  'shots',
  'plays',
  'possessions',
  'on_court',
  'scoring',
  'composite',
  'box_composites',
  'ratings',
  'tracking',
  'hustle',
  'play_types',
  'matchups',
  'impact',
  'raptor',
  'darko',
  'availability'
]

/**
 * Every metric the screens show, by category and sub-group (D52) or search, with its sample, seasons
 * and source. A metric is described under its primary category; a category it also sits in names it
 * with a link there.
 */
export function StatsGlossary({
  catalogue,
  arrived = '',
  fresh = arrived !== '',
  onArrive = () => {},
  onScrolled = () => {}
}: {
  catalogue: MetricInfo[]
  /** The entry a statistic's doorway came for (T1910): marked, and scrolled to on arrival. */
  arrived?: string
  /** The arrival is not yet scrolled to: false once it was, so Back keeps the reader's scroll. */
  fresh?: boolean
  /** A new arrival: an entry reached by a link here, or '' when the reader asks something else. */
  onArrive?: (id: string) => void
  /** The arrival was scrolled to. */
  onScrolled?: () => void
}): React.JSX.Element {
  const [entity, setEntity] = useScreenState<'player' | 'team'>('glossary', 'entity', 'player')
  const [category, setCategory] = useScreenState<string>('glossary', 'category', '')
  const [family, setFamily] = useScreenState<MetricFamily | ''>('glossary', 'family', '')
  const [search, setSearch] = useScreenState('glossary', 'search', '')
  const [level, setLevel] = useScreenState<StabilityLevel | ''>('glossary', 'level', '')
  const [order, setOrder] = useScreenState<GlossaryOrder>('glossary', 'order', 'name')
  // Asking something else (a search, the other kind or any filter) leaves the arrival: the mark goes.
  const leaving =
    <T,>(set: (v: T) => void) =>
    (v: T): void => {
      if (arrived) onArrive('')
      set(v)
    }
  // An arrival scrolls to its entry once. Back or Forward to the Glossary later finds the mark still
  // there (it goes only with the reader's own change, above) but leaves the scroll the reader left,
  // which the shell restores.
  const scrolled = useRef(onScrolled)
  useLayoutEffect(() => {
    scrolled.current = onScrolled
  })
  const { categories, chosen, sections } = glossaryShown(catalogue, {
    entity,
    category,
    family,
    search,
    level,
    order
  })
  const count = new Set(sections.flatMap((s) => [...s.described, ...s.alsoHere])).size
  useEffect(() => {
    if (!arrived || !fresh) return
    // After the frame: the shell opens a page at its top, and the cards off screen are laid out
    // only when near (content-visibility), so the scroll waits for both. An entry not drawn yet (the
    // catalogue still read, a filter about to change) leaves the arrival unused: the next render
    // tries again, and only a scroll to the entry uses it up.
    const frame = requestAnimationFrame(() => {
      const entry = document.querySelector(`[data-glossary-entry="${CSS.escape(arrived)}"]`)
      if (!entry) return
      entry.scrollIntoView({ block: 'center' })
      scrolled.current()
    })
    return () => cancelAnimationFrame(frame)
  }, [arrived, fresh, count])
  // A link to an entry described under another category goes there with its name searched: an
  // arrival of its own, marked.
  const open = (m: MetricInfo): void => {
    setCategory(primaryCategory(m) ?? '')
    setSearch(m.label)
    onArrive(m.id)
  }
  return (
    <div className="flex flex-col gap-5 px-8 pt-[22px] pb-7">
      <header className="flex items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[28px] leading-none font-bold tracking-[-0.03em]">Glossary</h1>
          <div className="text-[13px] text-fg-2">
            {count} {entity} metrics · what each measures, its sample, the seasons it covers and how
            much it carries over
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Segmented
            label="Players or teams"
            value={entity}
            options={[
              { value: 'player', label: 'Players' },
              { value: 'team', label: 'Teams' }
            ]}
            onChange={leaving(setEntity)}
          />
          <StatsSelect
            title="Category"
            value={chosen}
            options={[
              { value: '', label: 'Every category' },
              ...categories.map((c) => ({ value: c.id, label: c.label }))
            ]}
            onChange={leaving(setCategory)}
          />
          <StatsSelect
            title="Source"
            value={family}
            options={[
              { value: '' as const, label: 'Every source' },
              ...FAMILIES.map((f) => ({ value: f, label: familyLabel(f) }))
            ]}
            onChange={leaving(setFamily)}
          />
          <StatsSelect
            title="Stability"
            value={level}
            options={[
              { value: '' as const, label: 'Any stability' },
              ...STABILITY_LEVELS.map((l) => ({ value: l, label: STABILITY_WORDS[l] }))
            ]}
            onChange={leaving(setLevel)}
          />
          <StatsSelect
            title="Order"
            value={order}
            options={[
              { value: 'name' as const, label: 'By name' },
              { value: 'stability' as const, label: 'Most stable first' }
            ]}
            onChange={setOrder}
          />
          <label className="flex h-7 w-[200px] items-center gap-[7px] rounded-[var(--lg-pill)] border border-line bg-panel px-2.5 text-fg-3">
            <Search className="size-3.5 shrink-0" />
            <input
              value={search}
              onChange={(e) => leaving(setSearch)(e.target.value)}
              placeholder="Search metrics"
              aria-label="Search metrics"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg outline-none"
            />
          </label>
        </div>
      </header>
      {sections.map((s) => (
        <section
          key={`${s.category.id}.${s.group.id}`}
          className="flex flex-col gap-3"
          data-glossary-section={`${s.category.id}.${s.group.id}`}
        >
          <div className="flex items-baseline gap-3">
            <h2 className="m-0 text-[15px] font-semibold text-fg">
              {s.category.label} › {s.group.label}
            </h2>
            <span className="text-[12px] text-fg-3">{s.group.definition}</span>
          </div>
          {s.described.length > 0 && (
            <div className="grid grid-cols-3 gap-4">
              {s.described.map((m) => (
                <article
                  key={m.id}
                  data-glossary-entry={m.id}
                  data-arrived={m.id === arrived ? '' : undefined}
                  aria-current={m.id === arrived ? 'true' : undefined}
                  // Over 800 cards: the ones off screen are laid out and painted only when scrolled to,
                  // which took the first open from 500 ms to under it (Stage 10 gate).
                  className="rounded-[var(--lg-radius)] bg-panel p-3.5 shadow-[0_0_0_1px_var(--line)] [contain-intrinsic-size:auto_300px] [content-visibility:auto] data-[arrived]:shadow-[0_0_0_2px_var(--cobalt)]"
                >
                  <MetricCardBody info={m} className="w-full" />
                </article>
              ))}
            </div>
          )}
          {s.alsoHere.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px] text-fg-2">
              <span className="text-fg-3">Also here, described under their own category:</span>
              {s.alsoHere.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => open(m)}
                  title={m.categories?.[0] ? placementLabel(m.categories[0]) : undefined}
                  className="cursor-pointer text-cobalt hover:underline"
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
      {sections.length === 0 && (
        <div className="py-16 text-center text-[13px] text-fg-3">No metric matches.</div>
      )}
    </div>
  )
}
