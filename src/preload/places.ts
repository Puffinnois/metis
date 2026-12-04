import { ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type { KeptPlaces } from '@shared/places'

/**
 * Where each league was left (D59), read from `metis.db` once and synchronously as the page starts, so
 * the renderer's first screen is that place and no other is painted first. Nothing where the read
 * fails: every league then starts as on a first run.
 */
export function placesAtStart(): KeptPlaces {
  try {
    const read = ipcRenderer.sendSync(IPC.placesInitial) as KeptPlaces | null
    return read && typeof read === 'object' ? read : {}
  } catch {
    return {}
  }
}
