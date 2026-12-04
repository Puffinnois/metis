import { useSyncExternalStore } from 'react'

/**
 * Which saved view a board stands for, when undo has put a view back under a new id (D59, T1915). A
 * view deleted and brought back is saved again, so it gets a new id; a view saved as new and then
 * undone leaves the board standing for the view it came from. A board holds the id it was opened with;
 * this says what that id now means. Kept for the session, as undo's steps are.
 */
const links = new Map<number, number>()
let version = 0
const heard = new Set<() => void>()

/** A board standing for `from` stands for `to` from now on. */
export function relinkView(from: number, to: number): void {
  if (from === to) return
  links.set(from, to)
  version++
  for (const h of heard) h()
}

/** The view an id now stands for: itself, or where undo moved it, followed to the end. */
export function resolveView(id: number | null): number | null {
  let at = id
  const seen = new Set<number>()
  while (at !== null && links.has(at) && !seen.has(at)) {
    seen.add(at)
    at = links.get(at)!
  }
  return at
}

const subscribe = (h: () => void): (() => void) => {
  heard.add(h)
  return () => heard.delete(h)
}

/** Re-renders a screen when a link changes; its value is only a version. */
export const useViewLinks = (): number =>
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version
  )

/** For tests: no links. */
export function resetViewLinks(): void {
  links.clear()
  version++
  for (const h of heard) h()
}
