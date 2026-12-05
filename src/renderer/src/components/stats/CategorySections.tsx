import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Loading, Notes } from '@/components/stats/parts'
import { StatSections } from '@/components/stats/StatLines'
import { openAtFirst, valuedCount, type PageSection } from '@/lib/stats/categoryPage'
import type { SectionView } from '@/lib/stats/dashboard'
import { linesReasons, unsaid } from '@/lib/stats/pageTheme'
import { useOwnRow } from '@/lib/stats/useOwnRow'
import type { OutsideContext } from '@/lib/stats/player'
import { useStatsQuery } from '@/lib/stats/useStats'
import type { StatsQuery, StatsResult } from '@shared/stats/types'

const FRESH = { keepLast: false }
/** For a page with no own read: never asked, as `useOwnRow` reads nothing without its query. */
const NO_CONTEXT: OutsideContext = { rankedTeam: () => null, byPosition: false }

/**
 * A page's read of its subject alone, for a subject the pool answers without (`useOwnRow`): the
 * query for a section's metrics, what decides why they are missing, and how their lines are marked
 * once read.
 */
export interface OwnRead {
  query: (metrics: string[]) => StatsQuery
  context: OutsideContext
  /**
   * The section's lines marked from the pool with the subject's own row added: with the reason, or
   * with none established as not ranked and nothing said.
   */
  mark: (views: SectionView[], result: StatsResult, reason: string | null) => SectionView[]
}

/**
 * A category's tab on a page (D52): each section folds, and an open one asks for its own metrics, at
 * most 40, so a long category (Shooting, 16 sub-groups) costs a query a section opened, never all of
 * them at once. Every metric of the category is a click away, with no search.
 */
export function CategorySections({
  sections,
  subject,
  query,
  own,
  view,
  note,
  version
}: {
  sections: PageSection[]
  /** The player or team the page is about: the row whose values a section counts. */
  subject: string
  /** The query a section's metrics are read with: the player's position pool, the league's teams. */
  query: (metrics: string[]) => StatsQuery
  /** The subject's own read, where the pool may be cut without them (a college player's page). */
  own?: OwnRead
  /** The section's lines from the pool's answer. */
  view: (section: PageSection, result: StatsResult) => SectionView[]
  /** A note under an open section: who the percentiles are among. */
  note: (result: StatsResult) => string
  version: string | null
}): React.JSX.Element {
  const [open, setOpen] = useState(() => openAtFirst(sections))
  const toggle = (key: string): void =>
    setOpen((was) => {
      const next = new Set(was)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  return (
    <div className="flex flex-col gap-6">
      {sections.map((s) => (
        <section key={s.key} className="flex flex-col gap-3" data-page-section={s.key}>
          <button
            type="button"
            aria-expanded={open.has(s.key)}
            onClick={() => toggle(s.key)}
            className="flex cursor-pointer items-center gap-2 self-start text-left"
          >
            {open.has(s.key) ? (
              <ChevronDown className="size-4 text-fg-3" />
            ) : (
              <ChevronRight className="size-4 text-fg-3" />
            )}
            <span className="text-[15px] leading-none font-semibold tracking-[-0.01em]">
              {s.title}
            </span>
            <span className="text-[12px] text-fg-3">
              {s.metrics.length} {s.metrics.length === 1 ? 'metric' : 'metrics'}
            </span>
          </button>
          {open.has(s.key) && (
            <SectionBody
              section={s}
              subject={subject}
              query={query}
              own={own}
              view={view}
              note={note}
              version={version}
            />
          )}
        </section>
      ))}
    </div>
  )
}

function SectionBody({
  section,
  subject,
  query,
  own,
  view,
  note,
  version
}: {
  section: PageSection
  subject: string
  query: (metrics: string[]) => StatsQuery
  own?: OwnRead
  view: (section: PageSection, result: StatsResult) => SectionView[]
  note: (result: StatsResult) => string
  version: string | null
}): React.JSX.Element {
  const q = useMemo(() => query(section.metrics), [query, section.metrics])
  const { result: pool, error } = useStatsQuery(q, version, FRESH)
  const oq = useMemo(() => (own ? own.query(section.metrics) : null), [own, section.metrics])
  const {
    result,
    outside,
    reason,
    empty,
    error: ownError
  } = useOwnRow(pool, oq, subject, version, own?.context ?? NO_CONTEXT)
  // No row of their own: held, as the page says they played no games once its own read agrees.
  if (!result || empty) return <Loading error={error ?? ownError} />
  const valued = valuedCount(section, result, subject)
  const read = view(section, result)
  const views = outside && own ? own.mark(read, result, reason) : read
  // This line promises each missing figure its own reason only where every one has a reason from the
  // read and none is said once under the lines instead (D59).
  const below = views.some((v) => linesReasons(v.lines).length > 0)
  const unexplained = views.some((v) => v.lines.some((l) => l.value === '—' && l.missing === null))
  return (
    <div className="flex flex-col gap-3">
      {valued < section.metrics.length && (
        <p className="m-0 text-[12px] text-fg-3" data-section-valued={valued}>
          {valued} of {section.metrics.length} have a value here; the rest are not recorded for this
          league or scope{below || unexplained ? '.' : ', each with its reason.'}
        </p>
      )}
      {/* The section's head is the fold's button above, so its lines go untitled. */}
      <StatSections sections={views.map((v) => ({ ...v, title: '' }))} />
      <Notes
        notes={[
          // The subject's own row, read alone, is ranked among no one: who the ranks are among is moot.
          ...(outside ? [] : [note(result)]),
          ...unsaid(
            result.notes,
            views.flatMap((v) => v.lines)
          )
        ]}
      />
    </div>
  )
}
