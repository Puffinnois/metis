import { LEAGUE_COLOURS, type LeagueId } from '@shared/leagues'
import { THEMES, type Theme } from './theme'

/**
 * Team and league theming (D56): two published colours, the theme and the colour intensity in, a
 * page's CSS custom properties out. The few base colours are worked out here and written as hex;
 * every shade from them (the soft fill, the tinted surfaces) is derived in CSS with
 * `color-mix(in oklab, …)`: mixing in oklch gives black and silver teams a pink cast in Chromium. The
 * module mirrors the mixes in numbers to measure them. Colour here is identity, never meaning: the
 * percentile's green and red, the favourite's gold and the heat shading keep their own tokens.
 *
 * The rules, each measured on every team of a real load (`docs/reference/what-was-measured.md`):
 *
 * - **Accent** (`--team`, bars, rules, chips): the primary, its oklab lightness raised on the dark
 *   theme or lowered on the light and grey ones, hue and chroma kept, by the least step that reaches 3:1
 *   (WCAG's figure for a graphic) against every surface it can sit on.
 * - **Ink** (`--team-ink`): the same, to 4.5:1, for a heading or a figure set in the team's colour.
 *   Body text is never set in a team colour.
 * - **Fill** (`--team-fill`, the hero band): the primary as published, with `--on-team` white or
 *   near-black, whichever is higher; where neither reaches 4.5:1 the fill moves the least step that
 *   lets one do. A fill within `HERO_NEAR` of the page (San Antonio's black on the dark theme) is
 *   lifted or deepened to it and edged with the second colour (`--team-hero-edge`).
 * - **Second colour** (`--team-2`): the alternate, fitted as the accent is.
 * - **Surfaces** (`--team-paper` and the rest): the neutral ones, tinted in Immersive with the team's
 *   hue at each surface's own lightness, by the percentages `main.css` keeps per intensity and theme
 *   (`TINTS` mirrors them).
 * - **Two teams** (`gameColours`): the clash rule, at `CLASH_DISTANCE`.
 *
 * A team with only one colour uses it as its primary; a team with none takes its league's (D56).
 */

export const INTENSITIES = ['subtle', 'vivid', 'immersive'] as const
export type Intensity = (typeof INTENSITIES)[number]

/** The owner's pick of 2026-12-03 (T1901). */
export const DEFAULT_INTENSITY: Intensity = 'vivid'

/** A team's or a league's two colours, six hex digits with or without `#`; NULL where none is published. */
export interface ColourPair {
  primary: string | null
  alternate: string | null
}

/** WCAG's minimums: text 4.5:1, a graphic or a large surface's edge 3:1. */
export const TEXT_MIN = 4.5
export const GRAPHIC_MIN = 3

/**
 * A hero fill closer than this to the page's ground reads as part of it, and is lifted or deepened to
 * it and edged with the second colour. The designer's 1.4, kept after measuring (see the doc).
 */
export const HERO_NEAR = 1.4

/**
 * Two accents closer than this in oklab (Euclidean distance) are too close to tell two teams apart.
 * Measured on every pair of a real load in both themes; see the doc for the pairs it catches.
 */
export const CLASH_DISTANCE = 0.1

