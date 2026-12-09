import { MetricHover, StabilityMark } from '@/components/stats/MetricCard'
import { EmptyTrack, GlanceBar, GroupNotes } from '@/components/stats/StatLines'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { PictureOver } from '@/components/pictures/Picture'
import type { StatLine } from '@/lib/stats/dashboard'
import { belowSample, linesReasons, usePageColours } from '@/lib/stats/pageTheme'
import type { ResultCard } from '@/lib/stats/team'
import { density, usePictures } from '@/lib/picturesState'
import type { ColourPair } from '@/lib/teamTheme'
import { cn } from '@/lib/utils'
import { linkRest } from '@/lib/linkRest'
import { useLeague } from '@/lib/stats/league'
import type { LeagueId } from '@shared/leagues'
import { pictureAddress, pictureSizeFor } from '@shared/pictures'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { heroArrival, takeCarried, useReveal, useVisit, type Carried } from '@/lib/motion'
import { RollingFigure } from '@/components/stats/RollingFigure'
import { MetricDoor } from '@/components/stats/Doorway'
import type { DoorSubject } from '@/lib/stats/doorway'
import type { MetricInfo } from '@shared/stats/types'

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

/**
 * The row over the band: the team's switcher, Compare and the scope, on the page's panel. It comes
 * after the band in the page's order, so a screen reader meets the page's name first, and is drawn
 * above it (`order-first`, in the page's column).
 */
export function PageToolbar({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="order-first flex min-h-[46px] flex-wrap items-center gap-2 border-b border-line bg-panel px-8 py-2">
      {children}
    </div>
  )
}

/**
 * Whether the band's big faint code or number lies under any of its text, by the glyphs' boxes (the
 * line box of a 330px figure is mostly air above and below the ink).
 */
function ghostUnderText(band: HTMLElement): boolean {
  const ghost = band.querySelector('.page-ghost')
  if (!ghost) return false
  const boxes = (node: Node): DOMRect[] => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return [...range.getClientRects()]
  }
  const glyphs = boxes(ghost).map((g) => ({
    left: g.left + g.width * 0.06,
    right: g.right - g.width * 0.06,
    top: g.top + g.height * 0.2,
    bottom: g.bottom - g.height * 0.12
  }))
  const walk = document.createTreeWalker(band, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim() || n.parentElement?.closest('[aria-hidden="true"]')) continue
    for (const t of boxes(n))
      for (const g of glyphs)
        if (t.left < g.right && g.left < t.right && t.top < g.bottom && g.top < t.bottom)
          return true
  }
  return false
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
  // One sweep of light when the page is opened by the pointer (or at launch); none on a key, a return
  // or a tab change, which keeps the hero mounted (T1908).
  const sweep = useReveal('hero')
  // The faint code or number stays out from under the text: where the window puts them together it
  // is not drawn (kept in the layout, so the check goes on as the band changes).
  const band = useRef<HTMLElement | null>(null)
  const [ghostClear, setGhostClear] = useState(true)
  useEffect(() => {
    const el = band.current
    if (!ghost || !el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setGhostClear(!ghostUnderText(el)))
    watch.observe(el)
    for (const child of el.querySelectorAll(':scope > .relative > *')) watch.observe(child)
    return () => watch.disconnect()
  }, [ghost, title])
  // The hero's arrival, once a visit, when the band is first laid out in it: the pressed row's picture
  // travels here, or the picture settles in place (T1908, lib/motion.ts).
  const visit = useVisit()
  const live = sweep.place !== null
  // The carry is taken once a visit and kept, so the effect run twice (StrictMode) comes out as once:
  // its cleanup ends the arrival completely (the travelling copy removed, the picture shown, every
  // class, listener and timer gone) and the second run starts it again with the same carry. The
  // cleanup also runs when the next visit's arrival starts and when the hero goes.
  const carry = useRef<{ visit: number; c: Carried | null }>({ visit: 0, c: null })
  useLayoutEffect(() => {
    if (carry.current.visit !== visit.id) carry.current = { visit: visit.id, c: takeCarried() }
    if (!band.current) return
    return heroArrival(band.current, live, carry.current.c)
  }, [visit.id, live])
  return (
    <header
      ref={band}
      data-page-hero=""
      data-align={align}
      className={cn('page-hero px-8', align === 'end' ? 'pt-[22px]' : 'pt-7 pb-[26px]')}
    >
      {ghost && (
        <div
          aria-hidden="true"
          data-ghost-clear={ghostClear}
          className={cn(
            'page-ghost lg-display top-[-66px] right-[320px] text-[330px] max-[1199px]:right-[120px]',
            !ghostClear && 'invisible'
          )}
        >
          {ghost}
        </div>
      )}
      <div aria-hidden="true" className="page-hero-light" />
      {sweep.place !== null && (
        <div
          key={sweep.key}
          aria-hidden="true"
          data-hero-sweep=""
          className="pointer-events-none absolute inset-y-0 left-0 w-[26%] bg-[linear-gradient(105deg,transparent_15%,rgb(255_255_255/0.22)_50%,transparent_85%)]"
          style={{
            display: 'var(--lg-hero-sheen)',
            opacity: 'var(--motion-travel)',
            animation:
              'lg-sheen var(--motion-chart) var(--motion-ease-out) var(--motion-base) 1 both'
          }}
        />
      )}
      <div
        className={cn(
          'relative flex flex-wrap gap-[26px]',
          align === 'end' ? 'items-end' : 'items-center'
        )}
      >
        {media}
        <div
          data-hero-text=""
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
            <h1
              key={sweep.key}
              className={cn(
                sweep.place !== null && 'm-settle',
                'lg-display m-0 min-w-0 text-[56px] leading-[0.95] max-[1199px]:text-[44px]',
                // A long name steps down a size where the window is narrower than the boards'.
                title.length > 18 && 'max-[1439px]:text-[44px]'
              )}
            >
              {title}
            </h1>
            {star && <span className="page-hero-chip">{star}</span>}
          </div>
          {sub && <div className="text-[13px] leading-[1.4] text-fg-2">{sub}</div>}
        </div>
        {aside && (
          <div data-hero-aside="" className={cn(align === 'end' && 'pb-[22px]')}>
            {aside}
          </div>
        )}
      </div>
    </header>
  )
}

