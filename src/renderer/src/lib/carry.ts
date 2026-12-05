import { startTransition } from 'react'
import { lastInput, lastPressedControl, motionLevel, setCarried, type Carried } from '@/lib/motion'
import { pressedControl } from '@/lib/press'

/**
 * A row carried into its page (D58, T1908): a pointer press of a row or of a player's or team's name
 * opens its page with the row's picture travelling, by transform alone, from where it was pressed to
 * its place in the page's hero (lib/motion.ts's `heroArrival` moves a copy of it; main.css's `.m-ghost`).
 *
 * Not the browser's view transition: measured on the full database, it held the press's frame for the
 * old page's picture and rendered the new page in one blocking pass (a 117 to 133 ms frame and the
 * press acknowledged in 96 to 128 ms, against 33 to 50 and 40 to 72 without it). Here the page renders
 * as it does without motion, as a transition; all the press does is read one rectangle, while the
 * layout is clean.
 *
 * - Only from the pointer, at Full, into another screen's page. Reduced, Off, a key, a change within
 *   the same screen (a rail row) carry nothing; Back and Forward are plain changes of page.
 * - Only from a picture of the subject on screen: the pressed row's player headshot for a player, its
 *   team logo for a team. With none (a board row without pictures, a name alone) the hero settles in
 *   place instead (lib/motion.ts).
 */

const NAMED = '[data-link^="player:"], [data-link^="team:"], [data-link^="game:"]'

/**
 * Where the pressed control's picture of the page's subject is, if on screen. `kind` is the page being
 * opened, given by the caller (`openPlayer`, `openTeam`), not read off the row: a player's row whose
 * team link comes first still carries the headshot. Without it, the control's first link says.
 */
export function carriedFrom(
  control: Element | null,
  opened: 'player' | 'team' | null = null
): Omit<Carried, 'at'> | null {
  if (!control) return null
  const link = (
    control.matches(NAMED) ? control : control.querySelector(NAMED)
  ) as HTMLElement | null
  const kind = opened ?? link?.dataset.link?.split(':')[0]
  if (kind !== 'player' && kind !== 'team') return null
  // The control's own picture (a home card), else its row's (a name in a table's row).
  const sel = `[data-picture="${kind}"]`
  const picture =
    control.querySelector(sel) ?? control.closest('[role="row"], tr')?.querySelector(sel)
  if (!picture) return { kind, from: null, ghost: null }
  const r = picture.getBoundingClientRect()
  const shown =
    r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth
  if (!shown) return { kind, from: null, ghost: null }
  // Copied at the press: the row is gone once the page has changed.
  const ghost = picture.cloneNode(true) as HTMLElement
  // The picture alone: a badge laid on it (the team's logo on a headshot) stays behind.
  for (const extra of [...ghost.children].slice(1)) extra.remove()
  return { kind, from: { x: r.left, y: r.top, w: r.width, h: r.height }, ghost }
}

/** Whether a change of page carries its picture: the pointer, Full, into another screen's page. */
export const carries = (into: boolean): boolean =>
  into && lastInput() === 'pointer' && motionLevel() === 'full'

/**
 * Opens a page: `into` when it is another screen's (a board's row into a player's page); `update` the
 * state change, run as a transition, as T1909 left it; `kind` the page opened (a game carries nothing).
 */
export function carryInto(
  into: boolean,
  update: () => void,
  kind: 'player' | 'team' | null = null
): void {
  // The control whose press is acting, else (a control acting on its click) the one last pressed.
  const from =
    carries(into) && kind !== null
      ? carriedFrom(pressedControl() ?? lastPressedControl(), kind)
      : null
  setCarried(from && { ...from, at: performance.now() })
  startTransition(update)
}
