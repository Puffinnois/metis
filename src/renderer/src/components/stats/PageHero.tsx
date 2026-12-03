import { MetricHover, StabilityMark } from '@/components/stats/MetricCard'
import { GlanceBar } from '@/components/stats/StatLines'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { PictureOver } from '@/components/pictures/Picture'
import type { StatLine } from '@/lib/stats/dashboard'
import { usePageColours } from '@/lib/stats/pageTheme'
import type { ResultCard } from '@/lib/stats/team'
import { density, usePictures } from '@/lib/picturesState'
import type { ColourPair } from '@/lib/teamTheme'
import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import { pictureAddress, pictureSizeFor } from '@shared/pictures'
import { useEffect, useRef } from 'react'

/**
 * A team's or a player's page in the team's colours (D56): the root that carries the team's tokens,
 * which `assets/pages.css` turns into the page's surfaces, accent and hero band.
 */
export function TeamPage({
  pair,
  className,
  children
}: {
  pair: ColourPair
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const style = usePageColours(pair)
  return (
    <div data-team-page="" className={cn('bg-paper text-fg', className)} style={style}>
      {children}
    </div>
  )
}

/** The row over the band: the team's switcher, Compare and the scope, on the page's panel. */
export function PageToolbar({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-h-[46px] flex-wrap items-center gap-2 border-b border-line bg-panel px-8 py-2">
      {children}
    </div>
  )
}

/**
 * The band at the top of the page (the boards' hero): a picture, a kicker, the name in the league's
 * display type with the favourite's star, a line of facts, and the headline numbers on the right. The
 * code or the number is set huge behind it, faint.
 */
export function PageHero({
  ghost,
  media,
  kicker,
  title,
  star,
  sub,
  aside,
  align = 'center'
}: {
  ghost?: string | null
  media: React.ReactNode
  kicker?: React.ReactNode
  title: string
  star?: React.ReactNode
  sub?: React.ReactNode
  aside?: React.ReactNode
  /** A portrait stands on the band's foot; a logo is centred. */
  align?: 'center' | 'end'
}): React.JSX.Element {
  return (
    <header
      data-page-hero=""
      className={cn('page-hero px-8', align === 'end' ? 'pt-[22px]' : 'pt-7 pb-[26px]')}
    >
      {ghost && (
        <div
          aria-hidden="true"
          className="page-ghost lg-display top-[-66px] right-[320px] text-[330px] max-[1199px]:right-[120px]"
        >
          {ghost}
        </div>
      )}
      <div aria-hidden="true" className="page-hero-light" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[26%] bg-[linear-gradient(105deg,transparent_15%,rgb(255_255_255/0.22)_50%,transparent_85%)]"
        style={{
          display: 'var(--lg-hero-sheen)',
          opacity: 'var(--motion-travel)',
          animation: 'lg-sheen var(--motion-chart) var(--motion-ease-out) 160ms 1 both'
        }}
      />
      <div
        className={cn(
          'relative flex flex-wrap gap-[26px]',
          align === 'end' ? 'items-end' : 'items-center'
        )}
      >
        {media}
        <div
          className={cn(
            'flex min-w-0 flex-[1_1_340px] flex-col gap-1.5',
            align === 'end' && 'pb-[22px]'
          )}
        >
          {kicker && (
            <div className="lg-display flex flex-wrap items-center gap-2.5 text-[15px] leading-none text-fg-2">
              {kicker}
            </div>
          )}
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="lg-display m-0 min-w-0 text-[56px] leading-[0.95] max-[1199px]:text-[44px]">
              {title}
            </h1>
            {star && <span className="page-hero-chip">{star}</span>}
          </div>
          {sub && <div className="text-[13px] leading-[1.4] text-fg-2">{sub}</div>}
        </div>
        {aside && <div className={cn(align === 'end' && 'pb-[22px]')}>{aside}</div>}
      </div>
    </header>
  )
}

/** A big number on the band with its label under it, and a note (a percentile) under that. */
export function HeroNumber({
  value,
  label,
  note,
  title,
  size = 'lg'
}: {
  value: string
  label: string
  note?: React.ReactNode
  title?: string
  size?: 'lg' | 'xl'
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-start gap-[3px]" title={title || undefined}>
      <span
        className={cn(
          'lg-display leading-[0.9] tabular-nums',
          size === 'xl' ? 'text-[84px] max-[1199px]:text-[64px]' : 'text-[50px]'
        )}
      >
        {value}
      </span>
      <span className="lg-display text-[13px] leading-none text-fg-2">{label}</span>
      {note}
    </div>
  )
}

/**
 * A player's picture on the band: the photo cut out over a glow of the team's colour, standing on the
 * band's foot. Without a photo (pictures off, or none published) the initials' disc stands in.
 */
export function PlayerPortrait({
  league,
  playerId,
  name,
  color
}: {
  league: LeagueId
  playerId: string
  name: string
  color?: string | null
}): React.JSX.Element {
  const { on } = usePictures()
  const src = on ? pictureAddress('player', league, playerId, pictureSizeFor(236, density())) : null
  return (
    <div
      role="img"
      aria-label={name}
      data-picture="portrait"
      className="relative flex h-[182px] w-[236px] flex-none items-end justify-center"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-[22px] bottom-[-40px] h-[200px] rounded-full"
        style={{ background: 'color-mix(in oklab, var(--team) 45%, transparent)' }}
      />
      <PictureOver
        src={src}
        fallback={
          <span className="relative mb-6">
            <PlayerHeadshot league={league} playerId={null} name={name} size={132} color={color} />
          </span>
        }
        imgClassName="relative h-[172px] w-[236px] object-cover object-top"
      />
    </div>
  )
}

/**
 * The page's summary above its tabs (the boards' "At a glance"): each line's value, its percentile as
 * a bar and its rank, in as many columns as the window holds.
 */
export function GlanceStrip({
  title,
  note,
  lines
}: {
  title: string
  note?: string
  lines: StatLine[]
}): React.JSX.Element {
  return (
    <section
      aria-label={title}
      data-glance=""
      className="border-b border-line bg-panel px-8 pt-[18px] pb-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-3">
        <h2 className="lg-display m-0 text-[16px] leading-none">{title}</h2>
        {note && <span className="text-[12px] text-fg-3">{note}</span>}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-x-[30px] gap-y-3.5">
        {lines.map((l) => (
          <GlanceLine key={l.metric} line={l} />
        ))}
      </div>
    </section>
  )
}

function GlanceLine({ line }: { line: StatLine }): React.JSX.Element {
  const label = (
    <span
      tabIndex={0}
      className="flex min-w-0 cursor-default items-center gap-1.5 text-fg-2 outline-none"
    >
      <span className="truncate">{line.label}</span>
      {line.info && <StabilityMark info={line.info} className="text-fg-3" />}
    </span>
  )
  const neutral = line.neutral ?? line.info?.direction === 'neutral'
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-metric={line.metric}>
      <div className="flex min-w-0 items-baseline gap-2">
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
            'ml-auto font-mono font-semibold tabular-nums',
            line.value === '—' && 'text-fg-3'
          )}
        >
          {line.value}
        </span>
      </div>
      {line.percentile !== null ? (
        <div className="grid grid-cols-[minmax(0,1fr)_52px] items-center gap-2.5">
          <GlanceBar percentile={line.percentile} neutral={neutral} />
          <span className="text-right text-[12px] whitespace-nowrap text-fg-3">
            {line.rank ?? ''}
          </span>
        </div>
      ) : (
        <span title={line.missing ?? undefined} className="h-5 truncate text-[11.5px] text-fg-3">
          {line.missing ??
            (line.value !== '—' && !line.info?.unranked ? 'Below the qualifying sample' : '')}
        </span>
      )}
    </div>
  )
}

