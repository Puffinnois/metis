// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  canUndo,
  dropUndo,
  hasOwnUndo,
  pushUndo,
  resetUndo,
  rewriteUndo,
  UndoRefused,
  undoLast,
  undoStep,
  undoSteps,
  UNDO_MAX,
  UNDO_MERGE_MS,
  useUndoHandler,
  useUndoToast
} from '@/lib/undo'
import { createSessionStore, showScreen } from '@/lib/stats/session'

let now = 0
beforeEach(() => {
  now = 10_000
  resetUndo(() => now)
})
afterEach(() => resetUndo())

/** A page at `place` whose handler records what it is handed. */
function page(place: string): unknown[] {
  const got: unknown[] = []
  renderHook(() => useUndoHandler(place, (d) => void got.push(d)))
  return got
}

describe('the undo stack (D59)', () => {
  it('takes back the latest step of the page on show, one at a time, and names it', async () => {
    const got = page('players|nba')
    pushUndo('players|nba', 'the sort by Points', 1)
    now += 5000
    pushUndo('teams|nba', 'the columns', 2)
    now += 5000
    pushUndo('players|nba', 'per 36 minutes', 3)
    const toast = renderHook(() => useUndoToast())
    expect(await undoLast('players|nba')).toBe(true)
    expect(got).toEqual([3])
    expect(toast.result.current?.text).toBe('Undone: per 36 minutes')
    expect(toast.result.current?.step).toBeUndefined()
    await undoLast('players|nba')
    expect(got).toEqual([3, 1])
    expect(await undoLast('players|nba')).toBe(false)
    // The other page's step is still there for it.
    expect(canUndo('teams|nba')).toBe(true)
  })

  it('merges changes of the same thing within a second, keeping the state from before the first', () => {
    pushUndo('players|nba', 'the filter Age at least 2', { before: 'none' })
    now += UNDO_MERGE_MS - 1
    pushUndo('players|nba', 'the filter Age at least 2', { before: 'Age ≥ 2' })
    expect(undoSteps()).toHaveLength(1)
    expect(undoSteps()[0].data).toEqual({ before: 'none' })
    now += UNDO_MERGE_MS
    pushUndo('players|nba', 'the filter Age at least 2', { before: 'later' })
    expect(undoSteps()).toHaveLength(2)
  })

  it('merges on the setting changed, not its words: a value typed is one step', () => {
    pushUndo('players|nba', 'the filter Points at least 1', 'before', { key: 'filter:0' })
    now += 300
    pushUndo('players|nba', 'the filter Points at least 12', 'after 1', { key: 'filter:0' })
    now += 300
    pushUndo('players|nba', 'the filter Points at least 125', 'after 12', { key: 'filter:0' })
    expect(undoSteps()).toHaveLength(1)
    expect(undoSteps()[0]).toMatchObject({
      data: 'before',
      label: 'the filter Points at least 125'
    })
    // Another condition is another step.
    now += 300
    pushUndo('players|nba', 'the filter Age at least 2', 'x', { key: 'filter:1' })
    expect(undoSteps()).toHaveLength(2)
  })

  it('keeps a step whose undo failed, to try again; drops one refused, saying why', async () => {
    let fail = true
    const got: unknown[] = []
    renderHook(() =>
      useUndoHandler('views|nba', (d) => {
        if (d === 'refuse') throw new UndoRefused('“Clutch” was saved again since')
        if (fail) throw new Error('The disk is full')
        got.push(d)
      })
    )
    pushUndo('views|nba', 'deleting “A”', 'a', { kind: 'lasting' })
    const toast = renderHook(() => useUndoToast())
    await undoLast('views|nba')
    expect(toast.result.current?.text).toBe('Could not undo deleting “A”: The disk is full')
    expect(canUndo('views|nba')).toBe(true)
    fail = false
    await undoLast('views|nba')
    expect(got).toEqual(['a'])
    now += 5000
    pushUndo('views|nba', 'deleting “Clutch”', 'refuse', { kind: 'lasting' })
    await undoLast('views|nba')
    expect(toast.result.current?.text).toBe('Not undone: “Clutch” was saved again since')
    expect(canUndo('views|nba')).toBe(false)
  })

  it('drops a step whose undo fails twice, in its place till then, so the one beneath is reached', async () => {
    const got: unknown[] = []
    renderHook(() =>
      useUndoHandler('views|nba', (d) => {
        if (d === 'broken') throw new Error('The disk is full')
        got.push(d)
      })
    )
    pushUndo('views|nba', 'deleting “A”', 'a', { kind: 'lasting' })
    now += 5000
    pushUndo('views|nba', 'deleting “B”', 'broken', { kind: 'lasting' })
    const toast = renderHook(() => useUndoToast())
    await undoLast('views|nba')
    expect(toast.result.current?.text).toBe('Could not undo deleting “B”: The disk is full')
    // Still on top: the order holds.
    expect(undoSteps().map((s) => s.data)).toEqual(['a', 'broken'])
    await undoLast('views|nba')
    expect(toast.result.current?.text).toBe(
      'Could not undo deleting “B”: The disk is full; left as it is'
    )
    expect(undoSteps().map((s) => s.data)).toEqual(['a'])
    await undoLast('views|nba')
    expect(got).toEqual(['a'])
    expect(toast.result.current?.text).toBe('Undone: deleting “A”')
  })

  it('rewrites the data of the steps kept, at the places asked, and no others', () => {
    pushUndo('views|nba', 'saving “A”', { ref: '1@a' }, { kind: 'lasting' })
    now += 5000
    pushUndo('players|nba', 'the columns', { ref: '1@a' })
    const before = undoSteps()
    rewriteUndo(
      (place) => place.startsWith('views|'),
      (d) => ({ ...(d as object), ref: '2@b' })
    )
    expect(undoSteps().map((s) => s.data)).toEqual([{ ref: '2@b' }, { ref: '1@a' }])
    expect(undoSteps()[1]).toBe(before[1])
  })

  it('takes the latest step among several places: a board’s and its league’s views', async () => {
    const board = page('players|nba')
    const views = page('views|nba')
    pushUndo('players|nba', 'the columns', 1)
    now += 5000
    pushUndo('views|nba', 'deleting “A”', 2, { kind: 'lasting' })
    await undoLast(['players|nba', 'views|nba'])
    expect(views).toEqual([2])
    await undoLast(['players|nba', 'views|nba'])
    expect(board).toEqual([1])
  })

  it('keeps at most a hundred steps', () => {
    for (let i = 0; i < UNDO_MAX + 5; i++) {
      now += UNDO_MERGE_MS
      pushUndo('players|nba', `step ${i}`, i)
    }
    expect(undoSteps()).toHaveLength(UNDO_MAX)
    expect(undoSteps()[0].data).toBe(5)
  })

  it('a step that loses something offers Undo in the toast, and the button takes that step back', async () => {
    const got = page('players|nba')
    const step = pushUndo('players|nba', 'deleting “Clutch threes”', 'view', {
      kind: 'lasting',
      toast: 'Deleted “Clutch threes”'
    })
    const toast = renderHook(() => useUndoToast())
    expect(toast.result.current).toMatchObject({ text: 'Deleted “Clutch threes”', step: step.id })
    expect(await undoStep(step.id)).toBe(true)
    expect(got).toEqual(['view'])
    expect(await undoStep(step.id)).toBe(false)
  })

  it('an ordered toast’s Undo never reaches over a later step of its place (T1916)', async () => {
    const got = page('tray|nba')
    const removed = pushUndo('tray|nba', 'removing B from Compare', 'A B C', {
      kind: 'lasting',
      ordered: true,
      toast: 'Removed B from Compare'
    })
    const toast = renderHook(() => useUndoToast())
    expect(toast.result.current?.step).toBe(removed.id)
    // A later pick at the same place, with no toast of its own, takes the old toast away.
    now += 2000
    act(
      () =>
        void pushUndo('tray|nba', 'adding D to Compare', 'A C', { kind: 'lasting', ordered: true })
    )
    expect(toast.result.current).toBeNull()
    // And the old step, pressed anyway, is refused and kept.
    expect(await act(() => undoStep(removed.id))).toBe(true)
    expect(got).toEqual([])
    expect(undoSteps().map((s) => s.label)).toEqual([
      'removing B from Compare',
      'adding D to Compare'
    ])
    expect(toast.result.current?.text).toMatch(/^Not undone: removing B from Compare/)
    // Ctrl+Z takes them back in order.
    await act(() => undoLast('tray|nba'))
    await act(() => undoLast('tray|nba'))
    expect(got).toEqual(['A C', 'A B C'])
  })

  it('keeps a standalone step’s toast, and its Undo, after a later step of its place', async () => {
    // Views and stars stand alone (not `ordered`): each toast takes back its own step, as on 1.4.
    const got = page('views|nba')
    const deleted = pushUndo('views|nba', 'deleting “Clutch”', 'clutch', {
      kind: 'lasting',
      toast: 'Deleted “Clutch”'
    })
    const toast = renderHook(() => useUndoToast())
    now += 2000
    act(() => void pushUndo('views|nba', 'saving “Foo”', 'foo', { kind: 'lasting' }))
    expect(toast.result.current?.step).toBe(deleted.id)
    await act(() => undoStep(deleted.id))
    expect(got).toEqual(['clutch'])
    expect(toast.result.current?.text).toBe('Undone: deleting “Clutch”')
    expect(undoSteps().map((s) => s.label)).toEqual(['saving “Foo”'])
  })

  it('drops a step that did not happen, with its toast, without undoing it', () => {
    const got = page('stars|nba')
    const step = pushUndo('stars|nba', 'taking the star off X', 'x', {
      kind: 'lasting',
      toast: 'Took the star off X'
    })
    const toast = renderHook(() => useUndoToast())
    act(() => dropUndo(step.id))
    expect(undoSteps()).toHaveLength(0)
    expect(toast.result.current).toBeNull()
    expect(got).toEqual([])
  })

  it('keeps a toast when a later step is at another place', () => {
    const removed = pushUndo('tray|nba', 'removing B from Compare', 'x', {
      kind: 'lasting',
      ordered: true,
      toast: 'Removed B from Compare'
    })
    const toast = renderHook(() => useUndoToast())
    act(() => void pushUndo('players|nba', 'the sort by Points', 'y'))
    expect(toast.result.current?.step).toBe(removed.id)
  })

  it('leaves a step alone when no page can put it back', async () => {
    pushUndo('players|wnba', 'the columns', 1)
    expect(await undoLast('players|wnba')).toBe(false)
    expect(canUndo('players|wnba')).toBe(true)
  })

  it('says so when a step cannot be put back', async () => {
    renderHook(() =>
      useUndoHandler('players|nba', () => Promise.reject(new Error('The view was not saved')))
    )
    pushUndo('players|nba', 'deleting “A”', 1)
    const toast = renderHook(() => useUndoToast())
    await undoLast('players|nba')
    expect(toast.result.current?.text).toBe('Could not undo deleting “A”: The view was not saved')
  })

  it('forgets a screen’s own steps when another screen is shown, and keeps the lasting ones', () => {
    pushUndo('players|nba', 'the sort by Points', 1)
    pushUndo('players|nba', 'deleting “A”', 2, { kind: 'lasting' })
    pushUndo('players|wnba', 'the columns', 3)
    const store = createSessionStore()
    showScreen(store, 'players')
    expect(undoSteps()).toHaveLength(3)
    showScreen(store, 'home')
    expect(undoSteps().map((s) => s.data)).toEqual([2])
  })

  it('hands a step to the handler of the page as it is now, not as it was when pushed', async () => {
    const got: string[] = []
    const { rerender } = renderHook(
      ({ name }: { name: string }) => useUndoHandler('players|nba', () => void got.push(name)),
      { initialProps: { name: 'first' } }
    )
    pushUndo('players|nba', 'the columns', 1)
    rerender({ name: 'second' })
    await undoLast('players|nba')
    expect(got).toEqual(['second'])
  })
})

describe('Ctrl+Z inside a text field', () => {
  it('stays the field’s own; on a button, a select or the page, it is the app’s', () => {
    const el = (html: string): Element => {
      const d = document.createElement('div')
      d.innerHTML = html
      return d.firstElementChild!
    }
    expect(hasOwnUndo(el('<input type="text">'))).toBe(true)
    expect(hasOwnUndo(el('<input type="date">'))).toBe(true)
    expect(hasOwnUndo(el('<input>'))).toBe(true)
    expect(hasOwnUndo(el('<textarea></textarea>'))).toBe(true)
    expect(hasOwnUndo(el('<input type="checkbox">'))).toBe(false)
    expect(hasOwnUndo(el('<select></select>'))).toBe(false)
    expect(hasOwnUndo(el('<button></button>'))).toBe(false)
    expect(hasOwnUndo(document.body)).toBe(false)
    vi.restoreAllMocks()
  })
})
