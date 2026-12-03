import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { PicturesContext } from '@/lib/picturesState'
import type { PicturesState } from '@shared/pictures'

/**
 * Reads the pictures switch from the main process and keeps it current: turning pictures off in
 * Settings applies to every logo and headshot at once.
 */
export function PicturesProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [state, setState] = useState<PicturesState>({ on: false, available: false })
  useEffect(() => {
    let live = true
    void api.pictures
      .state()
      .then((s) => live && setState(s))
      .catch(() => undefined)
    const off = api.pictures.onChanged(setState)
    return () => {
      live = false
      off()
    }
  }, [])
  return <PicturesContext.Provider value={state}>{children}</PicturesContext.Provider>
}