/** The neutral surfaces and inks of `main.css`, as oklch, so the module can measure what it emits. */
type Oklch = readonly [number, number, number]
export interface Ground {
  paper: Oklch
  panel: Oklch
  panel2: Oklch
  line: Oklch
  fg: Oklch
  fg2: Oklch
  fg3: Oklch
}
export const GROUNDS: Record<Theme, Ground> = {
  light: {
    paper: [0.993, 0.002, 250],
    panel: [1, 0, 0],
    panel2: [0.972, 0.004, 250],
    line: [0.915, 0.005, 250],
    fg: [0.19, 0.012, 255],
    fg2: [0.42, 0.014, 255],
    fg3: [0.54, 0.014, 255]
  },
  // T1911: a light theme on a light grey ground, the panel a step lighter and the second panel an
  // inset between the two; its surfaces sit lower than Light's, so its inks are a little deeper.
  grey: {
    paper: [0.9, 0.003, 248],
    panel: [0.946, 0.002, 248],
    panel2: [0.915, 0.003, 248],
    line: [0.82, 0.005, 258],
    fg: [0.189, 0.012, 254],
    fg2: [0.4, 0.013, 257],
    fg3: [0.47, 0.014, 260]
  },
  dark: {
    paper: [0.165, 0.008, 255],
    panel: [0.19, 0.009, 255],
    panel2: [0.22, 0.01, 255],
    line: [0.28, 0.01, 255],
    fg: [0.96, 0.004, 255],
    fg2: [0.77, 0.01, 255],
    fg3: [0.62, 0.012, 255]
  }
}

/**
 * How much of the team's hue, at each surface's own lightness, tints that surface, in percent:
 * `main.css`'s `--tint-*`, by intensity and theme. Large numbers, since the tint changes only the hue.
 */
export interface Tint {
  paper: number
  panel: number
  panel2: number
  line: number
}
const NO_TINT: Tint = { paper: 0, panel: 0, panel2: 0, line: 0 }
export const TINTS: Record<Intensity, Record<Theme, Tint>> = {
  subtle: { light: NO_TINT, grey: NO_TINT, dark: NO_TINT },
  vivid: { light: NO_TINT, grey: NO_TINT, dark: NO_TINT },
  immersive: {
    light: { paper: 60, panel: 40, panel2: 60, line: 60 },
    // Grey is a light theme and takes Light's tints (`main.css` keys them on the absence of `dark`).
    grey: { paper: 60, panel: 40, panel2: 60, line: 60 },
    dark: { paper: 50, panel: 50, panel2: 50, line: 50 }
  }
}

/** The near-black set on a light colour: the light theme's own ink. */
export const NEAR_BLACK = GROUNDS.light.fg

// --- Colour arithmetic: sRGB, oklab, WCAG contrast. ---

type Rgb = readonly [number, number, number]
type Lab = readonly [number, number, number]

/** A colour as `rrggbb`, lower-case, or NULL when the text is not six hex digits. */
export function normalHex(text: string | null | undefined): string | null {
  const h = text?.trim().replace(/^#/, '').toLowerCase()
  return h && /^[0-9a-f]{6}$/.test(h) ? h : null
}

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number): number => {
  const c = Math.min(1, Math.max(0, v))
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
}

function hexRgb(hex: string): Rgb {
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb
}

/** sRGB (0 to 1) to oklab, Björn Ottosson's matrices, as CSS Color 4 uses them. */
export function rgbLab(c: Rgb): Lab {
  const [r, g, b] = c.map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

/** oklab to sRGB (0 to 1), clipped to the gamut. */
export function labRgb([L, A, B]: Lab): Rgb {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ]
}

export const oklchLab = ([L, C, h]: Oklch): Lab => [
  L,
  C * Math.cos((h * Math.PI) / 180),
  C * Math.sin((h * Math.PI) / 180)
]

export const hexLab = (hex: string): Lab => rgbLab(hexRgb(hex))
const WHITE: Lab = [1, 0, 0]

/** `color-mix(in oklab, a p%, b)` for opaque colours: a straight line in oklab. */
export function mixLab(a: Lab, b: Lab, p: number): Lab {
  return [0, 1, 2].map((i) => a[i] * p + b[i] * (1 - p)) as unknown as Lab
}

