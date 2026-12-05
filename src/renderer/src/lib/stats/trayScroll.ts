/**
 * The first pick brings the Compare tray in and the screen above gives up its height (T1916). If that
 * hides the row just picked under the list's new foot, the list scrolls just enough to show it again,
 * by at most the tray's height; otherwise nothing moves (the manager's ruling 13).
 */

/** The row just picked: the focused name or row when it is that subject's, else the row of its pick. */
function pickedRow(id: string): HTMLElement | null {
  const row = (el: Element | null): HTMLElement | null =>
    (el?.closest<HTMLElement>('tr, [role="row"], [data-index]') ?? el) as HTMLElement | null
  const active = document.activeElement
  if (active instanceof HTMLElement && active !== document.body) {
    const mine =
      active.querySelector(`[data-pick-id="${CSS.escape(id)}"]`) ??
      active.closest('[data-index], tr')?.querySelector(`[data-pick-id="${CSS.escape(id)}"]`)
    if (mine || (active.dataset.link ?? '').includes(`:${id}`)) return row(active)
  }
  return row(document.querySelector(`[data-pick-id="${CSS.escape(id)}"]`))
}

/** The nearest ancestor that scrolls up and down. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/** Scrolls the picked row back into view by at most `room` px; gives how far it moved. */
export function keepPickInView(id: string, room: number): number {
  const row = pickedRow(id)
  if (!row) return 0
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
