import { useMemo } from 'react'
import { resolveAppearance, useAppearance, type AppliedAppearance } from '@/lib/appearance'
import { useLeague } from '@/lib/stats/league'
import { teamTheme, type ColourPair, type Intensity } from '@/lib/teamTheme'
import type { Theme } from '@/lib/theme'
import type { StatsSeason, StatsTeam } from '@shared/stats/types'

/**
 * The theme a team's colours are fitted against, from the appearance as applied. The one place a
 * page's colours learn the theme: a new theme (a light grey is coming) is added here and in
 * `teamTheme`'s grounds, and no screen changes.
 */
export function themeOf(applied: AppliedAppearance): Theme {
  return applied.dark ? 'dark' : 'light'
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

/** The record line under a team's big record: what the 1.4 tiles held beside it. */
export function recordLine(
  rec: { pointsPerGame: string; allowedPerGame: string; margin: string } | null
): string | null {
  if (!rec) return null
  return `Per game ${rec.pointsPerGame} scored · ${rec.allowedPerGame} allowed · ${rec.margin} margin`
}

/** Vivid floods the band with the team's colour, so a logo on it sits on its white tile (D57). */
export function useLogoTile(): boolean {
  const { stored, system } = useAppearance()
  return resolveAppearance(stored, system).intensity === 'vivid'
}
