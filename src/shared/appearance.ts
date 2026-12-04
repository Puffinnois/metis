/**
 * The Appearance settings (D58), shared by the main process, which keeps them in `metis.db`, and the
 * renderer, which applies them (`lib/appearance.ts`). Each is null until the user chooses it, so a
 * default can change and the system's reduced-motion setting is followed until motion is chosen.
 * Pictures are D57's own switch (`pictures` in `app_settings`), not part of these.
 */

/**
 * The themes as drawn: Light, Grey (T1911, a light theme on a light grey ground) and Dark. Grey is
 * chosen, never followed: the system's setting chooses between Light and Dark only.
 */
export const THEMES = ['light', 'grey', 'dark'] as const
export type Theme = (typeof THEMES)[number]

export const THEME_CHOICES = ['light', 'grey', 'dark', 'system'] as const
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

/**
 * What the main process answers at start: the row, or `unreadable` when `metis.db` could not be read,
 * which is not the same as nothing chosen: nothing is carried over or written on it.
 */
export interface AppearanceAtStart extends StoredAppearance {
  unreadable?: true
}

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

/*
 * The resolution, shared by the preload (which sets the document root as <html> is made, before the
 * first paint) and the renderer (`lib/appearance.ts`, which keeps it current). The marks it gives
 * are the contract with the league styles, listed at the top of `lib/appearance.ts`.
 */

export const DEFAULT_THEME: Exclude<ThemeChoice, 'system'> = 'light'
export const DEFAULT_INTENSITY: IntensityChoice = 'vivid'
export const DEFAULT_SHINE = true
export const DEFAULT_LEAGUE_STYLES = true

/** Where 1.4 kept its theme: the renderer's local storage, before the theme moved to `metis.db`. */
export const LEGACY_THEME_KEY = 'metis.theme'

/** What the system says, read from its media queries. */
export interface SystemPrefs {
  dark: boolean
  reducedMotion: boolean
}

/**
 * The options as applied: every one with a value, motion null while the system's is followed. The
 * theme is the one drawn, the system's already resolved; only `dark` puts the root's class `dark`.
 */
export interface AppliedAppearance {
  theme: Theme
  intensity: IntensityChoice
  shine: boolean
  motion: MotionChoice | null
  leagueStyles: boolean
}

export function resolveAppearance(
  stored: StoredAppearance,
  system: SystemPrefs
): AppliedAppearance {
  const theme = stored.theme ?? DEFAULT_THEME
  return {
    theme:
      theme === 'system'
        ? system.dark
          ? 'dark'
          : 'light'
        : // A value this build does not know (one a later build wrote) draws the default.
          (THEMES as readonly string[]).includes(theme)
          ? theme
          : DEFAULT_THEME,
    intensity: stored.intensity ?? DEFAULT_INTENSITY,
    shine: stored.shine ?? DEFAULT_SHINE,
    motion: stored.motion,
    leagueStyles: stored.leagueStyles ?? DEFAULT_LEAGUE_STYLES
  }
}

/** The motion in effect: the one chosen, or the system's until then. */
export function effectiveMotion(stored: StoredAppearance, system: SystemPrefs): MotionChoice {
  return stored.motion ?? (system.reducedMotion ? 'reduced' : 'full')
}

/** The root's attributes for the applied options; a null removes the attribute. */
export function rootAttributes(a: AppliedAppearance): Record<string, string | null> {
  return {
    'data-theme': a.theme,
    'data-intensity': a.intensity,
    'data-shine': a.shine ? 'on' : 'off',
    'data-motion': a.motion,
    'data-league-styles': a.leagueStyles ? 'on' : 'off'
  }
}

/**
 * The theme to carry over from 1.4's local storage, once: only while `metis.db` has none, and only
 * a value 1.4 could have written. Null when there is nothing to carry.
 */
export function carriedTheme(stored: StoredAppearance, legacy: string | null): ThemeChoice | null {
  if (stored.theme !== null) return null
  return legacy === 'dark' || legacy === 'light' ? legacy : null
}

/**
 * The options at start: as kept, with 1.4's theme carried over when `metis.db` has none yet. The
 * carried theme is kept there, and 1.4's key removed once that has been kept, so it is carried only
 * once. A read that fails, or answers `unreadable`, starts from the defaults and carries nothing:
 * the user may have chosen a theme that could not be read.
 */
export function startingAppearance(
  initial: () => AppearanceAtStart,
  legacy: () => string | null,
  keep: (patch: AppearancePatch) => Promise<unknown>,
  forget: () => void
): StoredAppearance {
  let read: AppearanceAtStart
  try {
    read = initial()
  } catch {
    return { ...NOTHING_CHOSEN }
  }
  if (!read || read.unreadable) return { ...NOTHING_CHOSEN }
  const stored: StoredAppearance = {
    theme: read.theme,
    intensity: read.intensity,
    shine: read.shine,
    motion: read.motion,
    leagueStyles: read.leagueStyles
  }
  let old: string | null = null
  try {
    old = legacy()
  } catch {
    // No storage: nothing to carry.
  }
  const theme = carriedTheme(stored, old)
  if (theme === null) return stored
  void keep({ theme }).then(
    () => {
      try {
        forget()
      } catch {
        // The key stays; metis.db has a theme now, so it is never carried again.
      }
    },
    () => undefined
  )
  return withPatch(stored, { theme })
}

/** The nav's toggle: the next of Light, Grey and Dark after the theme shown now, chosen outright. */
export function toggledTheme(stored: StoredAppearance, system: SystemPrefs): Theme {
  const shown = resolveAppearance(stored, system).theme
  return THEMES[(THEMES.indexOf(shown) + 1) % THEMES.length]
}

/** The stored options with a change applied, before the main process answers. */
export function withPatch(stored: StoredAppearance, patch: AppearancePatch): StoredAppearance {
  return { ...stored, ...patch }
}
