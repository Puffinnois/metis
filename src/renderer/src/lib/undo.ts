import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * Undo (D59, T1915): one stack for the app's session and one toast. A screen pushes a step for each
 * change to what it shows, with the words that name it and the data its handler needs to put it back;
 * Ctrl+Z, or the toast's Undo, takes the latest step of the page on show and hands it to the handler
 * that page registered. Steps hold data, not callbacks, so a step still applies when its screen has been
 * built again (a league switch and back). Nothing here touches downloaded data: a step is only ever
 * what a screen showed, or a saved view.
 *
 * A place is `screen|league`, as `onScreenKey` begins. A step that lives with a screen's own state (a
 * board's sort) goes when that state does (another screen shown, `forgetUndo`); one that lasts (a view
 * deleted) stays for the session.
 */
export interface UndoStep {
  id: number
  place: string
  /** What the change was, in words: "the sort by Points", "deleting “Clutch threes”". */
  label: string
  data: unknown
  /** `state` goes with its screen's own state; `lasting` stays for the session. */
  kind: 'state' | 'lasting'
  at: number
  /** The setting changed (a condition's value, a range's end): changes of it in a row are one step. */
  key?: string
  /** How often taking it back has failed; a second failure drops it. */
  failures?: number
  /**
   * Each step of its place holds the whole of what it changed (the board's settings, the tray's
   * picks), so they must be taken back newest first: a later step drops an earlier one's toast, and
   * the toast's Undo is refused while a later step stands above it (T1916). Off for steps that stand
   * alone (a view deleted, a star), which any toast may take back in any order.
   */
  ordered?: boolean
}

export interface UndoToast {
  id: number
  text: string
  /** The step its Undo button takes back; absent once the step is undone, or for a note alone. */
  step?: number
  /** The place of the step it is about, so a toast of a league no longer on screen is dropped. */
  place?: string
}

type Handler = (data: unknown) => void | Promise<void>

/** At most this many steps are kept; the oldest go first. */
export const UNDO_MAX = 100
/** Changes of the same thing this close together are one step (a value typed, a date stepped). */
export const UNDO_MERGE_MS = 1000
/** How long the toast stays. */
export const TOAST_MS = 6000

let steps: UndoStep[] = []
let toast: UndoToast | null = null
let nextId = 1
let clock: () => number = () => Date.now()
const handlers = new Map<string, Handler>()
const heard = new Set<() => void>()

const tell = (): void => {
  for (const h of heard) h()
}

function showToast(text: string, step?: number, place?: string): void {
  toast = {
    id: nextId++,
    text,
    ...(step === undefined ? {} : { step }),
    ...(place === undefined ? {} : { place })
  }
  tell()
}

/** The league a place is in: `screen|league`, `views|league`. */
export const leagueOfPlace = (place: string): string => place.slice(place.indexOf('|') + 1)

/**
 * Records a change at `place`. A change of the same setting (`key`; without one, the same words) at the
 * same place within a second of the last is merged into it: the step keeps the state from before the
 * first and takes the latest words, so a value typed is one step, not one a keystroke. With `toast`, the
 * toast says so and offers Undo (a filter removed, a view deleted).
 */
export function pushUndo(
  place: string,
  label: string,
  data: unknown,
  options: { toast?: string; kind?: UndoStep['kind']; key?: string; ordered?: boolean } = {}
): UndoStep {
  const now = clock()
  const last = steps.at(-1)
  const sameThing = options.key !== undefined ? last?.key === options.key : last?.label === label
  let step: UndoStep
  if (
    last &&
    !options.toast &&
    last.place === place &&
    sameThing &&
    now - last.at < UNDO_MERGE_MS
  ) {
    step = { ...last, label, at: now }
    steps = [...steps.slice(0, -1), step]
  } else {
    step = {
      id: nextId++,
      place,
      label,
      data,
      kind: options.kind ?? 'state',
      at: now,
      ...(options.key !== undefined ? { key: options.key } : {}),
      ...(options.ordered ? { ordered: true } : {})
    }
    steps = [...steps, step].slice(-UNDO_MAX)
  }
  if (options.toast) showToast(options.toast, step.id, place)
  else {
    // At an ordered place a later step stands before the toast's own: its Undo would reach over it
    // and write over the later change, so the toast goes (T1916). Ctrl+Z still takes the steps back
    // in order. Steps that stand alone keep their toast.
    if (
      step.ordered &&
      toast?.step !== undefined &&
      toast.place === place &&
      toast.step !== step.id
    )
      toast = null
    tell()
  }
  return step
}

/**
 * A step its handler will not take back, because doing so would lose something done since (a view
 * saved again under the name). The step goes and the toast says why; it is not offered again.
 */
export class UndoRefused extends Error {}

