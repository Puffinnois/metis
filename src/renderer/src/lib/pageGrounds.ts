/**
 * The page's three grounds as the screen draws them, read from the root's resolved colours (T1907).
 * A team's accent is fitted by `teamTheme` against the neutral grounds; a league's style, and its
 * Immersive tint above all, lays its own hue under it, so a screen that draws a team's colour on a
 * league's ground measures it against these and fits it again (`fitOnGrounds`).
 */
import { useMemo, useSyncExternalStore } from 'react'
import { atLightness, contrast, hexLab, rgbLab } from '@/lib/teamTheme'

type Lab = ReturnType<typeof hexLab>

let probe: CanvasRenderingContext2D | null = null

/** A CSS colour as oklab, through a 1 px canvas: the browser resolves any colour syntax. */
export function cssLab(colour: string): Lab | null {
  if (typeof document === 'undefined') return null
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!probe) return null
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = '#000'
  probe.fillStyle = colour
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return rgbLab([r / 255, g / 255, b / 255])
}

const GROUNDS = ['--paper', '--panel', '--panel-2']

/** The grounds as the root resolves them now, one string, so React can tell when they change. */
let swatch: HTMLElement | null = null
/** The last snapshot, kept until the root's marks change: one read per change, not per render. */
let kept: string | null = null
const listeners = new Set<() => void>()
let watch: MutationObserver | null = null

/**
 * The grounds as the root resolves them, one string, so React can tell when they change. Each is a
 * `color-mix` with `calc` inside; a hidden element's computed colour resolves it to one colour.
 */
function groundsSnapshot(): string {
  if (kept !== null) return kept
  if (typeof document === 'undefined' || !document.body) return ''
  if (!swatch || !swatch.isConnected) {
    swatch = document.createElement('span')
    swatch.hidden = true
    swatch.setAttribute('aria-hidden', 'true')
    document.body.appendChild(swatch)
  }
  const el = swatch
  kept = GROUNDS.map((n) => {
    el.style.color = `var(${n})`
    return getComputedStyle(el).color
  }).join('|')
  return kept
}

/**
 * The root's class and attributes carry the theme, intensity, league and league styles, and are set
 * after the screen renders (the appearance provider's layout effect), so they are watched, not read.
 * One observer for every screen using the grounds; a change drops the kept snapshot.
 */
function subscribeRoot(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  listeners.add(onChange)
  if (!watch) {
    // Nothing watched the root until now, so a mark set between the render and this subscription
    // went unseen: drop the snapshot, and React reads it afresh once subscribed.
    kept = null
    watch = new MutationObserver(() => {
      kept = null
      for (const l of listeners) l()
    })
    watch.observe(document.documentElement, { attributes: true })
  }
  return () => {
    listeners.delete(onChange)
    if (listeners.size === 0) {
      watch?.disconnect()
      watch = null
      kept = null
    }
  }
}

/** The paper and the two panels as drawn now; null where the screen cannot say (a test). */
export function usePageGrounds(): Lab[] | null {
  const snap = useSyncExternalStore(subscribeRoot, groundsSnapshot, () => '')
  return useMemo(() => {
    const read = snap.split('|').map((v) => (v ? cssLab(v) : null))
    return read.length === GROUNDS.length && read.every((g) => g !== null) ? (read as Lab[]) : null
  }, [snap])
}

/**
 * A colour written as hex, moved in lightness (its hue kept) until it reaches `min` against every
 * ground: lighter on a dark page, darker on a light one. Anything else is returned as it was.
 */
export function fitOnGrounds(
  css: string,
  grounds: readonly Lab[] | null,
  dark: boolean,
  min = 3
): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(css.trim())?.[1]
  if (!hex || !grounds?.length) return css
  const least = (h: string): number => Math.min(...grounds.map((g) => contrast(hexLab(h), g)))
  if (least(hex) >= min) return css
  const L0 = hexLab(hex)[0]
  for (let k = 1; k <= 100; k++) {
    const moved = atLightness(hex, L0 + (dark ? k : -k) / 100)
    if (least(moved) >= min) return `#${moved}`
  }
  return dark ? '#ffffff' : '#000000'
}

/** The team colours a screen draws on the page: marks at 3:1, the ink at 4.5:1. */
const FIT: Record<string, number> = { '--team': 3, '--h-team': 3, '--a-team': 3, '--team-ink': 4.5 }

/** A side's variables with its marks and ink fitted again to the page's grounds. */
export function fitTeamVars<T extends Record<string, string>>(
  vars: T,
  grounds: readonly Lab[] | null,
  dark: boolean
): T {
  if (!grounds) return vars
  const out: Record<string, string> = { ...vars }
  for (const [k, min] of Object.entries(FIT)) {
    if (out[k]) out[k] = fitOnGrounds(out[k], grounds, dark, min)
  }
  return out as T
}
