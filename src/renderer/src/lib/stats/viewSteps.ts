import { relinkView } from '@/lib/stats/viewLinks'
import { UndoRefused } from '@/lib/undo'
import type { LeaderboardBoard, StatsView } from '@shared/stats/types'

/**
 * Undo for saved views (D59, T1915). Views are the league's, one per name, whichever board saved them,
 * so their steps live in one place per league, not per screen. An undo that would write over or delete
 * a view saved since refuses, keeps the newer view and says why.
 */
export type ViewStep =
  | { kind: 'view-deleted'; view: StatsView }
  /** Saved under a new name; `from` is the view the board stood for before, which it stands for again. */
  | { kind: 'view-added'; id: number; name: string; updatedAt: string; from: number | null }
  /** Saved over `name`: `board` is what it held before, `id` and `updatedAt` what the save wrote. */
  | {
      kind: 'view-saved-over'
      name: string
      board: LeaderboardBoard
      id: number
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

export async function undoViewStep(step: ViewStep, store: ViewStore): Promise<void> {
  const now = await store.views()
  if (step.kind === 'view-deleted') {
    if (now.some((v) => sameName(v.name, step.view.name))) {
      throw new UndoRefused(`“${step.view.name}” was saved again since`)
    }
    const back = await store.save(step.view.name, step.view.board)
    relinkView(step.view.id, back.id)
    return
  }
  if (step.kind === 'view-added') {
    const v = now.find((x) => x.id === step.id)
    if (!v) throw new UndoRefused(`“${step.name}” is no longer saved`)
    if (v.updatedAt !== step.updatedAt) {
      throw new UndoRefused(`“${step.name}” was saved again since`)
    }
    await store.remove(v)
    if (step.from !== null) relinkView(step.id, step.from)
    return
  }
  const v = now.find((x) => sameName(x.name, step.name))
  if (!v) throw new UndoRefused(`“${step.name}” was deleted since`)
  if (v.id !== step.id || v.updatedAt !== step.updatedAt) {
    throw new UndoRefused(`“${step.name}” was saved again since`)
  }
  await store.save(v.name, step.board)
}
