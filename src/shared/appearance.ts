/**
 * The Appearance settings (D58), shared by the main process, which keeps them in `metis.db`, and the
 * renderer, which applies them (`lib/appearance.ts`). Each is null until the user chooses it, so a
 * default can change and the system's reduced-motion setting is followed until motion is chosen.
 * Pictures are D57's own switch (`pictures` in `app_settings`), not part of these.
 */

export const THEME_CHOICES = ['light', 'dark', 'system'] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]

export const INTENSITY_CHOICES = ['subtle', 'vivid', 'immersive'] as const
export type IntensityChoice = (typeof INTENSITY_CHOICES)[number]

export const MOTION_CHOICES = ['full', 'reduced', 'off'] as const
export type MotionChoice = (typeof MOTION_CHOICES)[number]

/** What is kept: a null is an option never chosen. */
export interface StoredAppearance {
  theme: ThemeChoice | null
  intensity: IntensityChoice | null
  shine: boolean | null
  motion: MotionChoice | null
  leagueStyles: boolean | null
}

/** A change from the dialog or the theme toggle: the options chosen, each applied at once. */
export type AppearancePatch = Partial<{
  theme: ThemeChoice
  intensity: IntensityChoice
  shine: boolean
  motion: MotionChoice
  leagueStyles: boolean
}>

export const NOTHING_CHOSEN: StoredAppearance = {
  theme: null,
  intensity: null,
  shine: null,
  motion: null,
  leagueStyles: null
}

const oneOf = <T extends string>(values: readonly T[], v: unknown): T | undefined =>
  typeof v === 'string' && (values as readonly string[]).includes(v) ? (v as T) : undefined

/** The parts of a change from the renderer that are one of the options; anything else is dropped. */
export function cleanPatch(raw: unknown): AppearancePatch {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  const out: AppearancePatch = {}
  const theme = oneOf(THEME_CHOICES, r.theme)
  if (theme) out.theme = theme
  const intensity = oneOf(INTENSITY_CHOICES, r.intensity)
  if (intensity) out.intensity = intensity
  const motion = oneOf(MOTION_CHOICES, r.motion)
  if (motion) out.motion = motion
  if (typeof r.shine === 'boolean') out.shine = r.shine
  if (typeof r.leagueStyles === 'boolean') out.leagueStyles = r.leagueStyles
  return out
}