/** WCAG's relative luminance of a colour as drawn (clipped to sRGB). */
export function luminance(c: Lab): number {
  const [r, g, b] = labRgb(c).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG's contrast ratio, 1 to 21. */
export function contrast(a: Lab, b: Lab): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Euclidean distance in oklab: about 0.02 is the least difference an eye sees side by side. */
export function distance(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

/** A colour moved `k` steps lighter or darker, as CSS writes it and as it measures. */
interface Moved {
  css: string
  lab: Lab
  /** Lightness moved, in hundredths of oklab's L; 0 for the colour as published. */
  k: number
  toward: 'white' | 'black'
}

const labHex = (c: Lab): string =>
  labRgb(c)
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

const inGamut = ([L, A, B]: Lab): boolean => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const e = 1e-4
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ].every((v) => v >= -e && v <= 1 + e)
}

/**
 * The colour with its oklab lightness moved by `k` hundredths, hue kept, chroma kept but where the
 * screen cannot show it (then the most it can, at that hue). Mixing toward white instead, as the
 * canvas did, also drains the chroma: a navy and a black lifted that way meet in one grey, and the
 * clash rule then caught half the NBA's games. The moved colour is written as its hex; every shade
 * from it is mixed in CSS.
 */
function move(hex: string, toward: 'white' | 'black', k: number): Moved {
  if (k === 0) return { css: `#${hex}`, lab: hexLab(hex), k, toward }
  const L0 = hexLab(hex)[0]
  const out = atLightness(hex, L0 + (toward === 'white' ? k : -k) / 100)
  return { css: `#${out}`, lab: hexLab(out), k, toward }
}

/** The colour's hue and chroma at lightness `L`, the chroma cut to what the screen can show; as hex. */
export function atLightness(hex: string, lightness: number): string {
  const [, A, B] = hexLab(hex)
  const L = Math.min(1, Math.max(0, lightness))
  let lo = 0
  let hi = 1
  if (!inGamut([L, A, B])) {
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2
      if (inGamut([L, A * mid, B * mid])) lo = mid
      else hi = mid
    }
  } else lo = 1
  return labHex([L, A * lo, B * lo])
}

/**
 * The least move toward `toward`, in whole percent, after which `ok` holds; the colour at 100 % when
 * none does (white or black, which meets any minimum against the neutral grounds).
 */
function fit(hex: string, toward: 'white' | 'black', ok: (c: Lab) => boolean): Moved {
  for (let k = 0; k <= 100; k++) {
    const m = move(hex, toward, k)
    if (ok(m.lab)) return m
  }
  return move(hex, toward, 100)
}

// --- The theme. ---

/** Where a page's colours came from. */
export type ColourSource = 'team' | 'single' | 'league'

/** The two colours a page is drawn from, after D56's fallbacks. */
export interface ResolvedPair {
  primary: string
  /** NULL: no second colour; the theme draws it in the neutral ink. */
  alternate: string | null
  source: ColourSource
}

/** A team's colours as the page uses them: one colour stands for both; none takes the league's. */
export function resolvePair(pair: ColourPair, league: LeagueId): ResolvedPair {
  const p = normalHex(pair.primary)
  const a = normalHex(pair.alternate)
  if (p) return { primary: p, alternate: a, source: 'team' }
  if (a) return { primary: a, alternate: null, source: 'single' }
  const l = LEAGUE_COLOURS[league]
  return { primary: l.primary, alternate: l.alternate, source: 'league' }
}

type Surface = 'paper' | 'panel' | 'panel2' | 'line'
const SURFACES: readonly Surface[] = ['paper', 'panel', 'panel2', 'line']
const CSS_NAME: Record<Surface, string> = {
  paper: 'paper',
  panel: 'panel',
  panel2: 'panel-2',
  line: 'line'
}

/**
 * Each surface's tint: the team's hue at the surface's own lightness, so that Immersive changes a
 * surface's hue and not its lightness, and the theme's inks keep their contrast on it. Tinting with
 * the accent itself, as the canvas did, took the muted ink (`--fg-3`) down to 3.17:1 on a
 * white-accented team's dark panel.
 */
