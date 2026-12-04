import { afterEach, describe, expect, it } from 'vitest'
import { undoViewStep, viewsPlace, type ViewStep, type ViewStore } from '@/lib/stats/viewSteps'
import { relinkView, resetViewLinks, resolveView, viewRef } from '@/lib/stats/viewLinks'
import { forgetUndo, pushUndo, resetUndo, undoSteps, UndoRefused } from '@/lib/undo'
import type { LeaderboardBoard, StatsView } from '@shared/stats/types'

afterEach(() => {
  resetViewLinks()
  resetUndo()
})

const board = (tab: string): LeaderboardBoard => ({
  entity: 'player',
  tab,
  columns: ['pts'],
  sort: { by: 'pts', dir: 'desc' },
  mode: 'perGame',
  qualifiedOnly: true,
  team: null
})

/**
 * A league's views as metis.db keeps them, one per name: a save of a name keeps its id and creation,
 * and a new view takes the highest id plus one, as SQLite gives it, so a deleted view's id comes again.
 */
function store(initial: StatsView[]): ViewStore & { list: () => StatsView[] } {
  let saved = [...initial]
  let tick = 0
  return {
    list: () => saved,
    views: async () => saved,
    save: async (name, b) => {
      const was = saved.find((v) => v.name === name)
      const at = `u${++tick}`
      const id = was?.id ?? Math.max(0, ...saved.map((v) => v.id)) + 1
      const v = { id, name, board: b, createdAt: was?.createdAt ?? at, updatedAt: at }
      saved = [...saved.filter((x) => x !== was), v]
      return v
    },
    remove: async (v) => {
      saved = saved.filter((x) => x.id !== v.id)
    }
  }
}

const clutch: StatsView = {
  id: 1,
  name: 'Clutch',
  board: board('G'),
  createdAt: 't1',
  updatedAt: 't1'
}

const PLACE = viewsPlace('nba')

/** What the screen does: a change made and its step pushed. */
const push = (step: ViewStep): void => {
  pushUndo(PLACE, step.kind, step, { kind: 'lasting', toast: 'x' })
}

/** What Ctrl+Z does: the latest step taken off and undone, as it stands on the stack now. */
async function undo(s: ViewStore): Promise<void> {
  const top = undoSteps().at(-1)!
  forgetUndo((x) => x.id !== top.id)
  await undoViewStep(top.data as ViewStep, s)
}

describe('undoing a saved view’s change (T1915)', () => {
  it('brings a deleted view back, and a board standing for it stands for it again', async () => {
    const s = store([])
    await undoViewStep({ kind: 'view-deleted', view: clutch }, s)
    expect(s.list().map((v) => v.name)).toEqual(['Clutch'])
    expect(resolveView(viewRef(clutch))).toBe(viewRef(s.list()[0]))
  })

  it('refuses to bring a view back over one saved under its name since (another screen’s)', async () => {
    const teams = {
      id: 7,
      name: 'Clutch',
      board: { ...board('offense'), entity: 'team' as const },
      createdAt: 't9',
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
      ref: viewRef(clutch),
      prev: 't1',
      updatedAt: 't3'
    }
    await expect(undoViewStep(step, s)).rejects.toBeInstanceOf(UndoRefused)
    expect(s.list()[0].board.tab).toBe('F')
    await expect(undoViewStep(step, store([]))).rejects.toThrow('“Clutch” was deleted since')
    // Another view of that name, with the old one's id: not the view saved over.
    const other = store([{ ...clutch, createdAt: 't2', updatedAt: 't3' }])
    await expect(undoViewStep(step, other)).rejects.toThrow('“Clutch” was saved again since')
    const fresh = store([{ ...clutch, board: board('F'), updatedAt: 't3' }])
    await undoViewStep(step, fresh)
    expect(fresh.list()[0].board.tab).toBe('G')
  })

  it('refuses to delete a view saved as new once it was saved again; else relinks to the view before', async () => {
    const b = { id: 2, name: 'B', board: board('C'), createdAt: 't2', updatedAt: 't2' }
    const step = {
      kind: 'view-added' as const,
      ref: viewRef(b),
      name: 'B',
      updatedAt: 't2',
      from: viewRef(clutch)
    }
    const again = store([clutch, { ...b, updatedAt: 't8' }])
    await expect(undoViewStep(step, again)).rejects.toThrow('“B” was saved again since')
    expect(again.list()).toHaveLength(2)
    await expect(undoViewStep(step, store([clutch]))).rejects.toThrow('“B” is no longer saved')
    const s = store([clutch, b])
    await undoViewStep(step, s)
    expect(s.list()).toEqual([clutch])
    // The board stood for B: it stands for A again, as it was before Save as new.
    expect(resolveView(viewRef(b))).toBe(viewRef(clutch))
  })
})

