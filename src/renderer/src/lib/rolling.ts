/**
 * A headline figure's roll (D58, T1908; `RollingFigure` draws it, and `useReveal('figures')` decides
 * whether it rolls): its length is moderate (240 ms), the last character 30 ms a place late, and a
 * frame's margin.
 */
export const rollMs = (value: string): number => 240 + 30 * Math.max(0, value.length - 1) + 50

/**
 * When a roll claimed now ends (`performance.now()`), having already run `since` ms with its surface:
 * whether a figure still rolls follows from this, not from a timer that may never fire.
 */
export const rollEnds = (value: string, since: number): number =>
  performance.now() + rollMs(value) - since

/** How long a roll ending at `ends` has left: 0 or less once it is over. */
export const rollLeft = (ends: number): number => ends - performance.now()