function tintColours(hex: string, g: Ground): Record<Surface, string> {
  return Object.fromEntries(SURFACES.map((s) => [s, atLightness(hex, g[s][0])])) as Record<
    Surface,
    string
  >
}

/** The surfaces as drawn under the tints. */
function surfaces(g: Ground, tint: Tint, tints: Record<Surface, string>): Record<Surface, Lab> {
  return Object.fromEntries(
    SURFACES.map((s) => [s, mixLab(hexLab(tints[s]), oklchLab(g[s]), tint[s] / 100)])
  ) as Record<Surface, Lab>
}

const least = (c: Lab, grounds: readonly Lab[]): number =>
  Math.min(...grounds.map((g) => contrast(c, g)))

/** What the theme measured, for the tests and the report. */
export interface ThemeMeasure {
  source: ColourSource
  /** The accent's move and its least contrast against the surfaces it sits on. */
  accent: { k: number; ratio: number }
  /**
   * `on`: `--on-team-ink` on the accent as drawn (`PAGE_INK_SHARE` of the ink, the rest the text
   * colour), the fill of a chip, the tab or the mode that is on.
   */
  ink: { k: number; ratio: number; on: number }
  second: { k: number; ratio: number } | null
  fill: { k: number; toward: 'white' | 'black'; on: 'white' | 'near-black'; ratio: number }
  hero: { nearGround: boolean; ratio: number }
  /** The least contrast of the theme's three inks on the surfaces as tinted. */
  text: { fg: number; fg2: number; fg3: number }
}

export interface TeamTheme {
  /** CSS custom properties to set on the page's root element. */
  vars: Record<string, string>
  measure: ThemeMeasure
  /** The accent as drawn, for the clash rule. */
  accent: Lab
}

/**
 * Results kept by their inputs: a schedule asks for the same few pairings hundreds of times, and each
 * theme costs about 0.2 ms and each game about 1 ms to work out. Bounded, so a long session over many
 * seasons cannot grow it without end: past the cap the oldest entry goes. Results are frozen, since
 * every caller shares them.
 */
export const CACHE_SIZE = 4096
const themes = new Map<string, TeamTheme>()
const games = new Map<string, GameColours>()

function remember<T extends object>(cache: Map<string, T>, key: string, make: () => T): T {
  const kept = cache.get(key)
  if (kept) return kept
  const made = deepFreeze(make())
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string)
  cache.set(key, made)
  return made
}

function deepFreeze<T extends object>(o: T): T {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v)
  return Object.freeze(o)
}

/** How many results each cache holds, and a way to empty them, for the tests and the timing. */
export const cacheSizes = (): { themes: number; games: number } => ({
  themes: themes.size,
  games: games.size
})
export function clearCaches(): void {
  themes.clear()
  games.clear()
}

const NEAR_BLACK_LAB = oklchLab(NEAR_BLACK)
const NEAR_BLACK_CSS = `oklch(${NEAR_BLACK.join(' ')})`

/**
 * The share of the team's ink in the accent a page draws (`--page-ink` in assets/pages.css, leaning
 * the rest toward the text colour for the league styles' panels). The ink set on that accent as a
 * fill is chosen and measured on the colour as drawn, not on the ink alone.
 */
export const PAGE_INK_SHARE = 0.85

/** White or near-black on a colour, whichever reads better, and how well. */
function inkOn(c: Lab): { on: 'white' | 'near-black'; ratio: number } {
  const w = contrast(c, WHITE)
  const b = contrast(c, NEAR_BLACK_LAB)
  return w >= b ? { on: 'white', ratio: w } : { on: 'near-black', ratio: b }
}