/**
 * The season's games as cards (the boards' results strip): the result's letter in green or red, the
 * score, the opponent and the day, each edged along its top in the result's colour; a game still to
 * come reads "Next". It opens at the latest games.
 */
export function ResultsStrip({
  cards,
  onOpenGame
}: {
  cards: ResultCard[]
  onOpenGame: (id: string) => void
}): React.JSX.Element | null {
  const strip = useRef<HTMLDivElement | null>(null)
  const latest = cards.at(-1)?.key
  useEffect(() => {
    if (strip.current) strip.current.scrollLeft = strip.current.scrollWidth
  }, [latest])
  if (cards.length === 0) return null
  return (
    <section
      aria-label="Results"
      className="flex items-center gap-3 border-b border-line px-8 py-3.5"
    >
      <span className="lg-display rotate-180 text-[13px] leading-none text-fg-3 [writing-mode:vertical-rl]">
        Results
      </span>
      <div
        ref={strip}
        role="list"
        aria-label="Results"
        className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]"
      >
        {cards.map((c) => {
          const tone = c.result === 'W' ? 'good' : c.result === 'L' ? 'bad' : null
          return (
            <button
              key={c.key}
              type="button"
              role="listitem"
              title={`Open this game${c.score ? `: ${c.score}` : ''}`}
              onClick={() => onOpenGame(c.key)}
              data-result={c.result ?? 'next'}
              className="flex w-[66px] shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-[min(var(--lg-radius),6px)] border border-line bg-panel pt-[7px] pb-1.5 hover:bg-hover"
              style={{
                boxShadow: `inset 0 3px 0 ${tone ? `var(--${tone})` : 'var(--line)'}`
              }}
            >
              <span
                className={cn(
                  'lg-display text-[17px] leading-none',
                  tone === 'good' && 'text-good',
                  tone === 'bad' && 'text-bad',
                  !tone && 'text-fg-3'
                )}
              >
                {c.result ?? 'Next'}
              </span>
              <span className="font-mono text-[11px] leading-none whitespace-nowrap">
                {c.score ? c.score.replace(/^[WL] /, '').replace(/ \d?OT$/, '') : '—'}
              </span>
              <span className="text-[11px] leading-none whitespace-nowrap text-fg-2">
                {c.opponent}
              </span>
              <span className="font-mono text-[10px] leading-none text-fg-3">{c.date}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
