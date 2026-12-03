import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import {
  AppearanceContext,
  applyToRoot,
  resolveAppearance,
  systemPrefs,
  withPatch,
  type AppearanceState,
  type SystemPrefs
} from '@/lib/appearance'
import type { AppearancePatch, StoredAppearance } from '@shared/appearance'

/**
 * Holds the Appearance options (D58) and applies them to the document root whenever they or the
 * system's preferences change. `initial` is what `main.tsx` applied before the first render.
 */
export function AppearanceProvider({
  initial,
  children
}: {
  initial: StoredAppearance
  children: React.ReactNode
}): React.JSX.Element {
  const [stored, setStored] = useState(initial)
  const [system, setSystem] = useState<SystemPrefs>(systemPrefs)

  // The system's colour scheme and reduced-motion setting, followed while they are not chosen.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const queries = [
      window.matchMedia('(prefers-color-scheme: dark)'),
      window.matchMedia('(prefers-reduced-motion: reduce)')
    ]
    const onChange = (): void => setSystem(systemPrefs())
    for (const q of queries) q.addEventListener('change', onChange)
    return () => {
      for (const q of queries) q.removeEventListener('change', onChange)
    }
  }, [])

  // Before paint, so a choice shows in the frame it is made.
  useLayoutEffect(() => {
    applyToRoot(resolveAppearance(stored, system))
  }, [stored, system])

  const set = useCallback((patch: AppearancePatch) => {
    setStored((s) => withPatch(s, patch))
    void api.appearance
      .set(patch)
      .then(setStored)
      .catch(() => undefined)
  }, [])

  const value = useMemo<AppearanceState>(() => ({ stored, system, set }), [stored, system, set])
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}
