import { BELOW_SAMPLE } from './pageTheme'
import type {
  BoardMode,
  MetricInfo,
  MetricKind,
  MetricValue,
  StatsResultColumn
} from '@shared/stats/types'

/** What a value needs to be written: its unit and decimals, and whether a mode rescales it. */
export type ValueFormat = Pick<StatsResultColumn, 'unit' | 'decimals'> &
  Partial<Pick<MetricInfo, 'aggregation' | 'totalOnly' | 'perGameOnly' | 'relative'>>

const MINUS = '−'

/** Whether a mode rescales this metric: only a sum that is not kept as a total. */
export function isRescaled(f: ValueFormat, mode: BoardMode): boolean {
  if (mode === 'raw' || f.aggregation !== 'sum' || f.totalOnly) return false
  return mode === 'perGame' || !f.perGameOnly
}

/**
 * A value as the stats screens write it, in Geist Mono: a fraction as a percentage, a total whole, a
 * rescaled total to one decimal at least, a real minus sign. A rate less the league's
 * (`relative: 'difference'`) is a difference in percentage points, signed: "+5.5 pts".
 */
/**
 * One formatter per number of decimals, made once: `toLocaleString` with options builds a new one on
 * every call, which was most of the time a page took to draw its figures (T1909).
 */
const formatters = new Map<number, Intl.NumberFormat>()
function formatter(decimals: number): Intl.NumberFormat {
  let f = formatters.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })
    formatters.set(decimals, f)
  }
  return f
}

export function fmtStat(value: number | null, f: ValueFormat, mode: BoardMode = 'raw'): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const decimals = isRescaled(f, mode) ? Math.max(1, f.decimals) : f.decimals
  const shown = f.unit === 'pct' ? value * 100 : value
  let text = formatter(decimals).format(Math.abs(shown))
  const zero = Number(Math.abs(shown).toFixed(decimals)) === 0
  if (f.relative === 'difference' && f.unit === 'pct') {
    return `${zero ? '' : shown < 0 ? MINUS : '+'}${text} pts`
  }
  if (f.unit === 'pct') text += '%'
  return shown < 0 && !zero ? MINUS + text : text
}

/** The seven shading steps: ≥90 / ≥75 / ≥60 good, ≤10 / ≤25 / ≤40 bad. */
export type Heat = 'h3' | 'h2' | 'h1' | 'n' | 'l1' | 'l2' | 'l3'

export function heatOf(percentile: number | null, direction: MetricInfo['direction']): Heat {
  if (percentile === null || direction === 'neutral') return 'n'
  if (percentile >= 90) return 'h3'
  if (percentile >= 75) return 'h2'
  if (percentile >= 60) return 'h1'
  if (percentile <= 10) return 'l3'
  if (percentile <= 25) return 'l2'
  if (percentile <= 40) return 'l1'
  return 'n'
}

/** A percentile bar's colour, 0 to 1: red through grey to green; a metric with no better side, grey. */
export function heatColor(p: number, neutral: boolean): string {
  if (neutral) return 'var(--fg-3)'
  const t = Math.min(1, Math.abs(p - 0.5) / 0.5)
  return p >= 0.5
    ? `oklch(${(0.66 - 0.06 * t).toFixed(3)} ${(0.02 + 0.13 * t).toFixed(3)} 150)`
    : `oklch(${(0.66 - 0.04 * t).toFixed(3)} ${(0.02 + 0.17 * t).toFixed(3)} 25)`
}

