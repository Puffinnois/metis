import { useLayoutEffect, useRef } from 'react'

/**
 * The first pick brings the Compare tray in and the screen above gives up its height (T1916). If that
 * hides the row just picked under the list's new foot, the list scrolls just enough to show it again,
 * by at most the tray's height; otherwise nothing moves (the manager's ruling 13). Only a pick made on
 * a row brings this: the row is the one the press or C was on (`PickSubject.on`), never looked up, so a
 * focused container (the rail's list) or another row of the same subject is never measured.
 */

/**
 * The row an element sits on: a table row, a list's row, a virtual list's row; a mini table's pick,
 * which sits beside its row's button rather than in it, gives that row (`data-pick-row`); else the
 * element.
 */
const rowOf = (el: HTMLElement): HTMLElement =>
  el.closest<HTMLElement>('tr, [role="row"], [data-index]') ??
  el.closest('[data-pick-row]')?.querySelector<HTMLElement>('[role="row"]') ??
  el

/** The nearest ancestor that scrolls up and down. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/** Scrolls the row `on` sits on back into view by at most `room` px; gives how far it moved. */
export function keepPickInView(on: HTMLElement, room: number): number {
  if (!on.isConnected) return 0
  const row = rowOf(on)
  const list = scroller(row)
  if (!list) return 0
  const box = row.getBoundingClientRect()
  const foot = list.getBoundingClientRect().bottom
  // Only a row that was in view before the tray took its room, now partly or wholly under the foot.
  if (box.top >= foot + room) return 0
  const hidden = box.bottom - foot
  if (hidden <= 0) return 0
  const by = Math.min(Math.ceil(hidden), room)
  list.scrollTop += by
  return by
}

/**
 * Runs `keepPickInView` when the tray comes in: picks going from none to one while it is shown, on
 * the row the pick was made on (`takeRow`), if any.
 */
export function useKeepFirstPickInView(
  picks: number,
  shown: boolean,
  takeRow: () => HTMLElement | null,
  room: number
): void {
  const before = useRef(picks)
  useLayoutEffect(() => {
    const came = shown && picks === 1 && before.current === 0
    before.current = picks
    // Only a pick made on a row: one brought back by undo, or made off a row, has none.
    const row = came ? takeRow() : null
    if (row) keepPickInView(row, room)
  }, [shown, picks, takeRow, room])
}
