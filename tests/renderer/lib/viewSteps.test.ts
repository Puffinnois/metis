import { afterEach, describe, expect, it } from 'vitest'
import { undoViewStep, type ViewStore } from '@/lib/stats/viewSteps'
import { resetViewLinks, resolveView } from '@/lib/stats/viewLinks'
import { UndoRefused } from '@/lib/undo'
import type { LeaderboardBoard, StatsView } from '@shared/stats/types'

afterEach(resetViewLinks)

const board = (tab: string): LeaderboardBoard => ({
  entity: 'player',
  tab,
  columns: ['pts'],
  sort: { by: 'pts', dir: 'desc' },
  mode: 'perGame',
  qualifiedOnly: true,
  team: null
})

/** A league's views as metis.db keeps them, one per name. */
function store(initial: StatsView[]): ViewStore & { list: () => StatsView[] } {
  let saved = [...initial]
  let next = 100
  let tick = 0
  return {
    list: () => saved,
    views: async () => saved,
    save: async (name, b) => {
      const was = saved.find((v) => v.name === name)
      const v = { id: was?.id ?? next++, name, board: b, updatedAt: `u${++tick}` }
      saved = [...saved.filter((x) => x !== was), v]
      return v
    },
    remove: async (v) => {
      saved = saved.filter((x) => x.id !== v.id)
    }
  }
}

const clutch: StatsView = { id: 1, name: 'Clutch', board: board('G'), updatedAt: 't1' }

describe('undoing a saved view’s change (T1915)', () => {
  it('brings a deleted view back, and a board standing for it stands for it again', async () => {
    const s = store([])
    await undoViewStep({ kind: 'view-deleted', view: clutch }, s)
    expect(s.list().map((v) => v.name)).toEqual(['Clutch'])
    expect(resolveView(1)).toBe(s.list()[0].id)
  })

  it('refuses to bring a view back over one saved under its name since (another screen’s)', async () => {
    const teams = {
      id: 7,
      name: 'Clutch',
      board: { ...board('offense'), entity: 'team' as const },
      updatedAt: 't9'
    }
    const s = store([teams])
    await expect(undoViewStep({ kind: 'view-deleted', view: clutch }, s)).rejects.toThrow(
      new UndoRefused('“Clutch” was saved again since')
    )
    expect(s.list()).toEqual([teams])
  })

  it('refuses to put an old view back over a newer save, or one deleted since', async () => {
    const s = store([{ ...clutch, board: board('F'), updatedAt: 't5' }])
    const step = {
      kind: 'view-saved-over' as const,
      name: 'Clutch',
      board: board('G'),
      id: 1,
      updatedAt: 't3'
    }
    await expect(undoViewStep(step, s)).rejects.toBeInstanceOf(UndoRefused)
    expect(s.list()[0].board.tab).toBe('F')
    await expect(undoViewStep(step, store([]))).rejects.toThrow('“Clutch” was deleted since')
    const fresh = store([{ ...clutch, board: board('F'), updatedAt: 't3' }])
    await undoViewStep(step, fresh)
    expect(fresh.list()[0].board.tab).toBe('G')
  })

  it('refuses to delete a view saved as new once it was saved again; else relinks to the view before', async () => {
    const step = { kind: 'view-added' as const, id: 2, name: 'B', updatedAt: 't2', from: 1 }
    const again = store([clutch, { id: 2, name: 'B', board: board('C'), updatedAt: 't8' }])
    await expect(undoViewStep(step, again)).rejects.toThrow('“B” was saved again since')
    expect(again.list()).toHaveLength(2)
    await expect(undoViewStep(step, store([clutch]))).rejects.toThrow('“B” is no longer saved')
    const s = store([clutch, { id: 2, name: 'B', board: board('C'), updatedAt: 't2' }])
    await undoViewStep(step, s)
    expect(s.list()).toEqual([clutch])
    // The board stood for B: it stands for A again, as it was before Save as new.
    expect(resolveView(2)).toBe(1)
  })
})