/** The fill and its ink: the published colour where white or near-black reaches 4.5:1 on it. */
function fillOf(
  hex: string,
  paper: Lab,
  dark: boolean
): { fill: Moved; on: 'white' | 'near-black'; ratio: number; near: boolean; heroRatio: number } {
  let fill = move(hex, 'white', 0)
  if (inkOn(fill.lab).ratio < TEXT_MIN) {
    // The least move either way that lets one ink read: deepened under white, or lifted under near-black.
    const deeper = fit(hex, 'black', (c) => contrast(c, WHITE) >= TEXT_MIN)
    const lighter = fit(hex, 'white', (c) => contrast(c, NEAR_BLACK_LAB) >= TEXT_MIN)
    fill = deeper.k <= lighter.k ? deeper : lighter
  }
  const heroRatio = contrast(fill.lab, paper)
  const near = heroRatio < HERO_NEAR
  if (near) {
    // Lifted on dark, deepened on light, from the published colour, until the band leaves the page.
    fill = fit(
      hex,
      dark ? 'white' : 'black',
      (c) => contrast(c, paper) >= HERO_NEAR && inkOn(c).ratio >= TEXT_MIN
    )
  }
  const ink = inkOn(fill.lab)
  return { fill, on: ink.on, ratio: ink.ratio, near, heroRatio: contrast(fill.lab, paper) }
}

/**
 * A page's tokens from its two colours, the theme and the intensity. `league` gives the colours of a
 * team with none (D56).
 */
export function teamTheme(
  pair: ColourPair,
  league: LeagueId,
  theme: Theme,
  intensity: Intensity = DEFAULT_INTENSITY
): TeamTheme {
  const r = resolvePair(pair, league)
  return remember(themes, `${r.primary}/${r.alternate}/${r.source}/${theme}/${intensity}`, () =>
    buildTheme(r, theme, intensity)
  )
}

function buildTheme(r: ResolvedPair, theme: Theme, intensity: Intensity): TeamTheme {
  const dark = theme === 'dark'
  const g = GROUNDS[theme]
  const tint = TINTS[intensity][theme]
  const toward = dark ? 'white' : 'black'
  const tints = tintColours(r.primary, g)
  const tinted = surfaces(g, tint, tints)
  // What a colour of the page can sit on: the three surfaces, as tinted.
  const grounds = [tinted.paper, tinted.panel, tinted.panel2]
  const accent = fit(r.primary, toward, (c) => least(c, grounds) >= GRAPHIC_MIN)
  const ink = fit(r.primary, toward, (c) => least(c, grounds) >= TEXT_MIN)
  const second = r.alternate
    ? fit(r.alternate, toward, (c) => least(c, grounds) >= GRAPHIC_MIN)
    : null
  const f = fillOf(r.primary, tinted.paper, dark)
  // The accent as the page draws it: the tab, chip or mode that is on is filled with this.
  const drawnInk = inkOn(mixLab(ink.lab, oklchLab(g.fg), PAGE_INK_SHARE))
  const flood = intensity !== 'subtle'
  const secondCss = second?.css ?? 'var(--fg-2)'
  // Over the theme's surfaces before any intensity's tint (`--base-*`, the league style's where it has
  // one): on a team's page the team's hue takes the league's place, never both.
  const mixVar = (s: Surface): string =>
    `color-mix(in oklab, #${tints[s]} var(--tint-${CSS_NAME[s]}), var(--base-${CSS_NAME[s]}))`
  const vars: Record<string, string> = {
    '--team': accent.css,
    '--team-ink': ink.css,
    '--team-2': secondCss,
    '--team-fill': f.fill.css,
    '--on-team': f.on === 'white' ? 'white' : NEAR_BLACK_CSS,
    '--on-team-ink': drawnInk.on === 'white' ? 'white' : NEAR_BLACK_CSS,
    '--team-soft': 'color-mix(in oklab, var(--team) 14%, transparent)',
    '--team-paper': mixVar('paper'),
    '--team-panel': mixVar('panel'),
    '--team-panel-2': mixVar('panel2'),
    '--team-line': mixVar('line'),
    '--team-hero-bg': flood ? 'var(--team-fill)' : 'var(--team-panel)',
    '--team-hero-fg': flood ? 'var(--on-team)' : 'var(--fg)',
    '--team-hero-edge': flood && f.near ? secondCss : flood ? 'transparent' : 'var(--team)'
  }
  const textOn = (c: Oklch): number => least(oklchLab(c), grounds)
  return {
    vars,
    accent: accent.lab,
    measure: {
      source: r.source,
      accent: { k: accent.k, ratio: least(accent.lab, grounds) },
      ink: { k: ink.k, ratio: least(ink.lab, grounds), on: drawnInk.ratio },
      second: second ? { k: second.k, ratio: least(second.lab, grounds) } : null,
      fill: { k: f.fill.k, toward: f.fill.toward, on: f.on, ratio: f.ratio },
      hero: { nearGround: f.near, ratio: f.heroRatio },
      text: { fg: textOn(g.fg), fg2: textOn(g.fg2), fg3: textOn(g.fg3) }
    }
  }
}