/**
 * A percentile or a margin on the band, in green or red where it is good or bad. On the team's fill a
 * coloured ink would not hold, so the chip is the page's panel, where green and red keep their contrast.
 */
export function ToneChip({
  tone,
  children
}: {
  tone: 'good' | 'bad' | 'mid'
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      data-tone={tone}
      className={cn(
        'page-tone-chip w-fit rounded-[4px] px-1.5 py-[3px] font-mono text-[11.5px] leading-none font-semibold',
        tone === 'good' && 'text-good',
        tone === 'bad' && 'text-bad'
      )}
    >
      {children}
    </span>
  )
}

/** A big number on the band with its label under it, and a note (a percentile) under that. */
export function HeroNumber({
  value,
  label,
  note,
  title,
  size = 'lg',
  scope,
  info,
  door = null
}: {
  value: string
  label: string
  note?: React.ReactNode
  title?: string
  size?: 'lg' | 'xl'
  /** The scope it is read in: given, the figure rolls with the page's first reveal, once (T1908). */
  scope?: string
  /** The statistic: its label then shows its card on hover (the abbreviation and the formula). */
  info?: MetricInfo
  /** Whose page it is: the label is then the statistic's doorway (T1910), as on the strip below. */
  door?: DoorSubject | null
}): React.JSX.Element {
  const look = 'lg-display text-[13px] leading-none text-fg-2'
  const name =
    info && door ? (
      <MetricDoor info={info} subject={door} className={look}>
        {label}
      </MetricDoor>
    ) : info ? (
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focusable so a keyboard opens the statistic's card, as the pointer does on hover.
      <span tabIndex={0} className={cn(look, 'cursor-default outline-none')}>
        {label}
      </span>
    ) : (
      <span className={look}>{label}</span>
    )
  return (
    <div className="flex flex-col items-start gap-[3px]">
      {/* The figure's own title (its percentile, sample) stays on the figure: on the label it would
          open over the statistic's card. */}
      <span
        data-hero-figure={size}
        title={title || undefined}
        className={cn(
          'lg-display leading-[0.9] tabular-nums',
          size === 'xl' ? 'text-[84px] max-[1199px]:text-[64px]' : 'text-[50px]'
        )}
      >
        {scope === undefined ? value : <RollingFigure value={value} />}
      </span>
      {info ? <MetricHover info={info}>{name}</MetricHover> : name}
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
    // The name is the band's heading beside it, so the picture says nothing more to a screen reader.
    <div
      aria-hidden="true"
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
          <span data-portrait-fallback="" className="relative mb-6">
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
  lines,
  error,
  slots = 6,
  door = null
}: {
  title: string
  note?: string
  /** Null while the read is out: the strip keeps its height, so the tabs do not jump. */
  lines: StatLine[] | null
  error?: string | null
  /** How many lines the strip holds: their room is kept from the first paint. */
  slots?: number
  /**
   * Whose page it is, where each line's name is a doorway to its board, chart, trend and Glossary
   * entry (T1910); null leaves the names as they were.
   */
  door?: DoorSubject | null
}): React.JSX.Element {
  // The height the strip last had with its lines, watched rather than read during render.
  const box = useRef<HTMLElement | null>(null)
  const [held, setHeld] = useState(0)
  const shown = lines !== null
  const quiet = lines ? linesReasons(lines).length > 0 : false
  useEffect(() => {
    const el = box.current
    // A window without the observer (a test's) keeps no height.
    if (!shown || !el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setHeld(el.offsetHeight))
    watch.observe(el)
    return () => watch.disconnect()
  }, [shown])
  return (
    <section
      ref={box}
      aria-label={title}
      aria-busy={!lines && !error}
      data-glance=""
      className="border-b border-line bg-panel px-8 pt-[18px] pb-4"
      style={!lines && held ? { minHeight: held } : undefined}
    >
      <div className="mb-3 flex flex-wrap items-baseline gap-3">
        <h2 className="lg-display m-0 text-[16px] leading-none">{title}</h2>
        {note && lines && <span className="text-[12px] text-fg-3">{note}</span>}
      </div>
      {error ? (
        <div className="text-[12.5px] text-bad">{error}</div>
      ) : lines ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-x-[30px] gap-y-3.5">
            {lines.map((l) => (
              <GlanceLine key={l.metric} line={l} door={door} quiet={quiet} />
            ))}
          </div>
          <GroupNotes lines={lines} className="mt-3" />
        </>
      ) : held ? null : (
        // The first read: blank lines of the strip's own shape, so the first paint has its height.
        <div
          aria-hidden="true"
          className="invisible grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-x-[30px] gap-y-3.5"
        >
          {Array.from({ length: slots }, (_, i) => (
            <GlanceLine key={i} line={SLOT} />
          ))}
        </div>
      )}
    </section>
  )
}

