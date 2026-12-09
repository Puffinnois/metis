import { StatsSelect } from '@/components/stats/controls'
import { cn } from '@/lib/utils'
import { moveByArrows, rovingStops } from '@/lib/roving'
import {
  LAST_N,
  moveToSeason,
  seasonOf,
  seasonTypes,
  typeLabel,
  type StatsRange,
  type StatsScope
} from '@/lib/stats/scope'
import { seasonLabel } from '@/lib/stats/league'
import type { Entity, StatsSeason } from '@shared/stats/types'

const DATE_INPUT =
  'h-7 cursor-pointer rounded-[var(--lg-pill)] border border-line bg-panel px-1.5 text-[12.5px] text-fg'
const SELECT = 'h-7 rounded-[var(--lg-pill)] font-semibold'

/** The control that is on: the league's accent, with its gloss. */
const ON_ACCENT: React.CSSProperties = {
  backgroundColor: 'var(--lg-accent)',
  backgroundImage: 'var(--lg-gloss)',
  color: 'var(--lg-on-accent)'
}

const RANGES = [
  { value: 'season', label: 'Whole season' },
  { value: 'dates', label: 'Dates' },
  { value: 'last', label: 'Last games' }
] as const

/** A name before a control, on the home's scope row. */
function Label({ children }: { children: string }): React.JSX.Element {
  return <span className="font-medium text-fg-3">{children}</span>
}

/**
 * The controls every stats screen shares: season, season type, and a date range or the last N
 * games. The range is a switch of three, one click to any (D58); the home names each control.
 */
export function ScopeBar({
  scope,
  seasons,
  entity = 'player',
  labelled = false,
  seasonOnly = false,
  withSeason = true,
  arrows = false,
  onChange
}: {
  scope: StatsScope
  seasons: StatsSeason[]
  /** Last N of the team's games is a choice for players only. */
  entity?: Entity
  /** Names each control, as on the home's scope row. */
  labelled?: boolean
  /** The season alone, for a screen the type and range do not change (the published standings). */
  seasonOnly?: boolean
  /** The season's own select; off where the season is a control of its own (the board's line). */
  withSeason?: boolean
  /** One Tab stop for the range, the arrows choosing (the full leaderboard's When part). */
  arrows?: boolean
  onChange: (scope: StatsScope) => void
}): React.JSX.Element {
  const season = seasonOf(seasons, scope.season)
  const r = scope.range
  const setRange = (range: StatsRange): void => onChange({ ...scope, range })
  const pickRange = (kind: StatsRange['kind']): void => {
    if (kind === 'season') setRange({ kind })
    if (kind === 'last') setRange({ kind, n: 10, of: 'appearances' })
    if (kind === 'dates' && season) {
      setRange({ kind, from: season.firstDate, to: season.lastDate })
    }
  }
  return (
    <div
      className={cn(
        'flex flex-wrap items-center text-[12.5px] text-fg-3',
        labelled ? 'gap-2.5' : 'gap-1.5'
      )}
    >
      {withSeason && labelled && <Label>Season</Label>}
      {withSeason && (
        <StatsSelect
          className={SELECT}
          title="Season"
          value={scope.season}
          options={seasons.map((s) => ({ value: s.season, label: seasonLabel(s.season) }))}
          onChange={(s) => onChange(moveToSeason(scope, s, seasons))}
        />
      )}
      {!seasonOnly && labelled && <Label>Season type</Label>}
      {!seasonOnly && (
        <StatsSelect
          className={SELECT}
          title="Season type"
          value={scope.seasonType}
          options={seasonTypes(season).map((t) => ({ value: t, label: typeLabel(t) }))}
          onChange={(seasonType) => onChange({ ...scope, seasonType })}
        />
      )}
      {!seasonOnly && labelled && (
        <span className="ml-1.5">
          <Label>Range</Label>
        </span>
      )}
      {!seasonOnly && (
        // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- The focus sits on the radios inside; the group only catches the arrow keys bubbling up from them.
        <div
          role="radiogroup"
          aria-label="Range"
          onKeyDown={arrows ? moveByArrows : undefined}
          className="lg-skew flex gap-0.5 rounded-[var(--lg-pill)] border border-line-2 bg-panel-2 p-0.5"
        >
          {RANGES.map((o, i, all) => {
            const on = r.kind === o.value
            const off = (v: string): boolean => v === 'dates' && !season
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={
                  arrows
                    ? rovingStops(
                        all.map((x) => ({ chosen: r.kind === x.value, disabled: off(x.value) }))
                      )[i]
                    : undefined
                }
                disabled={off(o.value)}
                onClick={() => !on && pickRange(o.value)}
                className={cn(
                  'group h-6 cursor-pointer rounded-[var(--lg-pill)] px-3 text-[12px] font-semibold whitespace-nowrap outline-none disabled:cursor-default disabled:opacity-50',
                  !on && 'text-fg-2 hover:text-fg'
                )}
                style={on ? ON_ACCENT : undefined}
              >
                {/* The focus ring is the label's, set straight, never the skewed button's. */}
                <span className="lg-unskew rounded-[2px] outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-[var(--fg)] group-focus-visible:outline-solid">
                  {o.label}
                </span>
              </button>
            )
          })}
        </div>
      )}
      {!seasonOnly && r.kind === 'dates' && (
        <>
          <input
            type="date"
            aria-label="From date"
            title="From date"
            className={DATE_INPUT}
            value={r.from}
            min={season?.firstDate}
            max={r.to}
            onChange={(e) => e.target.value && setRange({ ...r, from: e.target.value })}
          />
          <span>to</span>
          <input
            type="date"
            aria-label="To date"
            title="To date"
            className={DATE_INPUT}
            value={r.to}
            min={r.from}
            max={season?.lastDate}
            onChange={(e) => e.target.value && setRange({ ...r, to: e.target.value })}
          />
        </>
      )}
      {!seasonOnly && r.kind === 'last' && (
        <>
          <StatsSelect
            className={SELECT}
            title="How many games"
            value={r.n}
            options={LAST_N.map((n) => ({ value: n, label: String(n) }))}
            onChange={(n) => setRange({ ...r, n })}
          />
          {entity === 'player' && (
            <StatsSelect
              className={SELECT}
              title="Whose games"
              value={r.of}
              options={[
                { value: 'appearances' as const, label: 'Their games' },
                { value: 'team' as const, label: "Their team's games" }
              ]}
              onChange={(of) => setRange({ ...r, of })}
            />
          )}
        </>
      )}
    </div>
  )
}