// --- Two teams on one screen. ---

/** What the clash rule did. */
export type ClashRule = 'none' | 'away-alternate' | 'home-alternate' | 'away-neutral' | 'unresolved'

/** The away side's colour where neither side has a second colour that tells them apart: a neutral grey. */
export const NEUTRAL: ColourPair = { primary: labHex(oklchLab(GROUNDS.light.fg3)), alternate: null }

export interface GameColours {
  home: ColourPair
  away: ColourPair
  rule: ClashRule
  /** The least distance between the two primaries' accents over the three themes. */
  distance: number
}

/**
 * The accents' least distance over the three themes: a pair close on any is close (black and navy on
 * dark; on grey a yellow deepens further than on light, toward an orange or a brown).
 */
export function accentDistance(a: ColourPair, b: ColourPair, league: LeagueId): number {
  return Math.min(
    ...THEMES.map((t) =>
      distance(teamTheme(a, league, t, 'subtle').accent, teamTheme(b, league, t, 'subtle').accent)
    )
  )
}

const swap = (p: ResolvedPair): ColourPair => ({ primary: p.alternate, alternate: p.primary })

/**
 * Each side's colours for a game (D56): where the two primaries are too close to tell apart, the away
 * side takes its alternate; where that is close too (or it has none), the home side takes its
 * alternate instead; where neither has one that helps (one colour only, or a navy and a navy), the
 * away side is drawn in a neutral grey; where even that is close (a black or a silver home side), both
 * keep their own and the screen tells the sides apart by name and place (`unresolved`). The last two
 * are this module's, not D56's; the doc counts them.
 */
export function gameColours(home: ColourPair, away: ColourPair, league: LeagueId): GameColours {
  const h = resolvePair(home, league)
  const a = resolvePair(away, league)
  return remember(games, `${h.primary}/${h.alternate}|${a.primary}/${a.alternate}`, () =>
    clash(h, a, league)
  )
}

function clash(h: ResolvedPair, a: ResolvedPair, league: LeagueId): GameColours {
  const hp: ColourPair = { primary: h.primary, alternate: h.alternate }
  const ap: ColourPair = { primary: a.primary, alternate: a.alternate }
  const d = accentDistance(hp, ap, league)
  if (d >= CLASH_DISTANCE) return { home: hp, away: ap, rule: 'none', distance: d }
  if (a.alternate && accentDistance(hp, swap(a), league) >= CLASH_DISTANCE)
    return { home: hp, away: swap(a), rule: 'away-alternate', distance: d }
  if (h.alternate && accentDistance(swap(h), ap, league) >= CLASH_DISTANCE)
    return { home: swap(h), away: ap, rule: 'home-alternate', distance: d }
  if (accentDistance(hp, NEUTRAL, league) >= CLASH_DISTANCE)
    return { home: hp, away: NEUTRAL, rule: 'away-neutral', distance: d }
  return { home: hp, away: ap, rule: 'unresolved', distance: d }
}
