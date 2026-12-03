import { ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import {
  LEGACY_THEME_KEY,
  resolveAppearance,
  rootAttributes,
  startingAppearance,
  type AppearanceAtStart,
  type AppliedAppearance,
  type StoredAppearance
} from '@shared/appearance'
import { DEFAULT_LEAGUE, isLeagueId, LEAGUE_KEY } from '@shared/leagues'

/*
 * The page's DOM, as far as this needs it. The preload's types are Node's, without the DOM's, and
 * the preload runs before the page has an <html> element.
 */
interface Root {
  classList: { toggle(name: string, on: boolean): void }
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}
interface Page {
  document: {
    documentElement: Root | null
  }
  localStorage: { getItem(key: string): string | null; removeItem(key: string): void }
  matchMedia(query: string): { matches: boolean }
  MutationObserver: new (callback: () => void) => {
    observe(target: unknown, options: { childList: boolean }): void
    disconnect(): void
  }
}

function apply(root: Root, a: AppliedAppearance, league: string): void {
  // Grey is a light theme: only Dark takes the class; `data-theme` names all three.
  root.classList.toggle('dark', a.theme === 'dark')
  // The league's style is keyed on it too; without it the first frames paint the neutral style.
  root.setAttribute('data-league', league)
  for (const [name, value] of Object.entries(rootAttributes(a))) {
    if (value === null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }
}

/**
 * The Appearance options at start (D58), read from `metis.db` once and synchronously, with 1.4's
 * theme carried over from local storage the first time; and the document root given its marks the
 * moment <html> exists, before anything is painted. 1.4's key is removed once its theme is kept.
 * The renderer keeps them current after.
 */
export function appearanceAtStart(): StoredAppearance {
  const page = globalThis as unknown as Page
  const stored = startingAppearance(
    () => ipcRenderer.sendSync(IPC.appearanceInitial) as AppearanceAtStart,
    () => page.localStorage.getItem(LEGACY_THEME_KEY),
    (patch) => ipcRenderer.invoke(IPC.appearanceSet, patch),
    () => page.localStorage.removeItem(LEGACY_THEME_KEY)
  )
  try {
    const applied = resolveAppearance(stored, {
      dark: page.matchMedia('(prefers-color-scheme: dark)').matches,
      reducedMotion: page.matchMedia('(prefers-reduced-motion: reduce)').matches
    })
    const saved = page.localStorage.getItem(LEAGUE_KEY)
    // As the renderer does, the default league when nothing valid is saved.
    const league = isLeagueId(saved) ? saved : DEFAULT_LEAGUE
    const root = page.document.documentElement
    if (root) apply(root, applied, league)
    else {
      // A mutation's callback runs before the next paint, so the root is marked before the first.
      const watch = new page.MutationObserver(() => {
        const made = page.document.documentElement
        if (!made) return
        watch.disconnect()
        apply(made, applied, league)
      })
      watch.observe(page.document, { childList: true })
    }
  } catch {
    // No page to mark (a test): the renderer marks the root when it starts.
  }
  return stored
}
