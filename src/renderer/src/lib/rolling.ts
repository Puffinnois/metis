/**
 * A headline figure's roll (D58, T1908; `RollingFigure` draws it, and `useReveal('figures')` decides
 * whether it rolls): its length is moderate (240 ms), the last character 30 ms a place late, and a
 * frame's margin.
 */
export const rollMs = (value: string): number => 240 + 30 * Math.max(0, value.length - 1) + 50
