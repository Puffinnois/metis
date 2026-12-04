import { relinkView, resolveView, savedViewOf, viewRef, type ViewRef } from '@/lib/stats/viewLinks'
import { rewriteUndo, UndoRefused } from '@/lib/undo'
import type { LeaderboardBoard, StatsView } from '@shared/stats/types'

/**
 * Undo for saved views (D59, T1915). Views are the league's, one per name, whichever board saved them,
 * so their steps live in one place per league, not per screen. An undo that would write over or delete
 * a view saved since refuses, keeps the newer view and says why. A view is named by its id and when it
 * was first saved (`ViewRef`), never by its id alone, which SQLite gives again once a view is deleted.
 */
export type ViewStep =
  | { kind: 'view-deleted'; view: StatsView }
  /** Saved under a new name; `from` is the view the board stood for before, which it stands for again. */
  | { kind: 'view-added'; ref: ViewRef; name: string; updatedAt: string; from: ViewRef | null }
  /**
   * Saved over `name`: `board` is what it held before, `prev` when that was written, `updatedAt` when
   * the save wrote over it.
   */
  | {
      kind: 'view-saved-over'
      name: string
      board: LeaderboardBoard
      ref: ViewRef
      prev: string
      updatedAt: string
    }

export const viewsPlace = (league: string): string => `views|${league}`

const sameName = (a: string, b: string): boolean =>
  a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0

export interface ViewStore {
  /** The league's views as saved now. */
  views: () => Promise<StatsView[]>
  save: (name: string, board: LeaderboardBoard) => Promise<StatsView>
  remove: (view: StatsView) => Promise<void>
}

const isViewStep = (data: unknown): data is ViewStep =>
  typeof data === 'object' && data !== null && String((data as ViewStep).kind).startsWith('view-')

const refOf = (s: ViewStep): ViewRef => (s.kind === 'view-deleted' ? viewRef(s.view) : s.ref)
const writtenAt = (s: ViewStep): string =>
  s.kind === 'view-deleted' ? s.view.updatedAt : s.updatedAt

/**
 * Undo has written a view itself: the steps still kept that name it as it was (`ref`, written at
 * `was`) name it as it is now, so the step beneath does not take undo's own write for a change made
 * since and refuse. A step naming the view as written at another time is left as it is: it still sees
 * a later change.
 */
function rewritten(ref: ViewRef, was: string, now: StatsView): void {
  const to = viewRef(now)
  rewriteUndo(
    (place) => place.startsWith('views|'),
    (data) => {
      if (!isViewStep(data)) return data
      let s: ViewStep = data
      // A view brought back is another row: every step naming the old row names the new one.
      if (refOf(s) === ref && to !== ref) {
        s =
          s.kind === 'view-deleted'
            ? { ...s, view: { ...s.view, id: now.id, createdAt: now.createdAt } }
            : { ...s, ref: to }
      }
      if (s.kind === 'view-added' && s.from === ref) s = { ...s, from: to }
      if (refOf(s) === to && writtenAt(s) === was) {
        s =
          s.kind === 'view-deleted'
            ? { ...s, view: { ...s.view, updatedAt: now.updatedAt } }
            : { ...s, updatedAt: now.updatedAt }
      }
      return s === data ? data : s
    }
  )
}

export async function undoViewStep(step: ViewStep, store: ViewStore): Promise<void> {
  const now = await store.views()
  if (step.kind === 'view-deleted') {
    if (now.some((v) => sameName(v.name, step.view.name))) {
      throw new UndoRefused(`“${step.view.name}” was saved again since`)
    }
    const back = await store.save(step.view.name, step.view.board)
    rewritten(viewRef(step.view), step.view.updatedAt, back)
    relinkView(viewRef(step.view), viewRef(back))
    return
  }
  if (step.kind === 'view-added') {
    const v = savedViewOf(now, step.ref)
    if (!v) throw new UndoRefused(`“${step.name}” is no longer saved`)
    if (v.updatedAt !== step.updatedAt) {
      throw new UndoRefused(`“${step.name}” was saved again since`)
    }
    await store.remove(v)
    const from = resolveView(step.from)
    if (from !== null) relinkView(step.ref, from)
    return
  }
  const v = now.find((x) => sameName(x.name, step.name))
  if (!v) throw new UndoRefused(`“${step.name}” was deleted since`)
  if (viewRef(v) !== step.ref || v.updatedAt !== step.updatedAt) {
    throw new UndoRefused(`“${step.name}” was saved again since`)
  }
  const back = await store.save(v.name, step.board)
  // The view holds again what it held before this save, so a step beneath that wrote that is matched.
  rewritten(step.ref, step.prev, back)
}
