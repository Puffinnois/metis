/**
 * What the logo and headshot components draw when there is no picture (D57's fallbacks), and the
 * colours they draw it in. The team colours themselves come from T1902's theming module; these
 * components take them as props and are neutral without them.
 */

/** A team's monogram: its code, four letters at most, else the initials of its name. */
export function monogram(code: string | null | undefined, name: string): string {
  const c = (code ?? '').replace(/[^A-Za-z0-9&]/g, '').toUpperCase()
  if (c) return c.slice(0, 4)
  const words = name
    .split(/[\s\-–—/]+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
  // Small words do not make a monogram: "University of North Carolina" is UNC, not UONC.
  const big = words.filter((w) => !/^(of|the|at|and|de|la)$/i.test(w))
  const pick = (big.length > 0 ? big : words).map((w) => w[0].toUpperCase())
  return pick.slice(0, 3).join('') || '?'
}

/** A player's initials: the first and last names' first letters ("Shai Gilgeous-Alexander": SG). */
export function initials(name: string): string {
  const words = name
    .replace(/\b(Jr|Sr|II|III|IV|V)\.?$/i, '')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return (first + last).toUpperCase()
}

/** The monogram's type size against its disc: shorter codes larger, as the design's hard cases. */
export function monogramScale(text: string): number {
  return text.length >= 4 ? 0.26 : text.length === 3 ? 0.32 : 0.4
}

/** `#rrggbb` or `rrggbb` (as ESPN publishes it) to `#rrggbb`; null for anything else. */
export function hexColour(value: string | null | undefined): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((value ?? '').trim())
  return m ? `#${m[1].toLowerCase()}` : null
}

const channel = (v: number): number => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG's relative luminance of a `#rrggbb` colour. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  )
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** The design system's near-black ink, for text on a light colour. */
export const INK = '#10131a'

/** White or the ink, whichever reads better on the colour: the initials and monograms on a team colour. */
export function textOn(hex: string): string {
  return contrast(hex, '#ffffff') >= contrast(hex, INK) ? '#ffffff' : INK
}
