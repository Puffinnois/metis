import { useSyncExternalStore } from 'react'
import type { StatsView } from '@shared/stats/types'

/**
 * Which saved view a board stands for (D59, T1915). A view is named by its id and when it was first
 * saved, never by its id alone: SQLite gives a deleted view's id to the next view saved, so a bare id
 * could later name another view.
 */
export type ViewRef = string

export const viewRef = (v: Pick<StatsView, 'id' | 'createdAt'>): ViewRef => `${v.id}@${v.createdAt}`

/** The view of `views` a board standing for `ref` shows, if it is still saved. */
export const savedViewOf = <V extends Pick<StatsView, 'id' | 'createdAt'>>(
  views: readonly V[],
  ref: ViewRef | null
): V | null => (ref === null ? null : (views.find((v) => viewRef(v) === ref) ?? null))

/**
 * Where undo has moved a view. A view deleted and brought back is saved again, so it is another row; a
 * view saved as new and then undone leaves the board standing for the view it came from. A board holds
 * the view it was opened with; this says what that view is now. Kept for the session, as undo's steps
 * are.
 */
const links = new Map<ViewRef, ViewRef>()
let version = 0
const heard = new Set<() => void>()

/** A board standing for `from` stands for `to` from now on. */
export function relinkView(from: ViewRef, to: ViewRef): void {
  if (from === to) return
  links.set(from, to)
  version++
  for (const h of heard) h()
}

/** The view a board's view now is: itself, or where undo moved it, followed to the end. */
export function resolveView(ref: ViewRef | null): ViewRef | null {
  let at = ref
  const seen = new Set<ViewRef>()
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
