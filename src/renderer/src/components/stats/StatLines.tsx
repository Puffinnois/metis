import { MetricHover, StabilityMark } from '@/components/stats/MetricCard'
import type { SectionView, StatLine } from '@/lib/stats/dashboard'
import { heatColor } from '@/lib/stats/format'
import { barTone, BELOW_SAMPLE, belowSample, linesReasons } from '@/lib/stats/pageTheme'
import { cn } from '@/lib/utils'
import { growDelay, useReveal } from '@/lib/motion'

/** A bar's fill growing once on its page's first reveal (T1908), or drawn at its width at once. */
function useGrow(surface: string | null): { key: number; className?: string; delay?: string } {
  const { place, since, key } = useReveal(surface)
  return place === null ? { key } : { key, className: 'm-grow', delay: growDelay(place, since) }
}

/** A track, a fill to the percentile, the number in a pill. */
export function PercentileBar({
  percentile,
  neutral = false,
  reveal = 'bars'
}: {
  /** 0–100. */
  percentile: number
  neutral?: boolean
  /** The surface it grows with on its page's first reveal; null: never. */
  reveal?: string | null
}): React.JSX.Element {
  const grow = useGrow(reveal)
  const n = Math.round(percentile)
  const color = heatColor(n / 100, neutral)
  const strong = !neutral && Math.abs(n - 50) > 18
  return (
    <div className="relative h-[22px]" role="img" aria-label={`${n} percentile`}>
      <div className="absolute inset-x-0 top-[10px] h-[2px] rounded-[1px] bg-line" />
      <div
        key={grow.key}
        className={cn('absolute top-[9px] left-0 h-1 rounded-[2px]', grow.className)}
        style={
          { width: `${n}%`, background: color, '--m-delay': grow.delay } as React.CSSProperties
        }
      />
      <div
        className="absolute top-0 h-[22px] w-[26px] rounded-[11px] text-center font-mono text-[11px] leading-[22px] font-semibold"
        style={{
          left: `calc(${n}% - 13px)`,
          // A neutral pill is quiet: panel fill, ink text, since white on grey would be too faint.
          background: neutral ? 'var(--panel-2)' : color,
          boxShadow: neutral ? '0 0 0 1px var(--line), 0 0 0 3px var(--panel)' : undefined,
          color: strong ? '#fff' : 'var(--fg)'
        }}
      >
        {n}
      </div>
    </div>
  )
}

/**
 * The team and player pages' bar (T1906): the boards' look, in tokens only. `PercentileBar` above
 * stays for Compare, which is not those pages'.
 */
export function GlanceBar({
  percentile,
  neutral,
  reveal = 'bars'
}: {
  percentile: number
  neutral: boolean
  /** The surface it grows with on its page's first reveal; null: never (the peek, which is instant). */
  reveal?: string | null
}): React.JSX.Element {
  const grow = useGrow(reveal)
  const n = Math.round(percentile)
  const tone = barTone(n, neutral)
  const fill = tone === 'good' ? 'var(--good)' : tone === 'bad' ? 'var(--bad)' : 'var(--fg-3)'
  return (
    <span
      role="img"
      aria-label={`${n} percentile`}
      data-bar-tone={tone}
      className="relative block h-2.5 rounded-[5px] bg-panel-2 shadow-[inset_0_0_0_1px_var(--line)]"
    >
      <span
        key={grow.key}
        className={cn('absolute inset-y-0 left-0 rounded-[5px]', grow.className)}
        style={
          {
            width: `${n}%`,
            backgroundColor: fill,
            backgroundImage: 'var(--lg-gloss)',
            '--m-delay': grow.delay
          } as React.CSSProperties
        }
      />
      <span
        className={cn(
          'absolute top-1/2 flex h-5 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[10px] px-1 font-mono text-[11px] font-semibold',
          tone === 'mid'
            ? 'bg-panel text-fg shadow-[0_0_0_1px_var(--line),0_0_0_3px_var(--panel)]'
            : 'text-on-pos shadow-[0_0_0_2px_var(--panel)]'
        )}
        style={{
          left: `${Math.min(97, Math.max(3, n))}%`,
          ...(tone !== 'mid' && { backgroundColor: fill, backgroundImage: 'var(--lg-gloss)' })
        }}
      >
        {n}
      </span>
    </span>
  )
}

