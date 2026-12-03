import { createContext, useContext } from 'react'
import type { PicturesState } from '@shared/pictures'

/**
 * Whether pictures are shown (D57, D58), as `PicturesProvider` keeps it. Off until the main process
 * answers, so nothing is asked for before the setting is known.
 */
export const PicturesContext = createContext<PicturesState>({ on: false, available: false })

export function usePictures(): PicturesState {
  return useContext(PicturesContext)
}

/** The screen's density, read once a render: a 2x screen asks for the size twice as large. */
export function density(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
}
