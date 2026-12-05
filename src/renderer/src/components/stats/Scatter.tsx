import { useState } from 'react'
import { ChartReveal } from '@/components/stats/ChartReveal'
import { useAppearance } from '@/lib/appearance'
import { fitOnGrounds, usePageGrounds } from '@/lib/pageGrounds'
import { resolveAppearance } from '@shared/appearance'
import { FavouriteMark } from '@/components/stats/FavouriteStar'
import {
  DOT_SERIES,
  dotPaint,
  dotRadius,
  labelItems,
  placeLabels,
  PLOT,
  type ChartDot,
  type DotPaint,
  type Scales
} from '@/lib/stats/chart'
import { favouritesLast, useFavourites } from '@/lib/stats/favourites'
import type { Entity } from '@shared/stats/types'

const SERIES = DOT_SERIES

/** What the hover card says about a dot. */
export interface DotCard {
  title: string
  sub: string
  lines: { label: string; text: string; chip: React.ReactNode }[]
  sample: string
}

/**
 * The chart's scatter: gridlines, the qualified means dashed with the corners' words, a dot per row
 * (sized by a percentile, coloured by a percentile or a category when asked), rings for the searched,
 * the hovered and the picked, labels placed without collisions, and a hover card. A click opens the
 * dashboard; a shift-click picks the dot for Compare.
 */
