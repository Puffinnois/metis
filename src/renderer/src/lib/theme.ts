/**
 * The theme as drawn: light, grey (a light theme on a light grey ground) or dark. The choice, with
 * the system's, and how it is kept are in `appearance.ts`.
 */
export const THEMES = ['light', 'grey', 'dark'] as const
export type Theme = (typeof THEMES)[number]