function Line({
  line,
  quiet = false
}: {
  line: StatLine
  /** The section says its reasons once below (`linesReasons`): this line keeps its own on hover only. */
  quiet?: boolean
}): React.JSX.Element {
  const label = (
    <span
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focusable so a keyboard opens the statistic's card, as the pointer does on hover.
      tabIndex={0}
      className={cn(
        'flex min-w-0 cursor-default items-center gap-1.5 text-[12.5px] text-fg-2 outline-none',
        // Greyed only where the figure is missing: a value beside a reason (not ranked) is a figure.
        line.missing && line.value === '—' && 'text-fg-3'
      )}
    >
      <span className="truncate">{line.label}</span>
      {line.info && <StabilityMark info={line.info} className="text-fg-3" />}
    </span>
  )
  return (
    <div
      className="grid h-[34px] grid-cols-[minmax(150px,1fr)_76px_minmax(110px,150px)_64px] items-center gap-3.5 border-t border-line-2"
      data-metric={line.metric}
    >
      {line.info ? (
        <MetricHover info={line.info} missing={line.missing}>
          {label}
        </MetricHover>
      ) : (
        label
      )}
      <span
        title={line.title || undefined}
        className={cn(
          'text-right font-mono text-[12.5px] font-medium tabular-nums',
          line.value === '—' && 'text-fg-3'
        )}
      >
        {line.value}
      </span>
      {line.percentile !== null ? (
        <>
          <div className="px-[13px]">
            <GlanceBar
              percentile={line.percentile}
              neutral={line.neutral ?? line.info?.direction === 'neutral'}
            />
          </div>
          <span className="text-right text-[11.5px] whitespace-nowrap text-fg-2">
            {line.rank ?? ''}
          </span>
        </>
      ) : belowSample(line) ? (
        // Under the sample: the value kept, an empty track in the bar's place, the reason on hover
        // and once under the section.
        <>
          <div className="px-[13px]">
            <EmptyTrack />
          </div>
          <span />
        </>
      ) : line.info?.unranked && line.value !== '—' && !line.missing ? (
        // (With a reason, a player outside the pool, it says it in the slot below instead.)
        // No percentile by design (`MetricDef.unranked`): no bar, the rank kept.
        <>
          <div />
          <span className="text-right text-[11.5px] whitespace-nowrap text-fg-2">
            {line.rank ?? ''}
          </span>
        </>
      ) : (
        // One line in the row's own height, the rest on hover: a long reason (the college leagues'
        // BPM, VORP and plus-minus) wrapped here and ran over the rows below. The label's card says it
        // whole too, for the keyboard.
        <span
          title={line.missing ?? undefined}
          className="col-span-2 min-w-0 truncate px-[13px] text-[11.5px] text-fg-3"
        >
          {/* Quiet: the reason said under the section, its own kept for the pointer and the screen reader. */}
          {quiet ? <span className="sr-only">{line.missing}</span> : (line.missing ?? '')}
        </span>
      )}
    </div>
  )
}

/** The bar's track with no fill: a line under the qualifying sample, its reason on hover. */
export function EmptyTrack(): React.JSX.Element {
  return (
    <span
      title={BELOW_SAMPLE}
      data-below-sample=""
      className="block h-2.5 rounded-[5px] bg-panel-2 shadow-[inset_0_0_0_1px_var(--line)]"
    />
  )
}

/**
 * What a group of lines says once under it (D59): the reason its missing lines share, and the empty
 * track's meaning when any line is under the sample.
 */
export function GroupNotes({
  lines,
  className
}: {
  lines: readonly StatLine[]
  className?: string
}): React.JSX.Element | null {
  const reasons = linesReasons(lines)
  if (reasons.length === 0 && !lines.some(belowSample)) return null
  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <GroupReasons reasons={reasons} />
      <BelowSampleNote lines={lines} />
    </div>
  )
}

/** A group's reasons, each once (`groupReasons`), under its figures. */
export function GroupReasons({
  reasons,
  className
}: {
  reasons: readonly string[]
  className?: string
}): React.JSX.Element | null {
  if (reasons.length === 0) return null
  return (
    <>
      {reasons.map((r) => (
        <p key={r} className={cn('m-0 text-[11.5px] text-fg-3', className)} data-shared-reason="">
          {r}
        </p>
      ))}
    </>
  )
}

/** Said once under a strip or a section with any line under the sample. */
export function BelowSampleNote({
  lines,
  className
}: {
  lines: readonly StatLine[]
  className?: string
}): React.JSX.Element | null {
  if (!lines.some(belowSample)) return null
  return (
    <p className={cn('m-0 text-[11.5px] text-fg-3', className)}>
      An empty track: {BELOW_SAMPLE.toLowerCase()}.
    </p>
  )
}

/** A titled list of stat lines: the value, its percentile and its rank. */
export function StatSection({ section }: { section: SectionView }): React.JSX.Element {
  const quiet = linesReasons(section.lines).length > 0
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="lg-display m-0 text-[16px] leading-none">{section.title}</h2>
        {section.note && (
          <span className="text-right text-[11.5px] leading-none text-fg-3">{section.note}</span>
        )}
      </div>
      <div className="flex flex-col border-b border-line-2">
        {section.lines.map((l) => (
          <Line key={l.metric} line={l} quiet={quiet} />
        ))}
      </div>
      <GroupNotes lines={section.lines} />
    </section>
  )
}

/** Sections in two columns, as far as the window allows. */
export function StatSections({ sections }: { sections: SectionView[] }): React.JSX.Element {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(480px,1fr))] items-start gap-x-10 gap-y-7">
      {sections.map((s) => (
        <StatSection key={s.title} section={s} />
      ))}
    </div>
  )
}