/** Minutes as a box score writes them: "36:12". */
export function fmtClock(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—'
  const seconds = Math.round(minutes * 60)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** "1st", "22nd", "73rd", "11th". */
export function ordinal(n: number): string {
  const r = Math.round(n)
  const teen = r % 100 >= 11 && r % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[r % 10]
  return `${r}${suffix ?? 'th'}`
}

const POSITION_WORDS: Record<string, string> = { G: 'guards', F: 'forwards', C: 'centers' }

/** What a player is ranked among: "guards", or "players" when no position is known. */
export const amongWords = (position: string | null, none = 'players'): string =>
  position ? (POSITION_WORDS[position] ?? `${position}s`) : none

/** A cell's hover: percentile and rank within the position, the sample in words, whether it qualifies. */
export function cellTitle(
  v: MetricValue,
  info: Pick<MetricInfo, 'sampleLabel' | 'direction'> &
    Partial<Pick<MetricInfo, 'qualifyBy' | 'qualifyLabel' | 'unranked'>>,
  position: string | null,
  /**
   * The count a page's line gives ("among 1,838 qualified guards"). A metric ranked among another
   * pool (`MetricValue.pool`), such as one with its own minimum, says so in its rank.
   */
  line?: number
): string {
  const among = position ? (POSITION_WORDS[position] ?? `${position}s`) : 'teams'
  const lines: string[] = []
  if (v.percentile !== null && info.direction !== 'neutral' && !info.unranked) {
    lines.push(`${ordinal(v.percentile)} percentile among qualified ${among}`)
  }
  const pool = v.pool ?? null
  if (v.rank !== null && line !== undefined && pool !== null && pool !== line) {
    const minimum =
      info.qualifyBy && info.qualifyLabel ? `, on the ${info.qualifyLabel} minimum` : ''
    lines.push(
      `Rank ${v.rank} of ${fmtStat(pool, { unit: 'count', decimals: 0 })} ${among}${minimum}`
    )
  } else if (v.rank !== null) lines.push(`Rank ${v.rank}${position ? ` among ${among}` : ''}`)
  if (v.sample !== null) {
    lines.push(`${fmtStat(v.sample, { unit: 'count', decimals: 0 })} ${info.sampleLabel}`)
  }
  if (!v.qualified && v.value !== null) lines.push(BELOW_SAMPLE)
  return lines.join('\n')
}

/**
 * The family is the source (D52): where a metric comes from, not what it measures, which the
 * categories say. `shooting` holds the box-score rates (AST%, TOV%, rebound percentages, usage),
 * `scoring` the splits and shares of the box score.
 */
const FAMILY_LABELS: Record<MetricInfo['family'], string> = {
  traditional: 'Traditional',
  shooting: 'Box-score rates',
  shots: 'Shot zones',
  plays: 'Play by play',
  possessions: 'Possessions',
  scoring: 'Splits and shares',
  composite: 'Composite',
  ratings: 'Ratings',
  box_composites: 'Box-score ratings',
  indexes: 'League indexes',
  tracking: 'Tracking',
  hustle: 'Hustle',
  play_types: 'Play types',
  matchups: 'Matchups',
  on_court: 'On court',
  impact: 'Impact (SportsDataverse)',
  raptor: 'RAPTOR (FiveThirtyEight)',
  darko: 'DARKO (imported by hand)',
  availability: 'Availability'
}

/**
 * A metric's seasons, as its card and the Glossary write them: "2013-14", "1997, except 2004, 2009", or
 * for one that stops, "2006 to 2017, except 2011, 2012" (a run of missing seasons past the current one
 * is where it stops, not a list of every season to come). A metric the league does not have gives its
 * reason instead ("Not published for the WNBA: …"), never a first season it does not have.
 */
export function sinceText(
  info: Pick<MetricInfo, 'firstSeason' | 'missingSeasons' | 'unavailable'>,
  label: (season: number) => string,
  current: number
): string {
  if (info.unavailable) return info.unavailable
  const missing = [...(info.missingSeasons ?? [])].sort((a, b) => a - b)
  let stops: number | null = null
  if (missing.length && missing[missing.length - 1] > current) {
    let i = missing.length - 1
    while (i > 0 && missing[i - 1] === missing[i] - 1) i--
    stops = missing[i] - 1
    missing.splice(i)
  }
  const span =
    stops === null ? label(info.firstSeason) : `${label(info.firstSeason)} to ${label(stops)}`
  return missing.length ? `${span}, except ${missing.map(label).join(', ')}` : span
}

export function familyLabel(family: MetricInfo['family']): string {
  return FAMILY_LABELS[family]
}

const KIND_LABELS: Record<MetricKind, string> = {
  recorded: 'Recorded',
  derived: 'Derived',
  estimated: 'Estimated',
  model: 'Model'
}

export function kindLabel(kind: MetricKind): string {
  return KIND_LABELS[kind]
}
