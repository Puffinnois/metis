import { useMemo } from 'react'
import { resolveAppearance, useAppearance, type AppliedAppearance } from '@/lib/appearance'
import { useLeague } from '@/lib/stats/league'
import { teamTheme, type ColourPair, type Intensity } from '@/lib/teamTheme'
import type { Theme } from '@/lib/theme'
import type { StatsSeason, StatsTeam } from '@shared/stats/types'

/**
 * The theme a team's colours are fitted against, from the appearance as applied. The one place a
 * page's colours learn the theme: a new theme is added here and in `teamTheme`'s grounds (and its
 * untinted surfaces, `--base-*` in main.css), and no screen changes.
 */
export function themeOf(applied: AppliedAppearance): Theme {
  return applied.theme === 'grey' ? 'grey' : applied.theme === 'dark' ? 'dark' : 'light'
}

/** A team's two colours as its row in the season's list carries them (D56); none for no team. */
export function pairOf(
  team: Pick<StatsTeam, 'primary' | 'alternate'> | null | undefined
): ColourPair {
  return { primary: team?.primary ?? null, alternate: team?.alternate ?? null }
}

/** The team of a season by its id, or by its code where only that is known (a player's row). */
export function seasonTeam(
  seasons: readonly StatsSeason[],
  season: number,
  by: { id?: string | null; code?: string | null }
): StatsTeam | null {
  const teams = seasons.find((s) => s.season === season)?.teams ?? []
  return (
    (by.id ? teams.find((t) => t.id === by.id) : undefined) ??
    (by.code ? teams.find((t) => t.code === by.code) : undefined) ??
    null
  )
}

/**
 * The CSS custom properties a team's or a player's page sets on its root (`[data-team-page]`):
 * `teamTheme`'s tokens for the league on screen, the theme and the intensity as applied. A team with
 * no colour takes its league's (D56).
 */
export function usePageColours(pair: ColourPair): React.CSSProperties {
  const { stored, system } = useAppearance()
  const applied = resolveAppearance(stored, system)
  const league = useLeague().id
  const theme = themeOf(applied)
  const intensity: Intensity = applied.intensity
  const { primary, alternate } = pair
  return useMemo(
    () => teamTheme({ primary, alternate }, league, theme, intensity).vars as React.CSSProperties,
    [primary, alternate, league, theme, intensity]
  )
}

/**
 * A percentile bar's tone on the team and player pages: green from the 60th up, red to the 40th,
 * and the quiet grey between, or for a metric with no better end. The bar is filled with the tone's
 * token (`--good`, `--bad`, `--fg-3`), which the theme fits for contrast, never a colour of its own.
 */
export function barTone(percentile: number, neutral: boolean): 'good' | 'bad' | 'mid' {
  if (neutral) return 'mid'
  return percentile >= 60 ? 'good' : percentile <= 40 ? 'bad' : 'mid'
}

/**
 * The line under a team's big record: what the 1.4 tiles held beside it, the margin apart so it keeps
 * its green or red. A team with no games in scope says so rather than a line of dashes.
 */
export function recordLine(
  rec: {
    pointsPerGame: string
    allowedPerGame: string
    margin: string
    tone: 'good' | 'bad' | null
  } | null
): { lead: string; margin: string | null; tone: 'good' | 'bad' | 'mid' } | null {
  if (!rec) return null
  if (rec.margin === '—') return { lead: 'No games in this scope', margin: null, tone: 'mid' }
  return {
    lead: `Per game ${rec.pointsPerGame} scored · ${rec.allowedPerGame} allowed`,
    margin: `${rec.margin} margin`,
    tone: rec.tone ?? 'mid'
  }
}

/** Vivid floods the band with the team's colour, so a logo on it sits on its white tile (D57). */
export function useLogoTile(): boolean {
  const { stored, system } = useAppearance()
  return resolveAppearance(stored, system).intensity === 'vivid'
}

/** The reason an empty track gives, once for its strip or section and on hover for the line. */
export const BELOW_SAMPLE = 'Below the qualifying sample'

/**
 * A line with a value but no percentile because the player or team is under the sample (not a
 * season outside the stat's coverage, which says its own reason, and not a metric ranked without
 * one): it keeps its value and draws an empty track, so the reason is said once, not on every line.
 */
export function belowSample(line: {
  percentile: number | null
  missing: string | null
  value: string
  info?: { unranked?: boolean } | undefined
  noRank?: true
}): boolean {
  return (
    line.percentile === null &&
    !line.missing &&
    line.value !== '—' &&
    !line.info?.unranked &&
    !line.noRank
  )
}

/**
 * What a group (a section, a strip, a card, a table) says once about its missing figures (D59,
 * T1917), each figure keeping its own reason on hover. Pass each missing figure's reason, null where
 * the read gives none. One reason covering every missing figure is said alone ("Recorded from
 * 2013-14."). Several, or one beside figures missing with no reason, are each said once in the order
 * they first appear, with how many figures each covers ("6 figures: Recorded from 2016-17."), so no
 * line reads as covering a figure it does not; a figure with no reason is counted under none and
 * nothing is said for it. A group with one missing figure says nothing: its line keeps the reason.
 */
export function groupReasons(reasons: readonly (string | null)[]): string[] {
  if (reasons.length < 2) return []
  const counts = new Map<string, number>()
  for (const r of reasons) if (r !== null) counts.set(r, (counts.get(r) ?? 0) + 1)
  const [only] = counts.keys()
  if (only === undefined) return []
  if (counts.size === 1 && counts.get(only) === reasons.length) return [only]
  // The reason stands after its count exactly as the read gives it, its case untouched.
  return [...counts].map(([r, n]) => `${n} ${n === 1 ? 'figure' : 'figures'}: ${r}`)
}

/**
 * `groupReasons` for stat lines: a line is missing when it has no value or its column has a reason
 * (the catalogue's coverage, as the engine answers it: "Recorded from 2013-14.").
 */
export function linesReasons(
  lines: readonly { value: string; missing: string | null }[]
): string[] {
  return groupReasons(
    lines.filter((l) => l.value === '—' || l.missing !== null).map((l) => l.missing)
  )
}

/**
 * The engine's notes without those restating a reason a line of the group already says: "Deflections:
 * starts in 2016-17." under a section whose Deflections line reads "Recorded from 2016-17." (D59). A
 * note on a metric with a value (a range reaching before its first season) stays: no line says it.
 */
export function unsaid(
  notes: readonly string[],
  lines: readonly { label: string; missing: string | null; value?: string }[]
): string[] {
  // Only a figure with no value says why it has none. A line with a value and a reason (a player
  // outside the pool, "Not ranked here") said nothing about its coverage, so its notes stay.
  const said = lines
    .filter((l) => l.missing !== null && (l.value === undefined || l.value === '—'))
    .map((l) => `${l.label}: `)
  return notes.filter((n) => !said.some((p) => n.startsWith(p)))
}
