/**
 * When a page's headline figure rolls (D58, T1908; `RollingFigure` draws it): on the page opening by
 * the pointer (or at launch), and on its scope changed by the pointer. Only a new figure rolls, once;
 * the dash of no games and a tile still pending never do.
 */
export interface RollState {
  visit: number
  scope: string
  /** The next new figure rolls. */
  armed: boolean
  /** The figure last drawn, and the one that rolled (with the roll's count, for its key). */
  shown: string
  rolled: string | null
  roll: number
}

/** A figure worth rolling: one with a digit in it. */
const figure = (v: string): boolean => /\d/.test(v)

export function nextRoll(
  s: RollState | null,
  at: { visit: number; live: boolean; scope: string; value: string; byKey: boolean }
): RollState {
  const next: RollState = s
    ? { ...s }
    : { visit: at.visit, scope: at.scope, armed: at.live, shown: '', rolled: null, roll: 0 }
  if (next.visit !== at.visit) {
    // Another page: its figures roll if it was opened by the pointer.
    next.visit = at.visit
    next.scope = at.scope
    next.armed = at.live
  } else if (next.scope !== at.scope) {
    // A new scope on the same page: by the pointer its figures roll; by a key they change at once.
    next.scope = at.scope
    next.armed = !at.byKey
  }
  if (at.value !== next.shown) {
    if (next.armed && figure(at.value)) {
      next.roll += 1
      next.rolled = at.value
      next.armed = false
    } else {
      // Drawn at once: the figure that rolled before is spent, so the same figure shown again later
      // (back to an earlier player by a key) does not draw its roll again.
      next.rolled = null
    }
    next.shown = at.value
  }
  return next
}

/** Whether two states are the same, so a render that changes nothing sets nothing. */
export const sameRoll = (a: RollState | null, b: RollState): boolean =>
  !!a &&
  a.visit === b.visit &&
  a.scope === b.scope &&
  a.armed === b.armed &&
  a.shown === b.shown &&
  a.rolled === b.rolled &&
  a.roll === b.roll

/** A roll's length: moderate (240 ms), the last character 30 ms a place late, and a frame's margin. */
export const rollMs = (value: string): number => 240 + 30 * Math.max(0, value.length - 1) + 50