export function Scatter({
  entity,
  dots,
  scales: s,
  mean,
  corners,
  xLabel,
  yLabel,
  format,
  size,
  colour,
  card,
  onOpen,
  onPick,
  label
}: {
  entity: Entity
  dots: readonly ChartDot[]
  scales: Scales
  mean: { x: number; y: number }
  corners: { tl: string; tr: string; bl: string; br: string }
  xLabel: string
  yLabel: string
  format: { x: (v: number) => string; y: (v: number) => string }
  size: string | null
  colour: string | null
  card: (dot: ChartDot) => DotCard
  onOpen: (dot: ChartDot) => void
  onPick: (dot: ChartDot) => void
  label: string
}): React.JSX.Element {
  const [hover, setHover] = useState<string | null>(null)
  const { width: W, height: H, left: L, right: R, top: T, bottom: B } = PLOT
  const at = (d: ChartDot): { cx: number; cy: number; r: number } => ({
    cx: s.x(d.x),
    cy: s.y(d.y),
    r: dotRadius(entity, d, size)
  })
  const labels = placeLabels(labelItems(entity, dots, at), entity === 'team' ? 6.6 : 6.3)
  const hovered = dots.find((d) => d.id === hover) ?? null
  // A favourite's paint (T1601.2): gold, or its colour-by's fill with a gold ring (`dotPaint`).
  const favourites = useFavourites()
  const isFav = (d: ChartDot): boolean => favourites.isFavourite(entity, d.id)
  // A team's colour fitted to 3:1 against the chart's ground, which is the page's (T1907); the
  // gloss is drawn only with Shine on, so a plain chart draws one circle a dot.
  const { stored, system } = useAppearance()
  const applied = resolveAppearance(stored, system)
  const grounds = usePageGrounds()
  // A team's colour is drawn opaque, so the 3:1 it is fitted to is the contrast it shows.
  const paint = (d: ChartDot): DotPaint & { team: boolean } => {
    const p = dotPaint(d, { colour, hovered: d.id === hover, favourite: isFav(d) })
    return d.teamFill && p.fill === d.teamFill
      ? { ...p, fill: fitOnGrounds(d.teamFill, grounds, applied.theme === 'dark'), team: true }
      : { ...p, team: false }
  }
  // Favourites over the crowd, and the hovered last, over every other dot.
  const layered = favouritesLast(dots, isFav)
  const order = hovered ? [...layered.filter((d) => d.id !== hover), hovered] : layered
  const corner = 'fill-fg-3 text-[11px]'
  const info = hovered ? card(hovered) : null
  const hx = hovered ? s.x(hovered.x) : 0
  const hy = hovered ? s.y(hovered.y) : 0
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={label}
        className="block overflow-visible"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          {/* The dots' shine (T1907, the Explore board): a soft light at the upper left. */}
          <radialGradient id="dot-gloss" cx="35%" cy="30%" r="60%">
            <stop offset="0" stopColor="white" stopOpacity={0.55} />
            <stop offset="0.9" stopColor="white" stopOpacity={0} />
          </radialGradient>
        </defs>
        {s.xTicks.map((v) => (
          <g key={`x${v}`}>
            <line x1={s.x(v)} x2={s.x(v)} y1={T} y2={H - B} stroke="var(--line-2)" />
            <text
              x={s.x(v)}
              y={H - B + 16}
              textAnchor="middle"
              className="fill-fg-3 font-mono text-[10.5px]"
            >
              {format.x(v)}
            </text>
          </g>
        ))}
        {s.yTicks.map((v) => (
          <g key={`y${v}`}>
            <line x1={L} x2={W - R} y1={s.y(v)} y2={s.y(v)} stroke="var(--line-2)" />
            <text
              x={L - 8}
              y={s.y(v) + 4}
              textAnchor="end"
              className="fill-fg-3 font-mono text-[10.5px]"
            >
              {format.y(v)}
            </text>
          </g>
        ))}
        <text x={L} y={T - 12} className="fill-fg-2 text-[11.5px] font-medium">
          ↑ {yLabel}
        </text>
        <text x={W - R} y={H - 6} textAnchor="end" className="fill-fg-2 text-[11.5px] font-medium">
          {xLabel} →
        </text>
        <g stroke="var(--fg-3)" strokeOpacity={0.7} strokeDasharray="4 4" data-means="">
          <line x1={s.x(mean.x)} x2={s.x(mean.x)} y1={T} y2={H - B} />
          <line x1={L} x2={W - R} y1={s.y(mean.y)} y2={s.y(mean.y)} />
        </g>
        <text x={W - R - 6} y={T + 14} textAnchor="end" className={`${corner} font-medium`}>
          {corners.tr}
        </text>
        <text x={L + 6} y={T + 14} className={corner}>
          {corners.tl}
        </text>
        <text x={W - R - 6} y={H - B - 8} textAnchor="end" className={corner}>
          {corners.br}
        </text>
        <text x={L + 6} y={H - B - 8} className={corner}>
          {corners.bl}
        </text>
        {order.map((d) => {
          const { cx, cy, r } = at(d)
          const p = paint(d)
          const rim = p.ring
          // Special dots and team colours are opaque; other coloured ones nearly; the rest let the
          // crowd show through.
          const opacity =
            rim !== null || p.team ? 1 : colour !== null ? 0.85 : entity === 'team' ? 0.62 : 0.5
          return (
            <g
              key={d.id}
              data-dot={d.id}
              className="cursor-pointer"
              onMouseEnter={() => setHover(d.id)}
              onClick={(e) => (e.shiftKey ? onPick(d) : onOpen(d))}
            >
              {rim && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + p.ringGap}
                  fill="none"
                  stroke={rim}
                  strokeWidth={p.ringWidth}
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                data-fill=""
                fill={p.fill}
                fillOpacity={opacity}
                stroke="var(--panel)"
                strokeWidth={rim !== null ? 2 : 1}
              />
              {applied.shine && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="url(#dot-gloss)"
                  fillOpacity={opacity}
                  pointerEvents="none"
                  className="dot-gloss"
                />
              )}
            </g>
          )
        })}
        {labels.map((l) => (
          <text
            key={l.id}
            x={l.left + 1}
            y={l.top + 10}
            stroke="var(--panel)"
            strokeWidth={3}
            paintOrder="stroke"
            pointerEvents="none"
            className={
              entity === 'team'
                ? 'fill-fg font-mono text-[10.5px] font-semibold'
                : l.kind === 'strong'
                  ? 'fill-fg text-[11px] font-semibold'
                  : 'fill-fg-3 text-[11px]'
            }
          >
            {l.text}
          </text>
        ))}
      </svg>
      <ChartReveal surface="scatter" />
      {info && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 flex w-[236px] flex-col gap-1.5 rounded-[9px] bg-panel px-3 py-2.5 text-[11.5px] shadow-[0_0_0_1px_var(--line),0_10px_28px_var(--shadow-c)]"
          style={{
            top: `${(Math.max(T, hy - 40) / H) * 100}%`,
            ...(hx > L + (W - L - R) * 0.6
              ? { right: `${(1 - (hx - 16) / W) * 100}%` }
              : { left: `${((hx + 16) / W) * 100}%` })
          }}
        >
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-fg">
            <FavouriteMark kind={entity} id={hovered?.id} />
            {info.title}
          </span>
          <span className="font-mono text-[11px] text-fg-3">{info.sub}</span>
          {info.lines.map((x) => (
            <span key={x.label} className="flex items-center justify-between gap-2 text-fg-2">
              <span className="truncate">{x.label}</span>
              <span className="flex items-center gap-1.5 font-mono text-fg">
                {x.text}
                {x.chip}
              </span>
            </span>
          ))}
          <span className="text-fg-3">{info.sample}</span>
          <span className="text-cobalt">Click to open ↗</span>
        </div>
      )}
    </div>
  )
}

/** A pick's swatch: its series colour, as its ring on the scatter. */
export function PickSwatch({ slot }: { slot: number }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full"
      style={{ background: SERIES[slot % SERIES.length] }}
    />
  )
}

/** A percentile pill: green at 75 and over, red at 25 and under; NQ below the qualifier. */
export function PctChip({
  percentile,
  qualified
}: {
  percentile: number | null
  qualified: boolean
}): React.JSX.Element {
  if (percentile === null) {
    return (
      <span className="flex h-[18px] min-w-[30px] items-center justify-center rounded-[4px] px-1 font-mono text-[10.5px] font-semibold text-fg-3 shadow-[inset_0_0_0_1px_var(--line)]">
        {qualified ? '—' : 'NQ'}
      </span>
    )
  }
  const n = Math.round(percentile)
  return (
    <span
      className={
        'flex h-[18px] min-w-[30px] items-center justify-center rounded-[4px] px-1 font-mono text-[10.5px] font-semibold ' +
        (n >= 75 ? 'bg-good-s text-good' : n <= 25 ? 'bg-bad-s text-bad' : 'text-fg-3')
      }
    >
      {n}
    </span>
  )
}