async function run(step: UndoStep): Promise<boolean> {
  const handler = handlers.get(step.place)
  if (!handler) return false
  steps = steps.filter((s) => s.id !== step.id)
  try {
    await handler(step.data)
    showToast(`Undone: ${step.label}`, undefined, step.place)
  } catch (err) {
    if (err instanceof UndoRefused) {
      showToast(`Not undone: ${err.message}`, undefined, step.place)
      return true
    }
    const why = err instanceof Error ? err.message : String(err)
    // A failure (the view not written) keeps the step in its place, so it can be tried again; a
    // second one drops it, so a step that always fails never stands for good before those beneath.
    if ((step.failures ?? 0) >= 1) {
      showToast(`Could not undo ${step.label}: ${why}; left as it is`, undefined, step.place)
      return true
    }
    steps = [...steps, { ...step, failures: 1 }].sort((a, b) => a.id - b.id)
    showToast(`Could not undo ${step.label}: ${why}`, undefined, step.place)
  }
  return true
}

/**
 * Rewrites the data of the steps still kept, at the places `at` accepts: after undo has itself written
 * a view, the steps beneath that name it must name it as it now is, or they would take undo's own write
 * for a later change and refuse.
 */
export function rewriteUndo(at: (place: string) => boolean, map: (data: unknown) => unknown): void {
  let changed = false
  steps = steps.map((s) => {
    if (!at(s.place)) return s
    const data = map(s.data)
    if (data === s.data) return s
    changed = true
    return { ...s, data }
  })
  if (changed) tell()
}

/** Takes back the latest step at any of `places`, if the page there can; false when there is none. */
export function undoLast(places: string | readonly string[]): Promise<boolean> {
  const at = typeof places === 'string' ? [places] : places
  const step = steps.findLast((s) => at.includes(s.place))
  return step ? run(step) : Promise.resolve(false)
}

/**
 * Takes back one step (the toast's Undo), if it is still there. An ordered step with a later one at
 * its place above it is refused and kept, since undoing it would write over the later change (T1916);
 * Ctrl+Z takes the later one first. A step that stands alone is taken back whatever came after.
 */
export function undoStep(id: number): Promise<boolean> {
  const step = steps.find((s) => s.id === id)
  if (!step) return Promise.resolve(false)
  const newest = steps.findLast((s) => s.place === step.place)
  if (step.ordered && newest && newest.id !== step.id) {
    showToast(`Not undone: ${step.label}, since a later change comes first`, undefined, step.place)
    return Promise.resolve(true)
  }
  return run(step)
}

/** Whether `place` has a step to take back. */
export const canUndo = (place: string): boolean => steps.some((s) => s.place === place)

/** Drops the steps `keep` refuses (a screen's own state gone with it). */
export function forgetUndo(keep: (step: UndoStep) => boolean): void {
  const kept = steps.filter(keep)
  if (kept.length === steps.length) return
  steps = kept
  tell()
}

/**
 * Takes a step off the stack without undoing it: the change it stood for did not happen after all (a
 * write that failed). Its toast goes with it.
 */
export function dropUndo(id: number): void {
  if (!steps.some((s) => s.id === id) && toast?.step !== id) return
  steps = steps.filter((s) => s.id !== id)
  if (toast?.step === id) toast = null
  tell()
}

export function dismissToast(id: number): void {
  if (toast?.id !== id) return
  toast = null
  tell()
}

/** A note in the toast with no step to take back ("Saved “Clutch threes”"). */
export const noteInToast = (text: string): void => showToast(text)

/**
 * The page at `place` puts its own steps back: the handler it registers is the one on screen now, so
 * a step pushed by an earlier render, or an earlier build of the screen, is applied to the board as it
 * stands.
 */
export function useUndoHandler(place: string, handler: Handler): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const h: Handler = (data) => latest.current(data)
    handlers.set(place, h)
    return () => {
      if (handlers.get(place) === h) handlers.delete(place)
    }
  }, [place])
}

const subscribe = (h: () => void): (() => void) => {
  heard.add(h)
  return () => heard.delete(h)
}

export const useUndoToast = (): UndoToast | null =>
  useSyncExternalStore(
    subscribe,
    () => toast,
    () => null
  )

const NOT_TEXT = new Set([
  'button',
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'submit',
  'reset'
])

/** A field with its own undo: Ctrl+Z there is the field's (D59, the manager's ruling for T1915). */
export function hasOwnUndo(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true
  return target instanceof HTMLInputElement && !NOT_TEXT.has(target.type)
}

/** For tests: an empty stack, no toast, and a clock to set. */
export function resetUndo(now?: () => number): void {
  steps = []
  toast = null
  handlers.clear()
  clock = now ?? (() => Date.now())
  tell()
}

export const undoSteps = (): readonly UndoStep[] => steps
