import { useRef, useState } from 'react'
import { HoverCard } from 'radix-ui'
import { familyLabel, kindLabel, sinceText } from '@/lib/stats/format'
import { placementsWords } from '@/lib/stats/glossary'
import {
  STABILITY_BARS,
  STABILITY_WORDS,
  stabilityLevel,
  stabilityLines,
  stabilityTitle
} from '@/lib/stats/stability'
import { cn } from '@/lib/utils'
import { currentLeague, seasonLabel } from '@/lib/stats/league'
import { gamesShareWords } from '@shared/leagues'
import type { MetricInfo } from '@shared/stats/types'

const sampleWords = (info: MetricInfo): string => {
  const league = currentLeague()
  // A count per game played with the games rule (D43, `madePerGame`): the colleges' rate categories.
  if (info.minPerGame !== undefined) {
    const share = gamesShareWords(league)
    const games = share ? ` in ${share} of the team's games` : ''
    const note = league.madePerGame ? `, ${league.madePerGame.note}` : ''
    return `${info.minPerGame} ${info.qualifyLabel} per game${games} to qualify${note}`
  }
  if (!info.minSample) return info.sampleLabel
  // A minimum in minutes is stated in the minimums' game length: 1,000 is 833 in a 40-minute league.
  const scale = info.qualifyLabel === 'minutes' ? league.gameMinutes / league.minimumsMinutes : 1
  const min = Math.round(info.minSample * scale).toLocaleString('en-US')
  const base = league.minimumsGames
  const note = league.minimumsNote ? `, ${league.minimumsNote}` : ''
  // The per-game leaders qualify on games alone: the NBA's count (D33), or the league's share (D43).
  const share = gamesShareWords(league)
  if (info.qualifyBy === 'games' && share)
    return `${share} of the team's games to qualify, the league's own rule`
  if (info.qualifyBy === 'games')
    return `${min} games of ${base} to qualify, the NBA's minimum${note}`
  // In a league with its own games rule (the college leagues), a minimum of the NBA's says so too.
  const nba = info.qualifyBy || share ? `, the NBA's minimum${note}` : ''
  return `${min} ${info.qualifyLabel} over ${base} games to qualify${nba}`
}

const whoWords = (info: MetricInfo): string => {
  if (info.entity === 'player') return 'Players'
  return info.side === 'defense' ? 'Team defense' : 'Team offense'
}

const sinceWords = (info: MetricInfo): string =>
  sinceText(info, seasonLabel, currentLeague().currentSeason(new Date()))

/**
 * Three bars filled by how much the metric carries over from one season to the next (Plan T1006):
 * three high, two medium, one low, none not measured. Beside every column head that shows a metric.
 */
export function StabilityMark({
  info,
  className
}: {
  info: MetricInfo
  className?: string
}): React.JSX.Element {
  const level = stabilityLevel(info)
  const filled = STABILITY_BARS[level]
  return (
    // Hidden from screen readers, which would read it into every column head's name: the card the
    // head opens says the same in words.
    <span
      aria-hidden="true"
      title={stabilityTitle(info)}
      data-stability={level}
      data-stability-words={STABILITY_WORDS[level]}
      className={cn('inline-flex shrink-0 items-end gap-[1.5px]', className)}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn(
            'w-[2.5px] rounded-[1px]',
            i < filled ? 'bg-current' : 'bg-current opacity-25',
            level === 'none' && 'opacity-25'
          )}
          style={{ height: `${4 + i * 2.5}px` }}
        />
      ))}
    </span>
  )
}

/**
 * A metric's short label with its stability mark, for a table's column head; hover for the card. A
 * metric the catalogue does not have reads its id. `label` keeps a table's own head ("ELO").
 */
export function MetricHead({
  id,
  info,
  missing,
  label
}: {
  id: string
  info: MetricInfo | undefined
  missing?: string | null
  label?: string
}): React.JSX.Element {
  if (!info) return <>{label ?? id}</>
  return (
    <MetricHover info={info} missing={missing}>
      <span className="inline-flex cursor-default items-center gap-1" data-metric-head={info.id}>
        {label ?? info.short}
        <StabilityMark info={info} />
      </span>
    </MetricHover>
  )
}

