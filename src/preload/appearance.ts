import { ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import {
  LEGACY_THEME_KEY,
  NOTHING_CHOSEN,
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

/** The row `metis.db` last answered the preload (see `Api.appearance.kept`). */
let kept: StoredAppearance = { ...NOTHING_CHOSEN }
// The carried theme's keep, while it is on its way: the answer waits for it, so a renderer that
// asks before it settles is not told the row from before it.
let pending: Promise<unknown> = Promise.resolve()
const row = (r: StoredAppearance): StoredAppearance => ({
  theme: r.theme,
  intensity: r.intensity,
  shine: r.shine,
  motion: r.motion,
  leagueStyles: r.leagueStyles
})
export const appearanceKept = (): Promise<StoredAppearance> =>
  pending.then(
    () => ({ ...kept }),
    () => ({ ...kept })
  )

/**
 * The Appearance options at start (D58), read from `metis.db` once and synchronously, with 1.4's
 * theme carried over from local storage the first time; and the document root given its marks the
 * moment <html> exists, before anything is painted. 1.4's key is removed once its theme is kept.
 * The renderer keeps them current after.
 */
export function appearanceAtStart(): StoredAppearance {
  const page = globalThis as unknown as Page
  const stored = startingAppearance(
    () => {
      const read = ipcRenderer.sendSync(IPC.appearanceInitial) as AppearanceAtStart
      if (read && !read.unreadable) kept = row(read)
      return read
    },
    () => page.localStorage.getItem(LEGACY_THEME_KEY),
    (patch) => {
      const keep = ipcRenderer.invoke(IPC.appearanceSet, patch).then((answer: StoredAppearance) => {
        kept = row(answer)
        return answer
      })
      pending = keep
      return keep
    },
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