describe('undo’s own writes are not changes made since (T1915, review A)', () => {
  it('save over A, delete A, undo, undo: A comes back, then holds what it held before the save', async () => {
    const s = store([clutch])
    const over = await s.save('Clutch', board('F'))
    push({
      kind: 'view-saved-over',
      name: 'Clutch',
      board: clutch.board,
      ref: viewRef(over),
      prev: clutch.updatedAt,
      updatedAt: over.updatedAt
    })
    await s.remove(over)
    push({ kind: 'view-deleted', view: over })
    await undo(s)
    expect(s.list()[0].board.tab).toBe('F')
    await undo(s)
    expect(s.list().map((v) => [v.name, v.board.tab])).toEqual([['Clutch', 'G']])
    expect(undoSteps()).toEqual([])
  })

  it('save as new B, delete B, undo, undo: B comes back, then goes', async () => {
    const s = store([clutch])
    const b = await s.save('B', board('C'))
    push({
      kind: 'view-added',
      ref: viewRef(b),
      name: 'B',
      updatedAt: b.updatedAt,
      from: viewRef(clutch)
    })
    await s.remove(b)
    push({ kind: 'view-deleted', view: b })
    await undo(s)
    expect(s.list().map((v) => v.name)).toEqual(['Clutch', 'B'])
    await undo(s)
    expect(s.list()).toEqual([clutch])
  })

  it('two saves over A, delete A, then three undos put back each board in turn', async () => {
    const s = store([clutch])
    let was = clutch
    for (const tab of ['F', 'C']) {
      const now = await s.save('Clutch', board(tab))
      push({
        kind: 'view-saved-over',
        name: 'Clutch',
        board: was.board,
        ref: viewRef(now),
        prev: was.updatedAt,
        updatedAt: now.updatedAt
      })
      was = now
    }
    await s.remove(was)
    push({ kind: 'view-deleted', view: was })
    const tabs: string[] = []
    for (let i = 0; i < 3; i++) {
      await undo(s)
      tabs.push(s.list()[0].board.tab)
    }
    expect(tabs).toEqual(['C', 'F', 'G'])
  })

  it('a later change still refuses: a save over A by the reader after undo’s write', async () => {
    const s = store([clutch])
    const over = await s.save('Clutch', board('F'))
    push({
      kind: 'view-saved-over',
      name: 'Clutch',
      board: clutch.board,
      ref: viewRef(over),
      prev: clutch.updatedAt,
      updatedAt: over.updatedAt
    })
    await s.remove(over)
    push({ kind: 'view-deleted', view: over })
    await undo(s)
    await s.save('Clutch', board('C'))
    await expect(undo(s)).rejects.toThrow('“Clutch” was saved again since')
  })
})

describe('a view is its id and when it was first saved, never its id alone (T1915, review B)', () => {
  it('A, save as new B, undo, save as new C with B’s id: a board standing for C stands for C', async () => {
    const s = store([clutch])
    const b = await s.save('B', board('C'))
    push({
      kind: 'view-added',
      ref: viewRef(b),
      name: 'B',
      updatedAt: b.updatedAt,
      from: viewRef(clutch)
    })
    await undo(s)
    expect(resolveView(viewRef(b))).toBe(viewRef(clutch))
    const c = await s.save('C', board('F'))
    expect(c.id).toBe(b.id)
    expect(resolveView(viewRef(c))).toBe(viewRef(c))
  })

  it('A, B, delete B, save C with B’s id, undo the deletion: a board standing for C stays on C', async () => {
    const s = store([clutch])
    const b = await s.save('B', board('C'))
    await s.remove(b)
    push({ kind: 'view-deleted', view: b })
    const c = await s.save('C', board('F'))
    expect(c.id).toBe(b.id)
    await undo(s)
    const back = s.list().find((v) => v.name === 'B')!
    expect(back.id).not.toBe(b.id)
    expect(resolveView(viewRef(b))).toBe(viewRef(back))
    expect(resolveView(viewRef(c))).toBe(viewRef(c))
  })

  it('links follow a chain to its end and stop at a loop', () => {
    relinkView('1@a', '2@b')
    relinkView('2@b', '3@c')
    expect(resolveView('1@a')).toBe('3@c')
    relinkView('3@c', '1@a')
    expect(resolveView('1@a')).not.toBeNull()
  })
})
