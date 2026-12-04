// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import {
  canUndo,
  hasOwnUndo,
  pushUndo,
  resetUndo,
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
