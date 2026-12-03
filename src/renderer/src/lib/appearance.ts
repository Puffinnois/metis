/**
 * Appearance (D58): the options of the Settings dialog, resolved and applied to the document root.
 *
 * The contract with the nav and the league styles (T1905), which read the appearance only through
 * these marks on <html> and T1902's tokens in `main.css`:
 *
 * | Mark                 | Values                       | Default                                   |
 * | -------------------- | ---------------------------- | ----------------------------------------- |
 * | class `dark`         | present or absent            | absent (light), as in 1.4                 |
 * | `data-intensity`     | `subtle` `vivid` `immersive` | `vivid`, always set                       |
 * | `data-shine`         | `on` `off`                   | `on`, always set                          |
 * | `data-motion`        | `full` `reduced` `off`       | absent until chosen: the system's setting |
 * | `data-league-styles` | `on` `off`                   | `on`, always set                          |
 *
 * `dark` follows the system's colour scheme while the theme is `system`. `data-motion` stays absent
 * until motion is chosen, so `main.css`'s `prefers-reduced-motion` rule applies until then.
 */
import { createContext, useContext } from 'react'
import type {
  AppearancePatch,
  IntensityChoice,
  MotionChoice,
  StoredAppearance,
  ThemeChoice
} from '@shared/appearance'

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

/** The options as applied: every one with a value, motion null while the system's is followed. */
export interface AppliedAppearance {
  dark: boolean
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
    dark: theme === 'system' ? system.dark : theme === 'dark',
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
    'data-intensity': a.intensity,
    'data-shine': a.shine ? 'on' : 'off',
    'data-motion': a.motion,
    'data-league-styles': a.leagueStyles ? 'on' : 'off'
  }
}

export function applyToRoot(
  a: AppliedAppearance,
  root: HTMLElement = document.documentElement
): void {
  root.classList.toggle('dark', a.dark)
  for (const [name, value] of Object.entries(rootAttributes(a))) {
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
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
 * The options at start: as kept, with 1.4's theme carried over when `metis.db` has none yet (kept
 * there at once, so it is carried only once). A read that fails starts from the defaults.
 */
export function startingAppearance(
  initial: () => StoredAppearance,
  legacy: () => string | null,
  keep: (patch: AppearancePatch) => void
): StoredAppearance {
  let stored: StoredAppearance
  try {
    stored = initial()
  } catch {
    stored = { theme: null, intensity: null, shine: null, motion: null, leagueStyles: null }
  }
  let old: string | null = null
  try {
    old = legacy()
  } catch {
    // No storage: nothing to carry.
  }
  const theme = carriedTheme(stored, old)
  if (theme === null) return stored
  keep({ theme })
  return withPatch(stored, { theme })
}

/** The nav's toggle: the other of the two themes as shown now, chosen outright. */
export function toggledTheme(stored: StoredAppearance, system: SystemPrefs): 'light' | 'dark' {
  return resolveAppearance(stored, system).dark ? 'light' : 'dark'
}

/** The stored options with a change applied, before the main process answers. */
export function withPatch(stored: StoredAppearance, patch: AppearancePatch): StoredAppearance {
  return { ...stored, ...patch }
}

export function themeNote(stored: StoredAppearance, system: SystemPrefs): string {
  return stored.theme === 'system'
    ? `Following your system: ${system.dark ? 'dark' : 'light'} now.`
    : 'Light and dark are both complete.'
}

export function motionNote(stored: StoredAppearance): string {
  return stored.motion === null
    ? 'Your system’s setting is followed until you choose.'
    : 'Chosen here. Your system’s setting is no longer followed.'
}

export const MOTION_WHAT: Record<MotionChoice, string> = {
  full: 'Bars grow once, charts draw once, a row carries into its page.',
  reduced: 'Short fades only; nothing slides or grows.',
  off: 'Nothing moves; every change is shown at once.'
}

export const INTENSITY_NOTES: Record<IntensityChoice, string> = {
  subtle: 'Neutral pages, colour as fine accents.',
  vivid: 'The colour floods the header band.',
  immersive: 'Every surface takes the hue.'
}

/** The system's preferences now, where the window has media queries (none in some tests). */
export function systemPrefs(): SystemPrefs {
  const query = (q: string): boolean =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(q).matches
      : false
  return {
    dark: query('(prefers-color-scheme: dark)'),
    reducedMotion: query('(prefers-reduced-motion: reduce)')
  }
}

export interface AppearanceState {
  stored: StoredAppearance
  system: SystemPrefs
  /** Keeps a change and applies it at once. */
  set(patch: AppearancePatch): void
}

/**
 * The options and their setter, as `AppearanceProvider` keeps them. Without one (a screen's test),
 * nothing is chosen and a change goes nowhere.
 */
export const AppearanceContext = createContext<AppearanceState>({
  stored: { theme: null, intensity: null, shine: null, motion: null, leagueStyles: null },
  system: { dark: false, reducedMotion: false },
  set: () => undefined
})

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext)
}