/** The catalogue entry of a metric. */
export function MetricCardBody({
  info,
  missing,
  className = 'w-[300px]'
}: {
  info: MetricInfo
  /** Why the column is empty in this scope, if it is. */
  missing?: string | null
  className?: string
}): React.JSX.Element {
  return (
    <div className={cn('flex flex-col gap-2 text-[12px] leading-[1.4] text-fg-2', className)}>
      <div className="flex items-baseline justify-between gap-2">
        {/* The plain name with its abbreviation (T1910): a page that shows one finds the other here. */}
        <span className="min-w-0">
          <span className="text-[13.5px] font-semibold text-fg">{info.label}</span>
          {info.short && info.short !== info.label && (
            <span className="ml-1.5 font-mono text-[11px] text-fg-3" data-metric-short="">
              {info.short}
            </span>
          )}
        </span>
        <span className="shrink-0 rounded-[4px] bg-cobalt-soft px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-cobalt">
          {familyLabel(info.family)}
        </span>
      </div>
      <p className="m-0 text-fg">{info.description}</p>
      {missing && <p className="m-0 text-warn">{missing}</p>}
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
        <dt className="text-fg-3">For</dt>
        <dd className="m-0">{whoWords(info)}</dd>
        {info.categories?.length ? (
          <>
            <dt className="text-fg-3">In</dt>
            <dd className="m-0" data-testid="metric-categories">
              {placementsWords(info)}
            </dd>
          </>
        ) : null}
        <dt className="text-fg-3">Kind</dt>
        <dd className="m-0">{kindLabel(info.kind)}</dd>
        <dt className="text-fg-3">Sample</dt>
        <dd className="m-0">{sampleWords(info)}</dd>
        <dt className="text-fg-3">Since</dt>
        <dd className="m-0">{sinceWords(info)}</dd>
        <dt className="text-fg-3">Source</dt>
        <dd className="m-0">{info.sources.join(', ')}</dd>
        <dt className="flex items-center gap-1 text-fg-3">
          Stability <StabilityMark info={info} />
        </dt>
        <dd className="m-0" data-testid="stability-lines">
          {stabilityLines(info).map((line) => (
            <div key={line}>{line}</div>
          ))}
        </dd>
      </dl>
    </div>
  )
}

/** Hovering `children` (a column head) shows the metric's card. */
export function MetricHover({
  info,
  missing,
  children
}: {
  info: MetricInfo
  missing?: string | null
  children: React.ReactNode
}): React.JSX.Element {
  // A press on the head (a sort) closes the card and keeps it shut until the pointer leaves: the sort
  // runs while the button is down and may move the head under a still pointer, and Chromium sends no
  // boundary events while a button is held, so nothing else would cancel the card's open delay.
  // Enter or Space on a focused name is the same press by key: on a statistic's doorway (T1910) it
  // opens the doorway card, and the two cards are never on screen together. The focus given back when
  // that card closes keeps this one shut until the focus leaves. While a doorway card is open this
  // one stays shut whatever the pointer does: a pointer that leaves the name for the doorway card and
  // comes back over the name would otherwise open it over the doors.
  const [open, setOpen] = useState(false)
  const pressed = useRef(false)
  const press = (): void => {
    pressed.current = true
    setOpen(false)
  }
  return (
    <HoverCard.Root
      openDelay={350}
      closeDelay={80}
      open={open}
      onOpenChange={(next) =>
        setOpen(next && !pressed.current && !document.querySelector('[data-door-content]'))
      }
    >
      <HoverCard.Trigger
        asChild
        onPointerDown={press}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') press()
        }}
        onPointerLeave={() => (pressed.current = false)}
        onBlur={(e) => {
          // The focus going into the doorway card is not leaving: it comes back on Escape.
          const to = e.relatedTarget as Element | null
          if (!to?.closest('[data-door-content]')) pressed.current = false
        }}
      >
        {children}
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          align="center"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 rounded-[10px] bg-panel p-3 shadow-[0_0_0_1px_var(--line),0_10px_28px_rgba(0,0,0,0.18)]"
        >
          <MetricCardBody info={info} missing={missing} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  )
}
