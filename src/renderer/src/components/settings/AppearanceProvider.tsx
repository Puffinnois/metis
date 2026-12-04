import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import {
  AppearanceContext,
  applyToRoot,
  notSavedLine,
  resolveAppearance,
  systemPrefs,
  withPatch,
  type AppearanceState,
  type SystemPrefs
} from '@/lib/appearance'
import type { AppearancePatch, StoredAppearance } from '@shared/appearance'

/**
 * Holds the Appearance options (D58) and applies them to the document root whenever they or the
 * system's preferences change. `initial` is what the preload read and applied before the first paint.
 *
 * A change is shown at once and sent to `metis.db`. Only the latest request's answer is put on
 * screen, so two quick changes never flash the first one's row; a change that cannot be kept puts
 * the screen back to what `metis.db` last answered and says so.
 *
 * `keptAtStart` is that answer before any of this provider's own: the row the preload read, or the
 * row after 1.4's carried theme was kept. Not `initial`, which shows a carried theme whose keep may
 * have failed: restoring it would bring back a theme metis.db does not hold. It waits for that keep
 * when it is still on its way, so a first change failing before it answers is not put back to the
 * row from before it.
 */
export function AppearanceProvider({
  initial,
  keptAtStart = async () => initial,
  children
}: {
  initial: StoredAppearance
  keptAtStart?: () => Promise<StoredAppearance>
  children: React.ReactNode
}): React.JSX.Element {
  const [stored, setStored] = useState(initial)
  const [system, setSystem] = useState<SystemPrefs>(systemPrefs)
  const [notSaved, setNotSaved] = useState<string | null>(null)
  // What metis.db holds, as its last answer to this provider gave it (null before the first); and
  // the number of the latest request.
  const kept = useRef<StoredAppearance | null>(null)
  const latest = useRef(0)
  // The latest request sent when a failure was heard: only an answer to a later one clears the line.
  const failedAt = useRef(0)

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

  const set = useCallback(
    (patch: AppearancePatch) => {
      const request = ++latest.current
      setStored((s) => withPatch(s, patch))
      void api.appearance.set(patch).then(
        (row) => {
          kept.current = row
          if (request !== latest.current) return
          setStored(row)
          if (request > failedAt.current) setNotSaved(null)
        },
        (err: unknown) => {
          failedAt.current = latest.current
          setNotSaved(notSavedLine(err))
          // A later change is still on its way; its answer, or its failure, sets the screen.
          if (request !== latest.current) return
          if (kept.current) return setStored(kept.current)
          // Nothing answered here yet: the start's answer, once the carried theme's keep settles,
          // unless a later change or answer has come in the meantime.
          void keptAtStart().then((row) => {
            if (request === latest.current && kept.current === null) setStored(row)
          })
        }
      )
    },
    [keptAtStart]
  )
  const dismissNotSaved = useCallback(() => setNotSaved(null), [])

  const value = useMemo<AppearanceState>(
    () => ({ stored, system, set, notSaved, dismissNotSaved }),
    [stored, system, set, notSaved, dismissNotSaved]
  )
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}
