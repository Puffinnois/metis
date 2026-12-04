/**
 * Appearance (D58): the options of the Settings dialog, resolved and applied to the document root.
 *
 * The contract with the nav and the league styles (T1905), which read the appearance only through
 * these marks on <html> and T1902's tokens in `main.css`:
 *
 * | Mark                 | Values                       | Default                                   |
 * | -------------------- | ---------------------------- | ----------------------------------------- |
 * | class `dark`         | present or absent            | absent (light), as in 1.4                 |
 * | `data-theme`         | `light` `grey` `dark`        | `light`, always set                       |
 * | `data-intensity`     | `subtle` `vivid` `immersive` | `vivid`, always set                       |
 * | `data-shine`         | `on` `off`                   | `on`, always set                          |
 * | `data-motion`        | `full` `reduced` `off`       | absent until chosen: the system's setting |
 * | `data-league-styles` | `on` `off`                   | `on`, always set                          |
 *
 * Only Dark has the class `dark`: Grey is a light theme, so `dark:` variants and `.dark` rules stay
 * off in it and its own rules key on `[data-theme='grey']`. While the theme is `system`, the
 * system's colour scheme chooses Light or Dark (never Grey). `data-motion` stays absent until motion
 * is chosen, so `main.css`'s `prefers-reduced-motion` rule applies until then.
 */
import { createContext, useContext } from 'react'
import {
  rootAttributes,
  THEMES,
  type AppearancePatch,
  type AppliedAppearance,
  type IntensityChoice,
  type MotionChoice,
  type StoredAppearance,
  type SystemPrefs,
  type Theme
} from '@shared/appearance'

// The resolution itself is shared with the preload, which sets the root before the first paint.
export {
  carriedTheme,
  DEFAULT_INTENSITY,
  DEFAULT_LEAGUE_STYLES,
  DEFAULT_SHINE,
  DEFAULT_THEME,
  effectiveMotion,
  LEGACY_THEME_KEY,
  resolveAppearance,
  rootAttributes,
  startingAppearance,
  toggledTheme,
  withPatch,
  type AppliedAppearance,
  type SystemPrefs
} from '@shared/appearance'

/** The theme drawn, read from the root's marks: Grey has no `dark` class, so the class alone says light. */
export function themeOnScreen(root: HTMLElement = document.documentElement): Theme {
  const named = root.dataset.theme
  if ((THEMES as readonly string[]).includes(named ?? '')) return named as Theme
  return root.classList.contains('dark') ? 'dark' : 'light'
}

export function applyToRoot(
  a: AppliedAppearance,
  root: HTMLElement = document.documentElement
): void {
  root.classList.toggle('dark', a.theme === 'dark')
  // Only what changed is written: an attribute set on the root, even to the value it holds, can make
  // the browser restyle the whole page, and at the start the preload has already set every one (T1909).
  for (const [name, value] of Object.entries(rootAttributes(a))) {
    if (root.getAttribute(name) === value) continue
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }
}

export function themeNote(stored: StoredAppearance, system: SystemPrefs): string {
  return stored.theme === 'system'
    ? `Following your system: ${system.dark ? 'dark' : 'light'} now.`
    : 'Light, grey and dark are all complete.'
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
  /** The last change that could not be kept, as the dialog says it ("Not saved: …"); null after one is. */
  notSaved: string | null
  /** Clears the "Not saved" line: the dialog does when it closes, so it does not greet the next open. */
  dismissNotSaved(): void
}

/**
 * The line the dialog shows when a change could not be kept: the reason the main process gave,
 * without Electron's wrapping ("Error invoking remote method 'appearance:set': Error: …").
 */
export function notSavedLine(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const reason = raw
    .replace(/^Error invoking remote method '[^']*':\s*/, '')
    .replace(/^(?:[A-Za-z]*Error:\s*)+/, '')
    .trim()
  return reason ? `Not saved: ${reason}` : 'Not saved: metis.db did not answer.'
}

/**
 * The options and their setter, as `AppearanceProvider` keeps them. Without one (a screen's test),
 * nothing is chosen and a change goes nowhere.
 */
export const AppearanceContext = createContext<AppearanceState>({
  stored: { theme: null, intensity: null, shine: null, motion: null, leagueStyles: null },
  system: { dark: false, reducedMotion: false },
  set: () => undefined,
  notSaved: null,
  dismissNotSaved: () => undefined
})

export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext)
}