/** A stand-in line, never seen: it only takes a line's room while the strip's read is out. */
const SLOT = { metric: 'slot', label: 'Slot', value: '0', percentile: 50, rank: '1st' } as StatLine

function GlanceLine({
  line,
  door = null,
  quiet = false
}: {
  line: StatLine
  door?: DoorSubject | null
  /** The strip says its reasons once below: this line keeps its own on hover only. */
  quiet?: boolean
}): React.JSX.Element {
  const inner = (
    <>
      <span className="truncate">{line.label}</span>
      {line.info && <StabilityMark info={line.info} className="text-fg-3" />}
    </>
  )
  const label =
    door && line.info ? (
      <MetricDoor
        info={line.info}
        subject={door}
        className="flex min-w-0 items-center gap-1.5 text-fg-2"
      >
        {inner}
      </MetricDoor>
    ) : (
      <span
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focusable so a keyboard opens the statistic's card, as the pointer does on hover.
        tabIndex={0}
        className="flex min-w-0 cursor-default items-center gap-1.5 text-fg-2 outline-none"
      >
        {inner}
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
      ) : belowSample(line) ? (
        <div className="grid h-5 grid-cols-[minmax(0,1fr)_52px] items-center gap-2.5">
          <EmptyTrack />
          <span />
        </div>
      ) : (
        <span title={line.missing ?? undefined} className="h-5 truncate text-[11.5px] text-fg-3">
          {quiet ? <span className="sr-only">{line.missing}</span> : (line.missing ?? '')}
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
  const league = useLeague().id
  if (cards.length === 0) return null
  return (
    <section
      aria-label="Results"
      className="flex items-center gap-3 border-b border-line px-8 py-3.5"
    >
      <span
        aria-hidden="true"
        className="lg-display rotate-180 text-[13px] leading-none text-fg-3 [writing-mode:vertical-rl]"
      >
        Results
      </span>
      <div
        ref={strip}
        role="list"
        className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]"
      >
        {cards.map((c) => {
          const tone = c.result === 'W' ? 'good' : c.result === 'L' ? 'bad' : null
          // The item holds the button, so a screen reader hears a button in a list of games.
          return (
            <div key={c.key} role="listitem" className="flex shrink-0">
              <button
                type="button"
                title={`Open this game${c.score ? `: ${c.score}` : ''}`}
                {...linkRest({ kind: 'game', id: c.key, league })}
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
            </div>
          )
        })}
      </div>
    </section>
  )
}
